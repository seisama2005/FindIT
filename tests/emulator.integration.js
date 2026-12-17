import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { createServer as createHttpServer } from 'node:http';
import { createServer as createNetServer } from 'node:net';
import { Writable } from 'node:stream';
import bcrypt from 'bcrypt';

await import('dotenv/config');
process.env.FIREBASE_PROJECT_ID = 'demo-findit';
process.env.JWT_SECRET = 'emulator-only-test-secret-with-enough-length';
process.env.FIREBASE_WEB_API_KEY = 'emulator-public-api-key';
process.env.FIREBASE_AUTH_DOMAIN = 'demo-findit.firebaseapp.test';
process.env.FIREBASE_WEB_APP_ID = '1:123456789:web:emulator';
delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
assert.ok(process.env.FIRESTORE_EMULATOR_HOST, 'Run this test through the Firestore Emulator.');

const [{ default: app }, { getDatabase }] = await Promise.all([
  import('../server/app.js'),
  import('../server/config/firebase.js')
]);

async function startSmtpCapture() {
  const messages = [];
  const server = createNetServer((socket) => {
    socket.setEncoding('utf8');
    socket.write('220 localhost FindIT test SMTP\r\n');
    let buffer = '';
    let readingMessage = false;
    let authStep = 0;

    socket.on('data', (chunk) => {
      buffer += chunk;
      while (true) {
        if (readingMessage) {
          const end = buffer.indexOf('\r\n.\r\n');
          if (end === -1) return;
          messages.push(buffer.slice(0, end));
          buffer = buffer.slice(end + 5);
          readingMessage = false;
          socket.write('250 Message accepted\r\n');
          continue;
        }

        const end = buffer.indexOf('\r\n');
        if (end === -1) return;
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        const command = line.toUpperCase();
        if (command.startsWith('EHLO') || command.startsWith('HELO')) {
          socket.write('250-localhost\r\n250-AUTH PLAIN LOGIN\r\n250 SIZE 52428800\r\n');
        } else if (command.startsWith('AUTH PLAIN ')) {
          socket.write('235 Authentication successful\r\n');
        } else if (command === 'AUTH PLAIN') {
          socket.write('334 \r\n');
          authStep = 3;
        } else if (command === 'AUTH LOGIN') {
          socket.write('334 VXNlcm5hbWU6\r\n');
          authStep = 1;
        } else if (authStep === 1) {
          socket.write('334 UGFzc3dvcmQ6\r\n');
          authStep = 2;
        } else if (authStep === 2 || authStep === 3) {
          socket.write('235 Authentication successful\r\n');
          authStep = 0;
        } else if (command.startsWith('MAIL FROM:') || command.startsWith('RCPT TO:')) {
          socket.write('250 Accepted\r\n');
        } else if (command === 'DATA') {
          socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
          readingMessage = true;
        } else if (command === 'QUIT') {
          socket.write('221 Bye\r\n');
          socket.end();
          return;
        } else {
          socket.write('250 Accepted\r\n');
        }
      }
    });
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return {
    messages,
    port: server.address().port,
    close: () => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  };
}

test('FindIT API workflows against an isolated Firestore Emulator', { timeout: 60000 }, async (t) => {
  const smtp = await startSmtpCapture();
  process.env.SMTP_HOST = '127.0.0.1';
  process.env.SMTP_PORT = String(smtp.port);
  process.env.SMTP_USER = 'emulator-test-user';
  process.env.SMTP_PASS = 'emulator-test-password';
  process.env.SMTP_FROM = 'FindIT Test <findit@example.test>';
  process.env.APP_BASE_URL = 'http://localhost:3000';

  const server = createHttpServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;
  const db = getDatabase();
  const suffix = randomUUID();
  const createdUsers = [];
  const createdItems = [];
  const createdClaims = [];
  const extraVerificationIds = [];
  const uploadedPublicIds = [];
  const cleanupPublicIds = new Set();
  const deletionCalls = [];
  let failNextUpload = false;
  let nextUploadFailureStatus = 0;
  let deletionFailuresRemaining = 0;
  let failItemSave = false;
  let replacementCheck = null;
  let replacementWasSavedBeforeDelete = false;
  process.env.CLOUDINARY_CLOUD_NAME = 'test-cloud';
  process.env.CLOUDINARY_API_KEY = 'test-api-key';
  process.env.CLOUDINARY_API_SECRET = 'test-api-secret';
  const [{ v2: cloudinary }, { processPendingCloudinaryDeletions }] = await Promise.all([
    import('cloudinary'),
    import('../server/services/imageCleanup.js')
  ]);
  t.mock.method(cloudinary.uploader, 'upload_stream', (options, callback) => {
    const publicId = `${options.folder}/${options.public_id}`;
    uploadedPublicIds.push(publicId);
    if (replacementCheck) replacementCheck.newPublicId = publicId;
    return new Writable({
      write(chunk, encoding, done) {
        done();
      },
      final(done) {
        done();
        queueMicrotask(() => {
          if (failNextUpload) {
            failNextUpload = false;
            callback(new Error('Mock Cloudinary upload failure.'));
            return;
          }
          if (nextUploadFailureStatus) {
            const status = nextUploadFailureStatus;
            nextUploadFailureStatus = 0;
            callback({ error: Object.assign(new Error('Mock Cloudinary upload denial.'), { http_code: status }) });
            return;
          }
          callback(null, {
            secure_url: `https://res.cloudinary.com/test-cloud/image/upload/${publicId}.jpg`,
            public_id: publicId
          });
        });
      }
    });
  });
  t.mock.method(cloudinary.uploader, 'destroy', async (publicId) => {
    deletionCalls.push(publicId);
    if (replacementCheck) {
      const savedItem = await db.collection('items').doc(replacementCheck.itemId).get();
      replacementWasSavedBeforeDelete = savedItem.data()?.imagePublicId === replacementCheck.newPublicId &&
        replacementCheck.newPublicId !== replacementCheck.previousPublicId;
      replacementCheck = null;
    }
    if (deletionFailuresRemaining > 0) {
      deletionFailuresRemaining -= 1;
      throw new Error('Mock Cloudinary deletion failure.');
    }
    return { result: 'ok' };
  });
  const itemDocumentPrototype = Object.getPrototypeOf(db.collection('items').doc(`mock-${suffix}`));
  const originalItemSet = itemDocumentPrototype.set;
  t.mock.method(itemDocumentPrototype, 'set', function (...args) {
    if (failItemSave && this.parent.id === 'items') {
      failItemSave = false;
      return Promise.reject(new Error('Mock Firestore item-save failure.'));
    }
    return originalItemSet.apply(this, args);
  });

  async function request(path, { method = 'GET', token, authHeader, body, form } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    else if (authHeader) headers.Authorization = authHeader;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: form || (body === undefined ? undefined : JSON.stringify(body))
    });
    const data = response.status === 204 ? null : await response.json();
    return { status: response.status, data };
  }

  async function register(name) {
    const email = `${name}-${suffix}@example.edu`;
    const firstEmailIndex = smtp.messages.length;
    const result = await request('/auth/register', {
      method: 'POST',
      body: { name, email, password: 'a-private-test-password' }
    });
    assert.equal(result.status, 201);
    createdUsers.push(createHash('sha256').update(email).digest('hex'));
    const userId = createHash('sha256').update(email).digest('hex');
    const verificationCode = smtp.messages[firstEmailIndex].replace(/=\r?\n/g, '')
      .match(/six-digit code[\s\S]{0,300}?(\d{6})/i)?.[1];
    assert.ok(verificationCode, 'Registration should send a six-digit verification code.');
    const storedVerification = await db.collection('emailVerifications').doc(userId).get();
    assert.equal(storedVerification.data().codeHash,
      createHmac('sha256', process.env.JWT_SECRET).update(`${email}:${verificationCode}`).digest('hex'));
    assert.equal('code' in storedVerification.data(), false);
    assert.equal(storedVerification.data().expiresAt - storedVerification.data().createdAt, 10 * 60 * 1000);

    if (name === 'owner') {
      const wrongPasswordLogin = await request('/auth/login', {
        method: 'POST',
        body: { email, password: 'wrong-password' }
      });
      assert.equal(wrongPasswordLogin.status, 401);
      const unverifiedLogin = await request('/auth/login', {
        method: 'POST',
        body: { email, password: 'a-private-test-password' }
      });
      assert.equal(unverifiedLogin.status, 403);
      const resendIndex = smtp.messages.length;
      const resend = await request('/auth/resend-verification', { method: 'POST', body: { email } });
      assert.equal(resend.status, 200);
      const unknownResend = await request('/auth/resend-verification', {
        method: 'POST',
        body: { email: `unknown-${suffix}@example.edu` }
      });
      assert.equal(unknownResend.status, resend.status);
      assert.deepEqual(unknownResend.data, resend.data);
      const resentCode = smtp.messages[resendIndex].replace(/=\r?\n/g, '')
        .match(/six-digit code[\s\S]{0,300}?(\d{6})/i)?.[1];
      assert.ok(resentCode, 'Resending should deliver a six-digit verification code.');
      const wrongCode = resentCode === '000000' ? '000001' : '000000';
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const rejectedCode = await request('/auth/verify-email', {
          method: 'POST',
          body: { email, code: wrongCode }
        });
        assert.equal(rejectedCode.status, 400);
      }
      const lockedCode = await request('/auth/verify-email', {
        method: 'POST',
        body: { email, code: resentCode }
      });
      assert.equal(lockedCode.status, 400);

      const secondResendIndex = smtp.messages.length;
      const secondResend = await request('/auth/resend-verification', { method: 'POST', body: { email } });
      assert.equal(secondResend.status, 200);
      const finalCode = smtp.messages[secondResendIndex].replace(/=\r?\n/g, '')
        .match(/six-digit code[\s\S]{0,300}?(\d{6})/i)?.[1];
      assert.ok(finalCode, 'A locked account should be able to request a fresh code.');
      const verified = await request('/auth/verify-email', {
        method: 'POST',
        body: { email, code: finalCode }
      });
      assert.equal(verified.status, 200);
      const reused = await request('/auth/verify-email', {
        method: 'POST',
        body: { email, code: finalCode }
      });
      assert.equal(reused.status, 400);
    } else {
      const verified = await request('/auth/verify-email', {
        method: 'POST',
        body: { email, code: verificationCode }
      });
      assert.equal(verified.status, 200);
      const reused = await request('/auth/verify-email', {
        method: 'POST',
        body: { email, code: verificationCode }
      });
      assert.equal(reused.status, 400);
    }
    return { email, user: { id: userId } };
  }

  async function createItem(token, overrides = {}) {
    const result = await request('/items', {
      method: 'POST',
      token,
      body: {
        name: 'Test found headphones',
        category: 'Electronics',
        description: 'Blue over-ear headphones with a case.',
        date: new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Manila',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit'
        }).format(new Date()),
        location: 'Test library',
        type: 'found',
        verificationDetails: 'A small scratch inside the case.',
        ...overrides
      }
    });
    if (result.status === 201) createdItems.push(result.data.item.id);
    return result;
  }

  function reportData(type = 'lost', overrides = {}) {
    return {
      name: type === 'found' ? 'Photo test found item' : 'Photo test lost item',
      category: 'Electronics',
      description: 'A report used to verify Cloudinary image storage.',
      date: new Date().toISOString().slice(0, 10),
      location: 'Test library',
      type,
      ...overrides
    };
  }

  function imageForm(item, bytes = Uint8Array.from([0xff, 0xd8, 0xff, 0x00])) {
    const form = new FormData();
    form.append('item', JSON.stringify(item));
    form.append('image', new Blob([bytes], { type: 'image/jpeg' }), 'test.jpg');
    return form;
  }

  function profileImageForm(name, bytes = Uint8Array.from([0xff, 0xd8, 0xff, 0x00])) {
    const form = new FormData();
    form.append('name', name);
    form.append('image', new Blob([bytes], { type: 'image/jpeg' }), 'profile.jpg');
    return form;
  }

  async function createClaim(token, itemId, explanation) {
    const result = await request('/claims', {
      method: 'POST',
      token,
      body: { itemId, explanation }
    });
    if (result.status === 201) createdClaims.push(result.data.claim.id);
    return result;
  }

  try {
    delete process.env.CRON_SECRET;
    const cleanupWithoutConfiguration = await request('/maintenance/cloudinary-cleanup');
    assert.equal(cleanupWithoutConfiguration.status, 503);
    process.env.CRON_SECRET = 'emulator-cron-secret';
    const cleanupWithoutAuthorization = await request('/maintenance/cloudinary-cleanup');
    assert.equal(cleanupWithoutAuthorization.status, 401);
    const cleanupAuthorized = await request('/maintenance/cloudinary-cleanup', {
      authHeader: `Bearer ${process.env.CRON_SECRET}`
    });
    assert.equal(cleanupAuthorized.status, 200);

    const health = await request('/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.database, 'configured');
    const googleConfig = await request('/auth/google-config');
    assert.equal(googleConfig.status, 200);
    assert.deepEqual(googleConfig.data.config, {
      apiKey: 'emulator-public-api-key',
      authDomain: 'demo-findit.firebaseapp.test',
      projectId: 'demo-findit',
      appId: '1:123456789:web:emulator'
    });
    const googleRequestWithoutToken = await request('/auth/google', { method: 'POST', body: {} });
    assert.equal(googleRequestWithoutToken.status, 400);

    const owner = await register('owner');
    const firstClaimant = await register('claimant-one');
    const secondClaimant = await register('claimant-two');

    const duplicate = await request('/auth/register', {
      method: 'POST',
      body: { name: 'Duplicate', email: owner.email, password: 'a-private-test-password' }
    });
    assert.equal(duplicate.status, 409);

    const login = await request('/auth/login', {
      method: 'POST',
      body: { email: owner.email, password: 'a-private-test-password' }
    });
    assert.equal(login.status, 200);
    assert.equal('passwordHash' in login.data.user, false);
    owner.token = login.data.token;

    const unauthenticatedDirectory = await request('/auth/directory');
    assert.equal(unauthenticatedDirectory.status, 401);
    const userDirectory = await request('/auth/directory', { token: owner.token });
    assert.equal(userDirectory.status, 200);
    assert.equal(userDirectory.data.users.some((entry) => entry.name === 'owner'), true);
    assert.deepEqual(Object.keys(userDirectory.data.users[0]).sort(), ['active', 'name', 'photoUrl']);

    const unauthenticatedProfileUpdate = await request('/auth/me', {
      method: 'PATCH',
      form: profileImageForm('Unauthorized edit')
    });
    assert.equal(unauthenticatedProfileUpdate.status, 401);

    const profileUpdate = await request('/auth/me', {
      method: 'PATCH',
      token: owner.token,
      form: profileImageForm('Updated owner profile')
    });
    assert.equal(profileUpdate.status, 200);
    assert.equal(profileUpdate.data.user.name, 'Updated owner profile');
    assert.match(profileUpdate.data.user.photoUrl, /^https:\/\/res\.cloudinary\.com\//);
    assert.equal('photoPublicId' in profileUpdate.data.user, false);
    const updatedProfileDirectory = await request('/auth/directory', { token: owner.token });
    const updatedProfileEntry = updatedProfileDirectory.data.users.find((entry) => entry.name === 'Updated owner profile');
    assert.equal(updatedProfileEntry.photoUrl, profileUpdate.data.user.photoUrl);
    const firstProfilePhoto = (await db.collection('users').doc(owner.user.id).get()).data();
    assert.equal(firstProfilePhoto.photoPublicId, uploadedPublicIds[uploadedPublicIds.length - 1]);
    assert.equal('photoPublicId' in (await request('/auth/me', { token: owner.token })).data.user, false);

    const profileReplacement = await request('/auth/me', {
      method: 'PATCH',
      token: owner.token,
      form: profileImageForm('Updated owner profile')
    });
    assert.equal(profileReplacement.status, 200);
    assert.equal(deletionCalls.includes(firstProfilePhoto.photoPublicId), true);
    const savedProfile = (await db.collection('users').doc(owner.user.id).get()).data();
    failNextUpload = true;
    const failedProfileUpload = await request('/auth/me', {
      method: 'PATCH',
      token: owner.token,
      form: profileImageForm('Name must not be saved')
    });
    assert.equal(failedProfileUpload.status, 502);
    const unchangedProfile = await request('/auth/me', { token: owner.token });
    assert.equal(unchangedProfile.data.user.name, 'Updated owner profile');
    assert.equal(unchangedProfile.data.user.photoUrl, savedProfile.photoUrl);
    nextUploadFailureStatus = 403;
    const deniedProfileUpload = await request('/auth/me', {
      method: 'PATCH',
      token: owner.token,
      form: profileImageForm('Upload permission test')
    });
    assert.equal(deniedProfileUpload.status, 502);
    assert.match(deniedProfileUpload.data.error, /HTTP 403.*upload permissions/);
    const singleCharacterName = await request('/auth/me', {
      method: 'PATCH',
      token: owner.token,
      body: { name: 'A' }
    });
    assert.equal(singleCharacterName.status, 200);
    assert.equal(singleCharacterName.data.user.name, 'A');
    await request('/auth/me', {
      method: 'PATCH',
      token: owner.token,
      body: { name: 'Updated owner profile' }
    });

    for (const claimant of [firstClaimant, secondClaimant]) {
      const claimantLogin = await request('/auth/login', {
        method: 'POST',
        body: { email: claimant.email, password: 'a-private-test-password' }
      });
      assert.equal(claimantLogin.status, 200);
      claimant.token = claimantLogin.data.token;
    }
    const badLogin = await request('/auth/login', {
      method: 'POST',
      body: { email: owner.email, password: 'wrong-password' }
    });
    assert.equal(badLogin.status, 401);

    const invalidRecoveryEmail = await request('/auth/forgot-password', {
      method: 'POST',
      body: { email: 'not-an-email' }
    });
    assert.equal(invalidRecoveryEmail.status, 400);
    const recoveryRequest = await request('/auth/forgot-password', {
      method: 'POST',
      body: { email: owner.email }
    });
    assert.equal(recoveryRequest.status, 200);
    assert.match(recoveryRequest.data.message, /If that email is registered/);
    const resetEmailIndex = smtp.messages.length - 1;
    const resetToken = smtp.messages[resetEmailIndex].replace(/=\r?\n/g, '')
      .match(/token=(?:3D)?([A-Za-z0-9_-]{43})/i)?.[1];
    assert.ok(resetToken, 'The SMTP test server should receive a valid reset link.');
    const storedReset = await db.collection('passwordResets').doc(owner.user.id).get();
    assert.equal(storedReset.data().tokenHash, createHash('sha256').update(resetToken).digest('hex'));
    assert.equal('token' in storedReset.data(), false);
    assert.equal(storedReset.data().expiresAt - storedReset.data().createdAt, 30 * 60 * 1000);

    const unknownRecoveryRequest = await request('/auth/forgot-password', {
      method: 'POST',
      body: { email: `unknown-${suffix}@example.edu` }
    });
    assert.equal(unknownRecoveryRequest.status, recoveryRequest.status);
    assert.deepEqual(unknownRecoveryRequest.data, recoveryRequest.data);
    assert.equal(smtp.messages.length, resetEmailIndex + 1);
    let lastRecoveryLimit;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      lastRecoveryLimit = await request('/auth/forgot-password', {
        method: 'POST',
        body: { email: `unknown-${suffix}@example.edu` }
      });
    }
    assert.equal(lastRecoveryLimit.status, 429);

    const expiredToken = randomUUID().replace(/-/g, '').slice(0, 43).padEnd(43, 'x');
    await db.collection('passwordResets').doc(`expired-${suffix}`).set({
      userId: 'missing-user',
      tokenHash: createHash('sha256').update(expiredToken).digest('hex'),
      createdAt: Date.now() - 31 * 60 * 1000,
      expiresAt: Date.now() - 1000,
      used: false
    });
    const expiredReset = await request('/auth/reset-password', {
      method: 'POST',
      body: { token: expiredToken, password: 'new-private-password', confirmPassword: 'new-private-password' }
    });
    assert.equal(expiredReset.status, 400);
    const invalidReset = await request('/auth/reset-password', {
      method: 'POST',
      body: { token: randomUUID().replace(/-/g, '').slice(0, 43).padEnd(43, 'x'), password: 'new-private-password', confirmPassword: 'new-private-password' }
    });
    assert.equal(invalidReset.status, 400);

    const expiredVerificationCode = '123456';
    const expiredVerificationEmail = `expired-verification-${suffix}@example.edu`;
    const expiredVerificationId = createHash('sha256').update(expiredVerificationEmail).digest('hex');
    extraVerificationIds.push(expiredVerificationId);
    await db.collection('emailVerifications').doc(expiredVerificationId).set({
      userId: expiredVerificationId,
      codeHash: createHmac('sha256', process.env.JWT_SECRET)
        .update(`${expiredVerificationEmail}:${expiredVerificationCode}`).digest('hex'),
      createdAt: Date.now() - 11 * 60 * 1000,
      expiresAt: Date.now() - 1000,
      attempts: 0,
      used: false
    });
    const expiredVerification = await request('/auth/verify-email', {
      method: 'POST',
      body: { email: expiredVerificationEmail, code: expiredVerificationCode }
    });
    assert.equal(expiredVerification.status, 400);
    const invalidVerification = await request('/auth/verify-email', {
      method: 'POST',
      body: { email: expiredVerificationEmail, code: '000000' }
    });
    assert.equal(invalidVerification.status, 400);

    const successfulReset = await request('/auth/reset-password', {
      method: 'POST',
      body: { token: resetToken, password: 'new-private-integration-password', confirmPassword: 'new-private-integration-password' }
    });
    assert.equal(successfulReset.status, 200);
    assert.equal((await db.collection('passwordResets').doc(owner.user.id).get()).data().used, true);
    const reusedReset = await request('/auth/reset-password', {
      method: 'POST',
      body: { token: resetToken, password: 'another-private-password', confirmPassword: 'another-private-password' }
    });
    assert.equal(reusedReset.status, 400);
    const invalidatedSession = await request('/auth/me', { token: owner.token });
    assert.equal(invalidatedSession.status, 401);
    const newPasswordLogin = await request('/auth/login', {
      method: 'POST',
      body: { email: owner.email, password: 'new-private-integration-password' }
    });
    assert.equal(newPasswordLogin.status, 200);
    owner.token = newPasswordLogin.data.token;
    const oldPasswordLogin = await request('/auth/login', {
      method: 'POST',
      body: { email: owner.email, password: 'a-private-test-password' }
    });
    assert.equal(oldPasswordLogin.status, 401);

    const roleEscalation = await request('/auth/me', {
      method: 'PATCH',
      token: owner.token,
      body: { name: 'Updated Owner', role: 'admin' }
    });
    assert.equal(roleEscalation.status, 200);
    assert.equal(roleEscalation.data.user.role, 'user');

    const adminEmail = `admin-${suffix}@example.edu`;
    const adminId = createHash('sha256').update(adminEmail).digest('hex');
    const adminPassword = 'a-private-admin-test-password';
    await db.collection('users').doc(adminId).set({
      name: 'Test Administrator',
      email: adminEmail,
      passwordHash: await bcrypt.hash(adminPassword, 4),
      role: 'admin',
      active: true,
      createdAt: new Date().toISOString()
    });
    createdUsers.push(adminId);
    const adminLogin = await request('/auth/login', {
      method: 'POST',
      body: { email: adminEmail, password: adminPassword }
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.data.token;

    const weakPassword = await request('/auth/register', {
      method: 'POST',
      body: { name: 'Weak Password', email: `weak-${suffix}@example.edu`, password: 'short' }
    });
    assert.equal(weakPassword.status, 400);

    const lost = await createItem(owner.token, { name: 'Lost wallet', type: 'lost', verificationDetails: '' });
    assert.equal(lost.status, 201);
    const found = await createItem(owner.token);
    assert.equal(found.status, 201);
    assert.equal(found.data.item.ownerName, 'Updated Owner');
    assert.match(found.data.item.ownerPhotoUrl, /^https:\/\/res\.cloudinary\.com\//);
    assert.equal('verificationDetails' in found.data.item, false);
    assert.equal('ownerId' in found.data.item, false);
    const foundId = found.data.item.id;

    const invalidDate = await createItem(owner.token, { date: '2026-02-31' });
    assert.equal(invalidDate.status, 400);
    const futureDate = new Date();
    futureDate.setUTCDate(futureDate.getUTCDate() + 2);
    const future = await createItem(owner.token, { date: futureDate.toISOString().slice(0, 10) });
    assert.equal(future.status, 400);

    const publicItem = await request(`/items/${foundId}`);
    assert.equal(publicItem.status, 200);
    assert.equal('verificationDetails' in publicItem.data.item, false);
    assert.equal('ownerId' in publicItem.data.item, false);
    assert.equal(publicItem.data.item.ownerName, 'Updated Owner');
    assert.match(publicItem.data.item.ownerPhotoUrl, /^https:\/\/res\.cloudinary\.com\//);
    const publicList = await request('/items?type=found');
    assert.equal(publicList.status, 200);
    assert.equal(publicList.data.items.some((item) => 'verificationDetails' in item), false);
    assert.equal(publicList.data.items.find((item) => item.id === foundId).ownerName, 'Updated Owner');
    const mine = await request('/items/mine', { token: owner.token });
    assert.equal(mine.status, 200);
    assert.equal(mine.data.items.some((item) => 'verificationDetails' in item), false);

    const updated = await request(`/items/${lost.data.item.id}`, {
      method: 'PUT',
      token: owner.token,
      body: {
        name: 'Updated lost wallet',
        category: 'Personal Belongings',
        description: 'Brown wallet with a plain cover.',
        date: found.data.item.date.slice(0, 10),
        location: 'Test library',
        type: 'lost'
      }
    });
    assert.equal(updated.status, 200);
    const forbiddenEdit = await request(`/items/${lost.data.item.id}`, {
      method: 'PUT',
      token: firstClaimant.token,
      body: { name: 'Not owned' }
    });
    assert.equal(forbiddenEdit.status, 403);
    const forbiddenPrivateEdit = await request(`/items/${foundId}`, {
      method: 'PUT',
      token: owner.token,
      body: { verificationDetails: 'changed by owner' }
    });
    assert.equal(forbiddenPrivateEdit.status, 403);

    const invalidItemDate = await createItem(owner.token, { date: '12/10/2026' });
    assert.equal(invalidItemDate.status, 400);
    const missingItem = await request('/items/not-a-real-item');
    assert.equal(missingItem.status, 404);
    const ownerClaim = await createClaim(owner.token, foundId, 'I can identify the unique mark on it.');
    assert.equal(ownerClaim.status, 403);

    const claimOne = await createClaim(firstClaimant.token, foundId, 'I can identify the unique mark on it.');
    const claimTwo = await createClaim(secondClaimant.token, foundId, 'I can identify the unique mark on it.');
    assert.equal(claimOne.status, 201);
    assert.equal(claimTwo.status, 201);
    const duplicateClaim = await createClaim(firstClaimant.token, foundId, 'I can identify the unique mark on it.');
    assert.equal(duplicateClaim.status, 409);
    const receivedClaims = await request('/claims/received', { token: owner.token });
    assert.equal(receivedClaims.status, 200);
    assert.equal(receivedClaims.data.claims.length, 2);
    assert.equal(receivedClaims.data.claims.every((claim) => claim.itemId === foundId), true);
    assert.equal(receivedClaims.data.claims.every((claim) => Boolean(claim.claimantName)), true);
    const thirdUserUnauthorizedView = await request('/claims/received', { token: firstClaimant.token });
    assert.equal(thirdUserUnauthorizedView.status, 200);
    assert.equal(thirdUserUnauthorizedView.data.claims.length, 0);
    const ownerNotifications = await request('/claims/notifications', { token: owner.token });
    assert.equal(ownerNotifications.status, 200);
    assert.equal(ownerNotifications.data.notifications.filter((entry) => entry.type === 'claim_received').length, 2);
    const ownerNotification = ownerNotifications.data.notifications.find((entry) => entry.type === 'claim_received');
    const unauthorizedNotificationRead = await request(`/claims/notifications/${ownerNotification.id}/read`, {
      method: 'PATCH',
      token: firstClaimant.token
    });
    assert.equal(unauthorizedNotificationRead.status, 403);
    const notificationRead = await request(`/claims/notifications/${ownerNotification.id}/read`, {
      method: 'PATCH',
      token: owner.token
    });
    assert.equal(notificationRead.status, 200);
    const privateClaims = await request('/claims/mine', { token: firstClaimant.token });
    assert.equal(privateClaims.status, 200);
    assert.equal(privateClaims.data.claims.length, 1);
    const forbiddenClaims = await request('/claims', { token: firstClaimant.token });
    assert.equal(forbiddenClaims.status, 403);
    const forbiddenAdmin = await request('/admin/overview', { token: firstClaimant.token });
    assert.equal(forbiddenAdmin.status, 403);

    const overview = await request('/admin/overview', { token: adminToken });
    assert.equal(overview.status, 200);
    assert.equal(overview.data.items.find((item) => item.id === foundId).verificationDetails, 'A small scratch inside the case.');
    assert.equal(overview.data.users.every((user) => !('passwordHash' in user)), true);
    assert.equal(Array.isArray(overview.data.stats.monthlyReports), true);
    assert.equal(overview.data.stats.monthlyReports.length, 12);
    const invalidFilter = await request('/admin/overview?from=2026-02-31', { token: adminToken });
    assert.equal(invalidFilter.status, 400);

    const claimantCannotApprove = await request(`/claims/${claimOne.data.claim.id}`, {
      method: 'PATCH',
      token: secondClaimant.token,
      body: { status: 'approved' }
    });
    assert.equal(claimantCannotApprove.status, 403);
    const approvedResponse = await request(`/claims/${claimOne.data.claim.id}`, {
      method: 'PATCH',
      token: owner.token,
      body: { status: 'approved' }
    });
    assert.equal(approvedResponse.status, 200);
    const approved = approvedResponse.data.claim;
    const claimantNotifications = await request('/claims/notifications', { token: firstClaimant.token });
    assert.equal(claimantNotifications.status, 200);
    assert.equal(claimantNotifications.data.notifications.some((entry) => entry.type === 'claim_approved'), true);

    const approvedItem = await request(`/items/${foundId}`);
    assert.equal(approvedItem.data.item.status, 'claim_approved');
    const directReturn = await request(`/items/${foundId}/status`, {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'returned' }
    });
    assert.equal(directReturn.status, 409);
    const editApprovedItem = await request(`/items/${foundId}`, {
      method: 'PUT',
      token: owner.token,
      body: {
        name: 'Edit after approval',
        category: 'Electronics',
        description: 'This report is locked.',
        date: found.data.item.date.slice(0, 10),
        location: 'Test library',
        type: 'found'
      }
    });
    assert.equal(editApprovedItem.status, 409);
    const deleteApprovedItem = await request(`/items/${foundId}`, { method: 'DELETE', token: owner.token });
    assert.equal(deleteApprovedItem.status, 409);
    const blockedNewClaim = await createClaim(secondClaimant.token, foundId, 'I can identify the unique mark on it.');
    assert.equal(blockedNewClaim.status, 409);

    const returned = await request(`/claims/${approved.id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'returned' }
    });
    assert.equal(returned.status, 200);
    assert.equal(returned.data.claim.status, 'returned');
    assert.deepEqual(returned.data.claim.statusHistory.map((entry) => entry.status), ['submitted', 'pending', 'approved', 'returned']);
    const returnedItem = await request(`/items/${foundId}`);
    assert.equal(returnedItem.data.item.status, 'returned');

    const losingClaimId = approved.id === claimOne.data.claim.id ? claimTwo.data.claim.id : claimOne.data.claim.id;
    const rejected = await request(`/claims/${losingClaimId}`, {
      method: 'PATCH',
      token: owner.token,
      body: { status: 'rejected' }
    });
    assert.equal(rejected.status, 200);
    const rejectedClaimant = approved.id === claimOne.data.claim.id ? secondClaimant : firstClaimant;
    const rejectedNotifications = await request('/claims/notifications', { token: rejectedClaimant.token });
    assert.equal(rejectedNotifications.data.notifications.some((entry) => entry.type === 'claim_rejected'), true);
    const invalidTransition = await request(`/claims/${losingClaimId}`, {
      method: 'PATCH',
      token: owner.token,
      body: { status: 'approved' }
    });
    assert.equal(invalidTransition.status, 409);

    const noToken = await request('/items', {
      method: 'POST',
      form: imageForm(reportData())
    });
    assert.equal(noToken.status, 401);
    const mismatchForm = imageForm(reportData(), Buffer.from('not an image'));
    const invalidUpload = await request('/items', { method: 'POST', token: owner.token, form: mismatchForm });
    assert.equal(invalidUpload.status, 400);
    const largeForm = imageForm(reportData(), Buffer.alloc(5 * 1024 * 1024 + 1));
    const oversizedUpload = await request('/items', { method: 'POST', token: owner.token, form: largeForm });
    assert.equal(oversizedUpload.status, 413);

    const photoCreate = await request('/items', {
      method: 'POST',
      token: owner.token,
      form: imageForm(reportData())
    });
    assert.equal(photoCreate.status, 201);
    const photoItemId = photoCreate.data.item.id;
    createdItems.push(photoItemId);
    assert.equal('imagePublicId' in photoCreate.data.item, false);
    const photoItemRef = db.collection('items').doc(photoItemId);
    let photoRecord = (await photoItemRef.get()).data();
    assert.match(photoRecord.imageUrl, /^https:\/\/res\.cloudinary\.com\//);
    assert.match(photoRecord.imagePublicId, /^findit\/[0-9a-f-]{36}$/i);
    assert.equal(photoRecord.imagePublicId, uploadedPublicIds[uploadedPublicIds.length - 1]);
    cleanupPublicIds.add(photoRecord.imagePublicId);
    const publicPhoto = await request(`/items/${photoItemId}`);
    assert.equal(publicPhoto.data.item.imageUrl, photoRecord.imageUrl);
    assert.equal('imagePublicId' in publicPhoto.data.item, false);
    const ownerPhotoList = await request('/items/mine', { token: owner.token });
    assert.equal(ownerPhotoList.data.items.find((item) => item.id === photoItemId).imageUrl, photoRecord.imageUrl);
    assert.equal('imagePublicId' in ownerPhotoList.data.items.find((item) => item.id === photoItemId), false);
    const adminPhotoOverview = await request('/admin/overview', { token: adminToken });
    assert.equal('imagePublicId' in adminPhotoOverview.data.items.find((item) => item.id === photoItemId), false);

    const uploadCountBeforeUnauthorizedEdit = uploadedPublicIds.length;
    const unauthorizedPhotoEdit = await request(`/items/${photoItemId}`, {
      method: 'PUT',
      token: firstClaimant.token,
      form: imageForm(reportData('lost', { name: 'Unauthorized replacement' }))
    });
    assert.equal(unauthorizedPhotoEdit.status, 403);
    assert.equal(uploadedPublicIds.length, uploadCountBeforeUnauthorizedEdit);

    const previousPublicId = photoRecord.imagePublicId;
    replacementCheck = { itemId: photoItemId, previousPublicId };
    const replacement = await request(`/items/${photoItemId}`, {
      method: 'PUT',
      token: owner.token,
      form: imageForm(reportData('lost', { name: 'Replaced item photo' }))
    });
    assert.equal(replacement.status, 200);
    assert.equal(replacementWasSavedBeforeDelete, true);
    photoRecord = (await photoItemRef.get()).data();
    assert.notEqual(photoRecord.imagePublicId, previousPublicId);
    assert.equal(replacement.data.item.imageUrl, photoRecord.imageUrl);
    assert.equal(deletionCalls.includes(previousPublicId), true);
    cleanupPublicIds.add(photoRecord.imagePublicId);
    const clientImageReference = await request('/items', {
      method: 'POST',
      token: owner.token,
      body: { ...reportData(), imageUrl: 'https://example.test/not-a-cloudinary-image.jpg' }
    });
    assert.equal(clientImageReference.status, 400);
    const clientPublicId = await request('/items', {
      method: 'POST',
      token: owner.token,
      body: { ...reportData(), imagePublicId: previousPublicId }
    });
    assert.equal(clientPublicId.status, 400);

    failNextUpload = true;
    const failedUpload = await request('/items', {
      method: 'POST',
      token: owner.token,
      form: imageForm(reportData('lost', { name: 'Upload failure test' }))
    });
    assert.equal(failedUpload.status, 502);

    failItemSave = true;
    deletionFailuresRemaining = 2;
    const failedSave = await request('/items', {
      method: 'POST',
      token: owner.token,
      form: imageForm(reportData('lost', { name: 'Firestore failure test' }))
    });
    assert.equal(failedSave.status, 503);
    const failedSavePublicId = uploadedPublicIds[uploadedPublicIds.length - 1];
    assert.equal(deletionCalls.includes(failedSavePublicId), true);
    assert.equal((await db.collection('items').where('imagePublicId', '==', failedSavePublicId).get()).empty, true);
    cleanupPublicIds.add(failedSavePublicId);
    const orphanCleanupQuery = await db.collection('cloudinaryImageCleanup')
      .where('publicId', '==', failedSavePublicId).get();
    assert.equal(orphanCleanupQuery.size, 1);
    const orphanCleanup = orphanCleanupQuery.docs[0];
    assert.equal(orphanCleanup.data().status, 'pending');
    await orphanCleanup.ref.update({ nextAttemptAt: 0 });
    const orphanRetry = await processPendingCloudinaryDeletions();
    assert.equal(orphanRetry.completed >= 1, true);
    assert.equal((await orphanCleanup.ref.get()).data().status, 'completed');

    const deleted = await request(`/items/${lost.data.item.id}`, { method: 'DELETE', token: owner.token });
    assert.equal(deleted.status, 204);
    const deletedItem = await request(`/items/${lost.data.item.id}`);
    assert.equal(deletedItem.status, 404);

    deletionFailuresRemaining = 1;
    const attackerSuppliedPublicId = 'findit/00000000-0000-4000-8000-000000000000';
    const failedCleanupDelete = await request(`/items/${photoItemId}`, {
      method: 'DELETE',
      token: owner.token,
      body: { imagePublicId: attackerSuppliedPublicId }
    });
    assert.equal(failedCleanupDelete.status, 202);
    assert.equal(deletionCalls.includes(attackerSuppliedPublicId), false);
    assert.equal(deletionCalls.includes(photoRecord.imagePublicId), true);
    assert.equal((await photoItemRef.get()).data().status, 'removed');
    const replacementCleanupQuery = await db.collection('cloudinaryImageCleanup')
      .where('publicId', '==', photoRecord.imagePublicId).get();
    assert.equal(replacementCleanupQuery.size, 1);
    const replacementCleanup = replacementCleanupQuery.docs[0];
    assert.equal(replacementCleanup.data().status, 'pending');
    await replacementCleanup.ref.update({ nextAttemptAt: 0 });
    const retryResult = await processPendingCloudinaryDeletions();
    assert.equal(retryResult.completed >= 1, true);
    assert.equal((await replacementCleanup.ref.get()).data().status, 'completed');
    assert.equal((await photoItemRef.get()).data().imagePublicId, photoRecord.imagePublicId);

    const returnedPhoto = await request('/items', {
      method: 'POST',
      token: owner.token,
      form: imageForm(reportData('lost', { name: 'Returned item photo' }))
    });
    assert.equal(returnedPhoto.status, 201);
    createdItems.push(returnedPhoto.data.item.id);
    const returnedPhotoRecord = (await db.collection('items').doc(returnedPhoto.data.item.id).get()).data();
    cleanupPublicIds.add(returnedPhotoRecord.imagePublicId);
    const deletionCountBeforeReturn = deletionCalls.length;
    const returnWithPhoto = await request(`/items/${returnedPhoto.data.item.id}/status`, {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'returned' }
    });
    assert.equal(returnWithPhoto.status, 200);
    assert.equal(deletionCalls.length, deletionCountBeforeReturn);
    assert.equal((await db.collection('items').doc(returnedPhoto.data.item.id).get()).data().imagePublicId,
      returnedPhotoRecord.imagePublicId);

    const adminRemovedPhoto = await request('/items', {
      method: 'POST',
      token: owner.token,
      form: imageForm(reportData('lost', { name: 'Admin removal test' }))
    });
    assert.equal(adminRemovedPhoto.status, 201);
    createdItems.push(adminRemovedPhoto.data.item.id);
    const adminRemovedRecord = (await db.collection('items').doc(adminRemovedPhoto.data.item.id).get()).data();
    cleanupPublicIds.add(adminRemovedRecord.imagePublicId);
    const adminRemoved = await request(`/items/${adminRemovedPhoto.data.item.id}/status`, {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'removed' }
    });
    assert.equal(adminRemoved.status, 200);
    assert.equal(deletionCalls.includes(adminRemovedRecord.imagePublicId), true);
    assert.equal((await db.collection('items').doc(adminRemovedPhoto.data.item.id).get()).data().status, 'removed');

    const registrationRateLimited = await request('/auth/register', {
      method: 'POST',
      body: { name: 'Rate Limited', email: `limited-${suffix}@example.edu`, password: 'a-private-test-password' }
    });
    assert.equal(registrationRateLimited.status, 429);

    let lastLogin;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      lastLogin = await request('/auth/login', {
        method: 'POST',
        body: { email: owner.email, password: 'invalid-password' }
      });
    }
    assert.equal(lastLogin.status, 429);
  } finally {
    const batch = db.batch();
    for (const id of createdClaims) batch.delete(db.collection('claims').doc(id));
    for (const id of createdItems) batch.delete(db.collection('items').doc(id));
    for (const id of createdUsers) batch.delete(db.collection('users').doc(id));
    for (const id of [...createdUsers, ...extraVerificationIds]) batch.delete(db.collection('emailVerifications').doc(id));
    for (const id of [`expired-${suffix}`, ...createdUsers]) batch.delete(db.collection('passwordResets').doc(id));
    for (const publicId of cleanupPublicIds) {
      const cleanupId = createHash('sha256').update(publicId).digest('hex');
      batch.delete(db.collection('cloudinaryImageCleanup').doc(cleanupId));
    }
    await batch.commit();
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await smtp.close();
  }
});
