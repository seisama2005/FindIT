export function notFound(req, res) {
  res.status(404).json({ error: `No route found for ${req.method} ${req.path}.` });
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  const credentialsUnavailable = /Firestore is not configured|default credentials|GOOGLE_APPLICATION_CREDENTIALS|invalid credential/i.test(error.message || '') ||
    error.code === 'app/invalid-credential' || error.code === 16;
  const status = error.statusCode ||
    (error.code === 'LIMIT_FILE_SIZE' ? 413 :
      (typeof error.code === 'string' && error.code.startsWith('LIMIT_')) ? 400 :
        credentialsUnavailable ? 503 : 500);
  console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}: ${error.code || error.message}`);
  res.status(status).json({
    error: status === 500
      ? 'Something went wrong. Please try again.'
      : status === 503 && credentialsUnavailable
        ? 'Firebase credentials are missing or unavailable. Configure FIREBASE_PROJECT_ID and GOOGLE_APPLICATION_CREDENTIALS in .env.'
        : error.message
  });
}
