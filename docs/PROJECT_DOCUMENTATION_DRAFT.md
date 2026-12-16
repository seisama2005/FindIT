# FindIT Project Documentation — Draft

> **Team action required:** This is a working draft based on the current code, not a finished submission. Rewrite the explanations in your own words, verify the activity mapping against your actual work, fill every bracketed field, add screenshots and signatures, then transfer it into the supplied DOCX template and export the final PDF to `docs/`. Do not invent team contributions, activity history, or sources.

## Cover page

**System name:** FindIT — Campus Lost and Found  
**One-sentence description:** FindIT helps DOrSU students and personnel report lost belongings, browse found-item listings, and privately submit claims.

| Name | Role | GitHub username |
|---|---|---|
| [Fill in each actual team member] | [Actual role] | [Username] |

| Item | Details |
|---|---|
| Section | [Fill in] |
| Repository URL | https://github.com/seisama2005/FindIT |
| Deployed URL | [A working full-stack deployment, if available; GitHub Pages alone does not run the API] |
| Date submitted | [Fill in] |
| Instructor | Kaarlo Ruy P. Sasiang |

## 1. Project Overview

### 1.1 Problem statement

DOrSU students and personnel may lose belongings or find items on campus. Without a shared listing system, they may rely on word of mouth or separate posts and have difficulty locating reports or confirming who owns a found item. FindIT provides one searchable place to report items and a private process for submitting ownership claims.

### 1.2 Target users

| User type | What they need to do |
|---|---|
| Student or university personnel | Browse listings, report lost or found items, submit claims, and track their own reports and claims. |
| Administrator or staff | Review claims, manage reports and user accounts, and view system statistics. |
| Visitor | Browse public listings without an account. |

### 1.3 Objectives

1. Let users create and browse lost/found reports with useful descriptions, dates, categories, and locations.
2. Let authenticated users manage their own reports and submit private claims for found items.
3. Give administrators tools to review claims, manage accounts and listings, and monitor activity.
4. Protect accounts and private data with server-side validation, authentication, and authorization.

### 1.4 Scope and limitations

FindIT includes public search, filters, sorting and pagination; email/password and Google sign-in; email ownership verification; password recovery; lost/found reports with optional Cloudinary-stored photographs; private claims; administrator review; and dashboards. Claim evidence remains private and is not included in the public item-photo workflow. The application is a web app, not a native mobile app. The full application requires a Node.js host, Firebase, and Cloudinary; GitHub Pages only serves static files.

### 1.5 Tech stack

| Layer | What we used |
|---|---|
| Front end | HTML, CSS, vanilla JavaScript ES modules |
| CSS framework | None |
| Server | Node.js 22+, Express 4, ES modules |
| Database | Cloud Firestore through Firebase Admin SDK |
| Authentication | bcrypt password hashes, JWT sessions, Firebase-verified Google identity |
| Other packages | Nodemailer, express-rate-limit, multer, dotenv |

## 2. System Features

> Confirm the activity column against the team's actual timeline before submitting.

| # | Feature | Description | Activity |
|---:|---|---|---:|
| 1 | Visitor browsing | Browse and search public lost/found listings. | 1, 5 |
| 2 | Account registration and login | Register, verify email with a six-digit code, sign in, and use Google sign-in. | 6 |
| 3 | Lost/found reports | Create, edit, view, remove, search, filter, sort, and paginate reports. | 5, 6 |
| 4 | Claims | Submit private claims and view a claim status timeline. | 5, 6 |
| 5 | Administrator dashboard | Review claims, manage users/reports, and view statistics. | 6 |
| 6 | Account recovery/settings | Update profile and recover a password through email. | 6 |

## 3. Activity 1 — Web Essentials and Modern JavaScript

### 3.1 Requirements checklist

| Requirement | Done | Where |
|---|---|---|
| Semantic pages for list, detail, forms, login/register | Yes | `index.html`; `src/js/views/` |
| Responsive CSS | Yes | `src/css/style.css`, `src/css/dashboard.css` |
| Image and video with alt text/captions | Yes | `HomeView.js`; `src/assets/media/guide.vtt` |
| ES modules | Yes | `index.html` loads `controller.js` with `type="module"` |
| ES6+ syntax | Yes | `src/js/` modules |
| Form prevalidation with inline errors | Yes | `src/js/logic/validation.js`, `src/js/controller.js`, form views |

### 3.2 What we built

Draft to rewrite in the team's own words: The front end is a single-page application with hash-based navigation. Separate view classes render the welcome, browse, item, form, authentication, and dashboard screens. Semantic HTML, responsive styles, a sample image, and a video with an English captions track support the user experience.

### 3.3 Media used

| Media file/source | Type and format | Why this format |
|---|---|---|
| Unsplash image URL in `src/js/views/HomeView.js` | Remote JPEG/WebP image delivered by the image service | Demonstrates an item-related hero image with alternative text. |
| MDN interactive examples flower clip referenced in `HomeView.js` | Remote MP4 video | Demonstrates native video controls. |
| `src/assets/media/guide.vtt` | WebVTT captions | Provides English captions for the sample video. |

### 3.4 Key code

Use the controller's form validation flow in `src/js/controller.js` and explain how validation errors are written into the matching field-error elements. Paste 10–30 lines from the current source into the supplied template and explain it yourselves.

### 3.5 Screenshots

- [Insert screenshot of the welcome/home screen; add figure number and caption.]
- [Insert screenshot of a report form showing inline validation; add figure number and caption.]

### 3.6 Challenges and solutions

[Describe a challenge your team actually encountered and how you solved it. Do not copy an example unless it happened to your team.]

## 4. Activity 2 — Client-side Application Logic

### 4.1 Requirements checklist

| Requirement | Done | Where |
|---|---|---|
| Pure business/validation functions without DOM code | Yes | `src/js/logic/validation.js`, `src/js/logic/itemLogic.js` |
| Invalid values cause errors | Yes | `ValidationError` and validation functions |
| UI catches errors and displays messages | Yes | `src/js/controller.js` |
| PHP money formatting uses `Intl.NumberFormat` | Yes | `formatCurrency` in `itemLogic.js` |
| Dates use `Intl.DateTimeFormat` | Yes | `formatDate` and `getTodayDate` in `itemLogic.js` |

### 4.2 What we built

Draft to rewrite: Client-side rules provide quick feedback before sending report, claim, login, and profile data. The controller catches validation errors and places messages beside the corresponding fields. Formatting helpers produce localized PHP currency and date strings.

### 4.3 Pure functions

| Function | Inputs | Returns | Throws when |
|---|---|---|---|
| `validateReport` | Report form values | `true` | Required fields, category, date, or estimated value are invalid. |
| `validateClaim` | Claim form values | `true` | Ownership explanation is missing or too short. |
| `validateCredentials` | Credentials and registration flag | `true` | Email/password/name or confirmation is invalid. |
| `formatCurrency` | PHP amount | Formatted string | No validation error; missing values return “Not provided.” |
| `formatDate` | Date and optional format settings | Formatted date | Invalid dates return “Date unavailable.” |

### 4.4 Why client-side validation is not enough

Rewrite in your own words: Browser code can be changed or bypassed, so it cannot be trusted to enforce security. A user can send requests directly to the API without using the forms. The server must validate every request, verify authentication and permissions, and enforce business rules before changing Firestore data.

### 4.5 Key code

Use `src/js/logic/validation.js` for the validation example and explain the error object and `ValidationError`.

### 4.6 Screenshots

- [Insert screenshot of inline client-side validation; add figure number and caption.]

### 4.7 Challenges and solutions

[Fill with a real team challenge and solution.]

## 5. Activity 3 — Web Application Design with MVC

### 5.1 Requirements checklist

| Requirement | Done | Where |
|---|---|---|
| `model.js` holds application state | Yes | `src/js/model.js` |
| Controller connects model and views | Yes | `src/js/controller.js` |
| Base View has render/error/spinner and is extended | Yes | `src/js/views/View.js` and other view classes |
| Publisher–subscriber handler flow | Yes | View `addHandler...` methods; controller callbacks |
| Targeted DOM updates preserve form input state | Yes | `displayFieldErrors` in `controller.js` updates only error elements |

### 5.2 What we built

Draft to rewrite: The model owns client state and API calls, the controller selects screens and coordinates actions, and views render UI and report user events through handler methods. This separation keeps API calls out of view classes and keeps rendering separate from business rules.

### 5.3 Folder structure

```text
src/
  css/
  assets/media/
  js/
    model.js
    controller.js
    logic/
    views/
```

### 5.4 Classes and modules

| Class/module | Extends | Responsibility |
|---|---|---|
| `View` | — | Shared rendering, spinner, error, toast, and navigation helpers. |
| `HomeView`, `BrowseView`, `ItemView`, `FormView`, `AuthView`, `DashboardView` | `View` | Render their respective pages and expose event handlers. |
| `model.js` | — | Client state and fetch-based API methods. |
| `controller.js` | — | Routing, validation, and coordination of views/model. |
| `logic/validation.js`, `logic/itemLogic.js` | — | Pure validation and formatting helpers. |

### 5.5 Publisher–subscriber flow

Example to verify and explain: the report form submit event is captured by `FormView.addHandlerSubmit`; the controller validates the values and calls `model.saveItem`; the controller then displays a message and navigates to the dashboard.

### 5.6 Key code

Use the `FormView.addHandlerSubmit` → controller `addHandlerSubmit` callback → `model.saveItem` path. Paste current 10–30 line excerpts and explain them.

### 5.7 Screenshots

- [Insert screenshot of an MVC screen/action; add figure number and caption.]

### 5.8 Challenges and solutions

[Fill with a real team challenge and solution.]

## 6. Activity 4 — Consolidation and Review

### 6.1 Requirements checklist

| Requirement | Done | Where |
|---|---|---|
| No DOM code in logic modules | Yes | `src/js/logic/` |
| No model calls inside views | Yes | `src/js/views/` |
| No stray global variables | Yes | Application state is module-scoped |
| One responsibility per module | Yes | `src/js/`, `server/` module structure |
| Review findings fixed and recorded | Partial | Add the team's actual before/after review below and link actual commits. |

### 6.2 What we built

[Explain the consolidation work your team actually performed.]

### 6.3 Review findings (before and after)

| Principle checked | Problem found | Fix applied | Commit |
|---|---|---|---|
| [Record a confirmed finding] | [What was wrong before] | [What changed] | [Actual commit URL] |

### 6.4 Key code

[Paste 10–30 lines that demonstrate a real consolidation/refinement and explain them.]

### 6.5 Screenshots

- [Insert screenshot; add figure number and caption.]

### 6.6 Challenges and solutions

[Fill with a real team challenge and solution.]

## 7. Activity 5 — Node.js and Express

### 7.1 Requirements checklist

| Requirement | Done | Where |
|---|---|---|
| Express serves app/assets | Yes; `/` serves `index.html` through route-scoped `express.static`, and `/src` serves front-end assets | `server/app.js` |
| REST API under `/api`, grouped routers | Yes | `server/routes/` |
| Full CRUD for main resource | Yes; item deletion is a soft removal and returns 204 | `server/routes/itemRoutes.js` |
| JSON, logger, 404, error middleware | Yes | `server/app.js`, `server/middleware/` |
| Async handlers | Yes | Route modules |
| Front-end fetch model | Yes | `src/js/model.js` |
| HTTP endpoint examples, including failures | Improved; see `requests.http` and emulator integration test | `requests.http`, `tests/emulator.integration.js` |

### 7.2 What we built

Draft to rewrite: Express serves the front end and provides REST endpoints grouped by authentication, items, claims, and admin functions. The browser model uses `fetch`. Middleware logs requests, parses JSON, reports unknown API routes, and converts errors into HTTP responses.

### 7.3 API endpoints

| Method | Endpoint | Auth? | Purpose |
|---|---|---:|---|
| GET | `/api/health` | No | Health/configuration status. |
| GET/POST | `/api/auth/...` | Varies | Registration, login, verification, recovery, Google sign-in, profile. |
| GET/POST/PUT/DELETE/PATCH | `/api/items/...` | Varies | Browse/detail/create/edit/remove/status/upload. |
| GET/POST/PATCH | `/api/claims/...` | Varies | Submit/list/review claims. |
| GET/PATCH | `/api/admin/...` | Admin | Overview and user management. |

Expand this table with the exact path, request shape, status codes, and errors your instructor expects. The concrete examples are in `requests.http`.

### 7.4 Middleware order

1. Request logger — records incoming request and response status.
2. `express.json()` — parses JSON bodies.
3. Root and static source handlers — serve `index.html` and `/src`.
4. API routers — route authentication, item, claim, and admin requests.
5. `/api` not-found handler — responds for unknown API routes.
6. Error handler — maps errors to safe HTTP responses.

### 7.5 Key code

Use a 10–30 line excerpt from `server/app.js` showing JSON middleware, route mounting, 404, and error handler.

### 7.6 Screenshots

- [Insert screenshot of the app/API test; add figure number and caption.]

### 7.7 Challenges and solutions

[Fill with a real team challenge and solution.]

## 8. Activity 6 — Database and Basic Auth

### 8.1 Requirements checklist

| Requirement | Done | Where |
|---|---|---|
| Real persistent database | Yes, Firestore; emulator workflow is tested | `server/config/firebase.js` |
| Related entities | Yes, users/items/claims via IDs such as `ownerId`, `userId`, and `itemId` | Route modules |
| Seed script | Yes | `scripts/seed.js` |
| Register/login and bcrypt | Yes | `server/routes/authRoutes.js` |
| JWT-protected changes | Yes | `server/middleware/auth.js`, route modules |
| Owner-only edits/deletes return 403 otherwise | Yes | `requireOwnerOrAdmin` and transactional recheck |
| Secrets in `.env`, example committed | Yes | `.env.example`; `.env` is ignored by Git |

### 8.2 What we built

Draft to rewrite: Firestore stores accounts, reports, claims, and verification/recovery records. The API hashes passwords with bcrypt, issues JWTs after login, verifies tokens on protected requests, and checks ownership or administrator role before allowing changes.

### 8.3 Database choice

Draft for team review: The project uses Cloud Firestore through Firebase Admin SDK. Explain why the team chose it, what you learned, and cite the actual documentation/resources you consulted.

### 8.4 Data model

| Entity | Field | Type/rule |
|---|---|---|
| users | `email` | String, normalized; required |
| users | `passwordHash` | String; required for password accounts |
| items | `ownerId` | User document ID; report owner |
| claims | `userId`, `itemId` | IDs referencing claimant and item |

Relationship: one user can own many item reports and submit many claims; each claim refers to one item and one user.

### 8.5 Authentication and authorization flow

1. User submits credentials; the client calls `/api/auth/login`.
2. Server loads the account, checks active/verified status, and compares the password with bcrypt.
3. Server returns a signed JWT; the client stores it and sends it as a Bearer token on protected API calls.
4. `requireAuth` verifies the JWT and current account/session version.
5. Owner/admin middleware checks the report's owner; a different user receives 403.

### 8.6 Key code

Use the auth middleware plus owner-check code from `server/middleware/auth.js`; explain each step in your own words.

### 8.7 Screenshots

- [Insert registration/verification screen screenshot.]
- [Insert protected dashboard or report screenshot.]

### 8.8 Challenges and solutions

[Fill with a real team challenge and solution.]

## 9. Setup and Installation

Draft run steps for a fresh machine:

```powershell
git clone https://github.com/seisama2005/FindIT.git
Set-Location FindIT
npm install
Copy-Item .env.example .env
# Fill private Firebase, JWT, and SMTP settings in .env
npm run check:firebase
npm start
```

Do not run `npm run seed` against a production project without confirming the target and approving the writes. `npm run dev` starts the watch-mode server.

### 9.1 Environment variables

| Variable | Purpose | Example (not a real secret) |
|---|---|---|
| `PORT` | Server port | `3000` |
| `FIREBASE_PROJECT_ID` | Firebase project | `demo-or-your-project-id` |
| `GOOGLE_APPLICATION_CREDENTIALS` | Private service-account file path | `C:\private\service-account.json` |
| `JWT_SECRET` | JWT signing secret, at least 24 characters | `replace-with-private-random-secret` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Verification/recovery email delivery | Use provider-issued settings; never publish the password. |
| `APP_BASE_URL` | Application origin | `http://localhost:3000` locally; HTTPS in production |
| `ADMIN_EMAIL`, `ADMIN_INITIAL_PASSWORD` | Seeded administrator | Private values; never include actual password in public docs. |

### 9.2 Sample accounts from the seed

The seed script creates an administrator using `ADMIN_EMAIL` and `ADMIN_INITIAL_PASSWORD` and inserts sample items. Fill in any demonstration accounts your team actually uses, but do not publish real passwords in a public repository.

## 10. AI Usage Summary

AI tools used: GitHub Copilot.

Summarize the current entries in `AI_LOG.md` in the supplied template. Include what was requested, what the tool provided, and what the team kept/changed/rejected. Verify each entry is accurate and keep the full log at the repository root.

### 10.1 What the AI got wrong

A real example from this work: the assistant suggested changing the Git remote to a repository under a different GitHub account, even though the team's target was `seisama2005/FindIT`. The team checked `git remote -v`, confirmed the remote was already correct, and identified the actual issue as GitHub authentication/permission. Describe this exchange in your own words and explain how you verified the correction.

## 11. Team Contributions

| Member | Activities/files worked on | Contribution summary |
|---|---|---|
| [Member name] | [Use actual Git history and work records] | [Describe actual work] |

At the time of this draft, the repository history had one commit and no activity tags. Recheck the history before submission. Do not claim activity-specific commits or contributions that the history does not show; ask the instructor how to handle missing historical milestones.

## 12. References

Add APA-formatted references for documentation and tutorials your team actually consulted. Do not list a source just because it is relevant; confirm it was used.

1. [Actual source consulted; APA format.]
2. [Actual source consulted; APA format.]

## 13. Certification

Transfer the certification statement from the supplied template. Each team member must review it and provide their own name, signature, and date. Do not fill or imitate another person's signature.
