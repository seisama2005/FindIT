import multer from 'multer';

export const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter(req, file, callback) {
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.mimetype)) {
      return callback(Object.assign(new Error('Upload a JPG, PNG, WebP, or GIF image.'), { statusCode: 400 }));
    }
    return callback(null, true);
  }
});

export function validateUploadedFile(file) {
  if (!file) return;
  const { buffer, mimetype } = file;
  const valid = mimetype === 'image/jpeg'
    ? buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
    : mimetype === 'image/png'
      ? buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      : mimetype === 'image/gif'
        ? ['GIF87a', 'GIF89a'].includes(buffer.subarray(0, 6).toString('ascii'))
        : mimetype === 'image/webp' &&
          buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
          buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  if (!valid) {
    throw Object.assign(new Error('The uploaded file content does not match an allowed image type.'), { statusCode: 400 });
  }
}
