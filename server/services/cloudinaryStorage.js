import { Readable } from 'node:stream';
import { randomUUID } from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';

const requiredVariables = [
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET'
];

export function isCloudinaryConfigured() {
  return requiredVariables.every((name) => Boolean(process.env[name]?.trim()));
}

function getCloudinary() {
  const missing = requiredVariables.filter((name) => !process.env[name]?.trim());
  if (missing.length) {
    throw Object.assign(
      new Error(`Image storage is not configured. Set ${missing.join(', ')} in .env.`),
      { statusCode: 503 }
    );
  }

  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME.trim(),
    api_key: process.env.CLOUDINARY_API_KEY.trim(),
    api_secret: process.env.CLOUDINARY_API_SECRET.trim(),
    secure: true
  });
  return cloudinary;
}

function uploadError(cause) {
  const providerError = cause?.error || cause;
  const providerStatus = Number(providerError?.http_code || providerError?.statusCode || 0);
  const message = providerStatus === 403
    ? 'Cloudinary denied this upload (HTTP 403). Check the account status and upload permissions for this API key.'
    : providerStatus === 401
      ? 'Cloudinary rejected the upload credentials (HTTP 401). Verify the backend Cloudinary API credentials.'
      : 'Image upload failed. Please try again.';
  console.error(`Cloudinary image upload failed${providerStatus ? ` (HTTP ${providerStatus})` : ''}.`);
  return Object.assign(new Error(message), {
    statusCode: 502,
    code: 'CLOUDINARY_UPLOAD_FAILED'
  });
}

function isFinditPublicId(publicId) {
  const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
  return new RegExp(`^(?:findit/)?${uuid}$`, 'i').test(publicId);
}

export async function uploadImage(file) {
  const client = getCloudinary();
  return new Promise((resolve, reject) => {
    const stream = client.uploader.upload_stream({
      folder: 'findit',
      public_id: randomUUID(),
      resource_type: 'image',
      transformation: [{
        width: 1600,
        height: 1600,
        crop: 'limit',
        quality: 'auto:good',
        fetch_format: 'auto'
      }]
    }, (error, result) => {
      if (error) return reject(uploadError(error));
      if (!result || typeof result.secure_url !== 'string' ||
          !result.secure_url.startsWith('https://') || typeof result.public_id !== 'string' ||
          !isFinditPublicId(result.public_id)) {
        return reject(Object.assign(new Error('Image storage returned an invalid asset response.'), { statusCode: 502 }));
      }
      return resolve({ imageUrl: result.secure_url, imagePublicId: result.public_id });
    });

    stream.on('error', (error) => reject(uploadError(error)));
    Readable.from(file.buffer).pipe(stream);
  });
}

export async function deleteImage(publicId) {
  if (typeof publicId !== 'string' || !isFinditPublicId(publicId)) {
    throw Object.assign(new Error('The stored image reference is invalid.'), { statusCode: 400 });
  }

  const client = getCloudinary();
  let result;
  try {
    result = await client.uploader.destroy(publicId, {
      resource_type: 'image',
      invalidate: true
    });
  } catch {
    throw Object.assign(new Error('Cloudinary image deletion failed.'), {
      statusCode: 503,
      code: 'CLOUDINARY_DELETE_FAILED'
    });
  }
  if (!['ok', 'not found'].includes(result?.result)) {
    throw Object.assign(new Error('Cloudinary image deletion failed.'), {
      statusCode: 503,
      code: 'CLOUDINARY_DELETE_FAILED'
    });
  }
}
