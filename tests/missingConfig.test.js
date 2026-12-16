import test from 'node:test';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

test('root serves the frontend with static middleware without exposing project files', async () => {
  const script = `
    const { default: app } = await import('./server/app.js');
    const server = app.listen(0, '127.0.0.1', async () => {
      try {
        const baseUrl = 'http://127.0.0.1:' + server.address().port;
        const home = await fetch(baseUrl + '/');
        const homeHtml = await home.text();
        const backendFile = await fetch(baseUrl + '/server/app.js');
        if (home.status !== 200 || !homeHtml.includes('<main id="app"') || backendFile.status !== 404) {
          process.exitCode = 1;
        }
      } catch {
        process.exitCode = 1;
      } finally {
        server.close();
      }
    });
  `;
  await execFileAsync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: process.cwd(),
    env: { ...process.env, FIREBASE_PROJECT_ID: '', GOOGLE_APPLICATION_CREDENTIALS: '' }
  });
});

test('database requests report missing Firebase credentials as HTTP 503', async () => {
  const script = `
    const { default: app } = await import('./server/app.js');
    const server = app.listen(0, '127.0.0.1', async () => {
      try {
        const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'Test User', email: 'test@example.edu', password: 'a-private-test-password' })
        });
        const body = await response.json();
        if (response.status !== 503 || !body.error.includes('credentials are missing or unavailable')) process.exitCode = 1;
      } catch {
        process.exitCode = 1;
      } finally {
        server.close();
      }
    });
  `;
  const environment = {
    ...process.env,
    FIREBASE_PROJECT_ID: '',
    GOOGLE_APPLICATION_CREDENTIALS: '',
    FIREBASE_SERVICE_ACCOUNT_JSON: '',
    FIRESTORE_EMULATOR_HOST: '',
    JWT_SECRET: 'private-test-secret-with-at-least-24-chars',
    SMTP_HOST: 'smtp.example.test',
    SMTP_PORT: '587',
    SMTP_USER: 'test-user',
    SMTP_PASS: 'test-password',
    SMTP_FROM: 'FindIT Test <findit@example.test>',
    APP_BASE_URL: 'http://localhost:3000'
  };
  await execFileAsync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: process.cwd(),
    env: environment
  });
});

test('registration explains missing email delivery configuration before creating an account', async () => {
  const script = `
    const { default: app } = await import('./server/app.js');
    const server = app.listen(0, '127.0.0.1', async () => {
      try {
        const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'Test User', email: 'test@example.edu', password: 'a-private-test-password' })
        });
        const body = await response.json();
        if (response.status !== 503 || !body.error.includes('SMTP_HOST') || !body.error.includes('APP_BASE_URL')) process.exitCode = 1;
      } catch {
        process.exitCode = 1;
      } finally {
        server.close();
      }
    });
  `;
  const environment = {
    ...process.env,
    FIREBASE_PROJECT_ID: '',
    GOOGLE_APPLICATION_CREDENTIALS: '',
    FIREBASE_SERVICE_ACCOUNT_JSON: '',
    FIRESTORE_EMULATOR_HOST: '',
    JWT_SECRET: 'private-test-secret-with-at-least-24-chars',
    SMTP_HOST: '',
    SMTP_PORT: '',
    SMTP_USER: '',
    SMTP_PASS: '',
    SMTP_FROM: '',
    APP_BASE_URL: ''
  };
  await execFileAsync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: process.cwd(),
    env: environment
  });
});

test('password recovery explains missing SMTP configuration without querying account records', async () => {
  const script = `
    const { default: app } = await import('./server/app.js');
    const server = app.listen(0, '127.0.0.1', async () => {
      try {
        const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'person@example.edu' })
        });
        const body = await response.json();
        const googleResponse = await fetch('http://127.0.0.1:' + server.address().port + '/api/auth/google-config');
        const googleBody = await googleResponse.json();
        if (response.status !== 503 || !body.error.includes('SMTP_HOST') || !body.error.includes('APP_BASE_URL') ||
            googleResponse.status !== 503 || !googleBody.error.includes('FIREBASE_WEB_API_KEY')) process.exitCode = 1;
      } catch {
        process.exitCode = 1;
      } finally {
        server.close();
      }
    });
  `;
  const environment = {
    ...process.env,
    FIREBASE_PROJECT_ID: '',
    GOOGLE_APPLICATION_CREDENTIALS: '',
    FIREBASE_SERVICE_ACCOUNT_JSON: '',
    FIREBASE_WEB_API_KEY: '',
    FIREBASE_AUTH_DOMAIN: '',
    FIREBASE_WEB_APP_ID: '',
    FIRESTORE_EMULATOR_HOST: '',
    JWT_SECRET: 'private-test-secret-with-at-least-24-chars',
    SMTP_HOST: '',
    SMTP_PORT: '',
    SMTP_USER: '',
    SMTP_PASS: '',
    SMTP_FROM: '',
    APP_BASE_URL: ''
  };
  await execFileAsync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: process.cwd(),
    env: environment
  });
});
