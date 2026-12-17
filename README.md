# FindIT – Campus Lost and Found

FindIT helps DOrSU students and personnel report lost belongings, post found items, browse listings, and privately submit claims.

## Requirements

- Node.js 22 or newer (Firebase Admin SDK 14.6.0 requires Node.js 22+)
- A Firebase project with Cloud Firestore enabled
- Firebase Admin credentials available through Application Default Credentials
- A Cloudinary account for item photographs

## Configure

```powershell
npm install
Copy-Item .env.example .env
```

Set these values in `.env`:

- `FIREBASE_PROJECT_ID=findit-dorsu`
- `GOOGLE_APPLICATION_CREDENTIALS` to the absolute path of the private service-account JSON file (keep that file outside the repository)
- `JWT_SECRET` to a privately generated random value of at least 24 characters
- `PORT=3000`
- `ADMIN_EMAIL` and `ADMIN_INITIAL_PASSWORD` to a private initial administrator email and password (the seed script requires a password of at least 16 characters)
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` from your Cloudinary account

Never paste credentials into chat, commit `.env`, or copy the service-account JSON into the repository. `.env` and service-account files are ignored by Git. Cloudinary credentials are read only by the Express backend; do not add them to browser code or log them.

## Email verification and password recovery

Email/password registration requires the user to verify their email before logging in. Verification and password recovery use the existing Firestore, bcrypt, and JWT authentication system; Google sign-in continues to use Firebase's verified Google identity. Configure the SMTP variables in `.env` using credentials from an email provider you control:

- `SMTP_HOST`: provider SMTP hostname.
- `SMTP_PORT`: provider's SMTP port (typically `587` for STARTTLS or `465` for implicit TLS).
- `SMTP_USER` and `SMTP_PASS`: provider-issued SMTP credentials; prefer an app password where supported.
- `SMTP_FROM`: a sender address authorized by that provider.
- `APP_BASE_URL`: the app's origin, such as `http://localhost:3000` for local development. Use an `https://` URL for any deployed app.

Do not use the example values as real credentials. Registration will not create an account unless the SMTP configuration is present; if the email provider rejects delivery, the account remains unverified and the user can request another verification code. Verification codes are six digits, expire after 10 minutes, can be used once, and are invalidated after five incorrect attempts. Resend responses do not disclose whether an email address is registered. Recovery requests also require SMTP configuration and use generic responses; reset tokens are stored only as hashes, expire after 30 minutes, and can be used once. Successfully changing a password invalidates existing JWT sessions. Use an app password or provider-issued SMTP credentials, and use HTTPS in `APP_BASE_URL` when deployed.

## Google sign-in

Google sign-in uses the Google provider enabled in Firebase Authentication. In Firebase project settings, add or select a Web App and copy its public Web API key, Auth domain, and App ID into `FIREBASE_WEB_API_KEY`, `FIREBASE_AUTH_DOMAIN`, and `FIREBASE_WEB_APP_ID` in `.env`. The project ID must match `FIREBASE_PROJECT_ID`. Add `localhost` and any deployed hostname to Firebase Authentication's authorized domains.

These Web App values are public client configuration, not service-account credentials. The browser obtains a Firebase ID token from Google's provider; Express verifies it with Firebase Admin, stores/loads the matching Firestore account, and issues FindIT's existing JWT. Email/password login remains on the existing bcrypt/JWT API. The browser loads the Firebase JavaScript SDK from Google's CDN, so Google sign-in requires network access to `gstatic.com`.

## Verify Firebase and run

```powershell
npm run check:firebase
npm start
```

The Firebase check performs an actual temporary Firestore write/read and deletes its test document. It reports connectivity separately from `/api/health`, which only reports whether Firebase was initialized. If credentials are missing or invalid, configure the variables above before testing database-backed features.

Open `http://localhost:3000`. To create the initial administrator and seed sample records, run `npm run seed` only after confirming the target project and approving those writes. The script does not use or print a default administrator password.

## Features

- Public item search and browse with type/category/location/status filters, sorting, and pagination.
- A first-visit entry screen with login, registration, and account-free visitor browsing.
- Registration/login with bcrypt password hashes, JWT verification, and rate limits.
- Email/password registration with one-time email ownership verification before login.
- Google sign-in through Firebase, with server-verified identity and FindIT JWT sessions.
- Forgot-password and one-time password recovery through configured SMTP email delivery.
- Lost/found reports with owner-protected edits and deletes.
- Private claim submission, administrator review, transactional approval, and a user-facing claim timeline.
- Private found-item verification details visible to administrators, not public item responses.
- Firestore-backed administrator statistics and charts.
- Responsive interface, client/server validation, inline feedback, and Cloudinary-backed item photographs.

## Item image storage (Cloudinary)

Lost and found report photos are uploaded by authenticated Express requests to Cloudinary's `findit` folder. Uploads accept JPG, PNG, WebP, or GIF files up to 5 MB; Cloudinary resizes images to fit within 1600×1600 pixels and applies automatic quality/format optimization. Firestore stores the HTTPS delivery URL and server-generated Cloudinary public ID. Replacing a photo saves the new item first and then removes the old asset. Removing a post soft-deletes its Firestore record and queues image deletion; failed deletions remain in Firestore for scheduled retries. Returning an item does not delete its photo. Claim evidence remains private and is not uploaded through the public item-photo workflow. This uses Cloudinary and does not enable Firebase Storage or Blaze billing.

Users can update their display name and optionally upload or replace a profile photo from Dashboard → Account Settings. Profile photos use the same authenticated 5 MB image validation and Cloudinary storage; the server keeps their public IDs private and schedules retryable cleanup when a photo is replaced.

Report titles are optional. If a title is omitted, FindIT uses the first line of the report description as the generated title.

Signed-in users can see a right-side Browse list of account names, profile photos, and active/inactive access status; emails and account IDs are not included. Users without a profile photo appear with an initial avatar. Administrators also see their existing management list. This is account status, not live online presence, and guests must sign in to view the directory.

## Deploy to Vercel

The root `app.js` exports the existing Express app for Vercel, while `server/app.js` remains the local/server import path. `vercel.json` schedules authenticated Cloudinary cleanup; the deployment build copies `index.html` and `src/` into Vercel's static `public/` directory. Run `npm run build:vercel` to verify or prepare those static assets locally. The generated `public/` directory is ignored by Git.

Import the GitHub repository into Vercel using the repository root as the project root. Vercel detects the Express app and uses the configured build command. Add these environment variables in the Vercel project settings (Production, Preview, and Development as needed):

- `FIREBASE_PROJECT_ID`
- `FIREBASE_SERVICE_ACCOUNT_JSON`: the complete service-account JSON value. Do not set `GOOGLE_APPLICATION_CREDENTIALS` on Vercel; that variable is a filesystem path for local development.
- `JWT_SECRET`
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`
- `CRON_SECRET`: a private random value of at least 16 characters, used to authorize the scheduled cleanup endpoint
- `FIREBASE_WEB_API_KEY`, `FIREBASE_AUTH_DOMAIN`, and `FIREBASE_WEB_APP_ID` for Google sign-in
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, and `APP_BASE_URL` for email verification and password recovery. Set `APP_BASE_URL` to the deployed HTTPS origin.

Add the deployed Vercel domain to Firebase Authentication's authorized domains. Set each variable in the Vercel environment where it is needed; do not copy credentials into source files or commit `.env`. After the first deployment, verify `/api/health`, registration/verification email delivery, Google sign-in, report uploads/replacements, and post removal. The scheduled cleanup runs every five minutes in production.

Vercel Functions default to a 4.5 MB request-body limit, while FindIT accepts image files up to 5 MB (plus multipart overhead). On Pro or Enterprise plans that support the request-body Public Beta, enable Fluid Compute, select Performance (4 GB) function memory, set `VERCEL_SUPPORT_LARGE_REQUEST_BODY=1`, and redeploy to retain the full upload limit. Without that opt-in, Vercel may reject large multipart uploads with HTTP 413 before they reach Express; smaller image uploads still work.

## API and tests

`requests.http` contains example success and failure requests for health, auth, items, claims, and admin endpoints. The API is rooted at `/api`. After registration, enter the six-digit code delivered by SMTP; request a new one through `POST /api/auth/resend-verification` and verify through `POST /api/auth/verify-email`.

Run the unit tests with:

```powershell
npm test
```

For API and Firestore workflow tests, run:

```powershell
npm run test:emulator
```

This command downloads the pinned Firebase CLI through `npx` and requires Java 21 or newer. It runs only against the `demo-findit` Firestore Emulator project and does not use service-account credentials or production data.

`/api/health` is not a Firestore connectivity test; use `npm run check:firebase` for that check. Do not run database-dependent tests against production data.

## AI assistance

`AI_LOG.md` records actual AI assistance used during this implementation. Add future entries as the team uses AI; do not invent entries.

## Project layout

```text
index.html
src/
  css/
  js/
    model.js
    controller.js
    logic/
    views/
  assets/
server/
  config/
  middleware/
  routes/
  services/
scripts/
tests/
requests.http
```

## Course activity alignment

1. Web essentials: semantic pages, responsive CSS, media, ES modules, and form validation.
2. Client-side logic: pure validation/formatting helpers with errors shown by the UI.
3. MVC: model, controller, view base class, and publisher/subscriber event handlers.
4. Consolidation: separated server layers and focused responsibilities.
5. Express: REST routes, middleware, fetch-based model, and HTTP examples.
6. Database/auth: Firestore persistence, bcrypt/JWT, private claims, and owner checks.
