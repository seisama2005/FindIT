import nodemailer from 'nodemailer';

const requiredVariables = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM', 'APP_BASE_URL'];

export function getPasswordResetEmailConfig() {
  const missing = requiredVariables.filter((name) => !process.env[name]?.trim());
  if (missing.length) {
    throw Object.assign(
      new Error(`Email delivery is not configured. Set ${missing.join(', ')} in .env.`),
      { statusCode: 503 }
    );
  }

  const port = Number(process.env.SMTP_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw Object.assign(new Error('SMTP_PORT must be a valid TCP port in .env.'), { statusCode: 503 });
  }

  let baseUrl;
  try {
    baseUrl = new URL(process.env.APP_BASE_URL);
  } catch {
    throw Object.assign(new Error('APP_BASE_URL must be an absolute application URL in .env.'), { statusCode: 503 });
  }
  const localHost = ['localhost', '127.0.0.1', '[::1]'].includes(baseUrl.hostname);
  if ((baseUrl.protocol !== 'https:' && !(baseUrl.protocol === 'http:' && localHost)) ||
      baseUrl.username || baseUrl.password || baseUrl.search || baseUrl.hash) {
    throw Object.assign(
      new Error('APP_BASE_URL must use HTTPS except for local development and must not include credentials, a query, or a fragment.'),
      { statusCode: 503 }
    );
  }

  return {
    host: process.env.SMTP_HOST.trim(),
    port,
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.SMTP_FROM,
    baseUrl: baseUrl.toString().replace(/\/$/, '')
  };
}

async function sendEmail(config, { to, subject, text, html }) {
  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    requireTLS: config.port === 587,
    auth: { user: config.user, pass: config.pass }
  });
  await transporter.sendMail({ from: config.from, to, subject, text, html });
}

export async function sendPasswordResetEmail(email, token) {
  const config = getPasswordResetEmailConfig();
  const resetUrl = `${config.baseUrl}/#/reset-password?token=${encodeURIComponent(token)}`;
  await sendEmail(config, {
    to: email,
    subject: 'Reset your FindIT password',
    text: `Use this link within 30 minutes to reset your FindIT password:\n\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
    html: `<p>Use this link within 30 minutes to reset your FindIT password:</p><p><a href="${resetUrl}">Reset your password</a></p><p>If you did not request this, you can ignore this email.</p>`
  });
}

export async function sendEmailVerificationCode(email, code) {
  const config = getPasswordResetEmailConfig();
  await sendEmail(config, {
    to: email,
    subject: 'Your FindIT email verification code',
    text: `Enter this six-digit code in FindIT within 10 minutes to verify your email address:\n\n${code}\n\nIf you did not create this account, you can ignore this email.`,
    html: `<p>Enter this six-digit code in FindIT within 10 minutes to verify your email address:</p><p style="font-size:24px;font-weight:bold;letter-spacing:6px">${code}</p><p>If you did not create this account, you can ignore this email.</p>`
  });
}
