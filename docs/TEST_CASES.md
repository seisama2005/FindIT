# FindIT System Testing Document

## 1. Introduction to System Testing

This document lists test cases for the implemented user-facing features of the FindIT DOrSU Lost and Found system.

The test cases are based on the source code and existing automated tests. They should not be changed or marked as passed unless the described result has been checked.

## 2. Testing Objectives

The testing objectives are to verify that:

- User registration and login features work correctly.
- Visitors and logged-in users can browse public listings.
- Lost and found reports can be created and managed.
- Claims can be submitted and viewed.
- Required form fields and invalid values are handled correctly.
- Image uploads are restricted to supported formats and sizes.
- Public responses do not expose private account or report information.

## 3. Testing Environment

| Item | Environment |
| --- | --- |
| Application | FindIT Express and browser-based frontend |
| Node.js test runner | `node:test` |
| Unit test command | `npm test` |
| Emulator command | `npm run test:emulator` |
| Emulator | Firestore Emulator |
| Image testing | Mocked Cloudinary upload and deletion services |
| Database testing | Isolated Firestore Emulator data |

The repository test suite is configured for Node.js 22 or newer. Image tests in the emulator use controlled mock uploads and deletions; they do not require live production image records.

## 4. Functional Test Cases

### TC-FUNC-001: Open the FindIT entry screen

- **Feature Being Tested:** Entry screen navigation
- **Preconditions:** The application is running and the user is not logged in.
- **Testing Steps:**
  1. Open the FindIT root address.
  2. Review the entry screen.
- **Expected Result:** The page shows Log in, Register, and Continue as a visitor options.
- **Actual Result:** The existing view test found all three entry options.
- **Status:** Passed

### TC-FUNC-002: Root homepage serves frontend content

- **Feature Being Tested:** Frontend serving
- **Preconditions:** The FindIT application server is running.
- **Testing Steps:**
  1. Request the root URL.
  2. Request a known project source route.
- **Expected Result:** The root returns HTML and project source routes are not publicly served.
- **Actual Result:** The missing-configuration test confirmed the frontend root served successfully and `/server/app.js` returned 404.
- **Status:** Passed

### TC-FUNC-003: API health endpoint

- **Feature Being Tested:** API health response
- **Preconditions:** The server is running.
- **Testing Steps:**
  1. Request `/api/health`.
  2. Review the response status and body.
- **Expected Result:** The endpoint returns HTTP 200 and a status of `ok`.
- **Actual Result:** A Vercel-mode smoke check received HTTP 200 with `status: "ok"`.
- **Status:** Passed

## 5. User Registration and Login Testing

### TC-AUTH-001: Password registration form

- **Feature Being Tested:** Registration fields
- **Preconditions:** The user opens the registration page.
- **Testing Steps:**
  1. Open **Register**.
  2. Review the form.
- **Expected Result:** The form requests full name, email, password, and confirm password.
- **Actual Result:** The registration view test confirmed the password confirmation field and registration controls.
- **Status:** Passed

### TC-AUTH-002: Login form

- **Feature Being Tested:** Login fields and recovery links
- **Preconditions:** The user opens the login page.
- **Testing Steps:**
  1. Open **Log in**.
  2. Review the form.
- **Expected Result:** The form shows email, password, Forgot Password, and resend verification links.
- **Actual Result:** The login view test confirmed the password field and recovery links.
- **Status:** Passed

### TC-AUTH-003: Google sign-in option

- **Feature Being Tested:** Google sign-in button
- **Preconditions:** The user opens Login or Register.
- **Testing Steps:**
  1. Review the authentication form.
  2. Inspect the Google sign-in control.
- **Expected Result:** A Continue with Google button is displayed.
- **Actual Result:** The authentication view test confirmed that the Google sign-in button is rendered.
- **Status:** Passed

### TC-AUTH-004: Missing Google sign-in configuration

- **Feature Being Tested:** Google sign-in configuration error
- **Preconditions:** Firebase Web configuration values are missing.
- **Testing Steps:**
  1. Request the Google sign-in configuration endpoint.
  2. Review the response.
- **Expected Result:** The endpoint returns HTTP 503 and identifies missing configuration.
- **Actual Result:** The missing-config test confirmed HTTP 503 and a missing Firebase Web API key message.
- **Status:** Passed

### TC-AUTH-005: Email verification screens

- **Feature Being Tested:** Six-digit email verification
- **Preconditions:** A registration process is ready for verification.
- **Testing Steps:**
  1. Open the verification code page.
  2. Open the resend verification page.
  3. Open the verified and invalid-verification results.
- **Expected Result:** The page explains six-digit verification and provides resend and login actions.
- **Actual Result:** The view test confirmed code input, resend controls, verified output, and invalid-code output.
- **Status:** Passed

### TC-AUTH-006: Password recovery view

- **Feature Being Tested:** Password recovery form
- **Preconditions:** The user opens Forgot Password.
- **Testing Steps:**
  1. Open the Forgot Password page.
  2. Review the email field and submit action.
- **Expected Result:** The page requests an email address and provides a Continue action.
- **Actual Result:** This view is implemented, but no dedicated browser test result was recorded.
- **Status:** Not Tested

### TC-AUTH-007: Registered account login

- **Feature Being Tested:** Email and password login
- **Preconditions:** The email account is registered, verified, and stored in the Firestore Emulator.
- **Testing Steps:**
  1. Submit an email and password.
  2. Submit an incorrect password.
  3. Submit valid credentials for a verified account.
- **Expected Result:** Invalid credentials are rejected and verified credentials receive a login response without a password hash.
- **Actual Result:** The Firestore Emulator integration workflow performed login checks and accepted the valid login.
- **Status:** Passed

## 6. Browse and Search Items Testing

### TC-BROWSE-001: Browse page displays lost and found labels

- **Feature Being Tested:** Lost and found item cards
- **Preconditions:** Browse results contain one lost and one found item.
- **Testing Steps:**
  1. Render Browse Items.
  2. Review the item labels and photos.
- **Expected Result:** Lost item and Found item labels appear before each item photograph.
- **Actual Result:** The view test confirmed Lost item and Found item labels are rendered.
- **Status:** Passed

### TC-BROWSE-002: Search item name or description

- **Feature Being Tested:** Search filter
- **Preconditions:** Public reports exist in the database.
- **Testing Steps:**
  1. Enter text in the Search field.
  2. Select Apply filters.
- **Expected Result:** Only listings whose item name or description contains the search text are shown.
- **Actual Result:** The browse search implementation exists, but no browser search workflow was recorded.
- **Status:** Not Tested

### TC-BROWSE-003: Filter by item type

- **Feature Being Tested:** Lost or found item type filter
- **Preconditions:** Public lost and found reports exist.
- **Testing Steps:**
  1. Select Lost or Found in Item type.
  2. Select Apply filters.
- **Expected Result:** The result list contains only the selected item type.
- **Actual Result:** The filter implementation exists, but no completed browser workflow was recorded.
- **Status:** Not Tested

### TC-BROWSE-004: Filter by category

- **Feature Being Tested:** Category filter
- **Preconditions:** Public reports from multiple categories exist.
- **Testing Steps:**
  1. Select a category.
  2. Select Apply filters.
- **Expected Result:** Only listings in the selected category are displayed.
- **Actual Result:** The category filter implementation exists, but no completed browser workflow was recorded.
- **Status:** Not Tested

### TC-BROWSE-005: Filter by location and status

- **Feature Being Tested:** Location and status filters
- **Preconditions:** Reports exist with different locations and statuses.
- **Testing Steps:**
  1. Enter a location.
  2. Select a status.
  3. Select Apply filters.
- **Expected Result:** Listings match the entered location and selected status.
- **Actual Result:** The form fields and server filtering implementation exist, but no completed browser workflow was recorded.
- **Status:** Not Tested

### TC-BROWSE-006: Sort and paginate results

- **Feature Being Tested:** Sorting and page navigation
- **Preconditions:** Public results require sorting and, if available, more than one page.
- **Testing Steps:**
  1. Select Newest first or Oldest first.
  2. Select a result page if page controls are displayed.
- **Expected Result:** Results follow the selected sort order and page navigation updates the results.
- **Actual Result:** The sort and pagination controls are implemented, but no browser workflow was recorded.
- **Status:** Not Tested

### TC-BROWSE-007: Signed-in user directory

- **Feature Being Tested:** Browse page user account directory
- **Preconditions:** The user is logged in and the directory endpoint is available.
- **Testing Steps:**
  1. Open Browse Items.
  2. Review the Users panel.
- **Expected Result:** The panel shows names, profile photos or initial avatars, and active or inactive access status. It does not show email addresses or account IDs.
- **Actual Result:** The view test passed for names and status. The emulator test confirmed profile-photo URL, name, and access status are returned without account IDs or email values.
- **Status:** Passed

## 7. Lost and Found Item Reporting Testing

### TC-REPORT-001: Lost and found report form

- **Feature Being Tested:** Report form and optional item title
- **Preconditions:** The user is logged in.
- **Testing Steps:**
  1. Open Report an Item.
  2. Select Lost item or Found item.
  3. Review the form fields.
- **Expected Result:** The form shows category, date, description, location, optional name, and the appropriate optional fields.
- **Actual Result:** The view test confirmed the item name is optional and generated-title guidance is displayed.
- **Status:** Passed

### TC-REPORT-002: Submit a valid lost report

- **Feature Being Tested:** Lost report creation
- **Preconditions:** Required fields are complete and the user is authenticated.
- **Testing Steps:**
  1. Select Lost item.
  2. Enter category, date, description, and location.
  3. Submit the report.
- **Expected Result:** The report is saved as active and receives a reference.
- **Actual Result:** The validation test accepted a complete lost record. Emulator workflow tests created lost reports.
- **Status:** Passed

### TC-REPORT-003: Submit a valid found report

- **Feature Being Tested:** Found report creation
- **Preconditions:** Required fields are complete and the user is authenticated.
- **Testing Steps:**
  1. Select Found item.
  2. Enter category, date, description, location, and optional private details.
  3. Submit the report.
- **Expected Result:** The found report is saved as active and private verification details are excluded from public responses.
- **Actual Result:** Emulator workflow tests confirmed public responses exclude private verification details.
- **Status:** Passed

### TC-REPORT-004: Edit a personal active report

- **Feature Being Tested:** Personal report editing
- **Preconditions:** The report belongs to the logged-in user and its status is active.
- **Testing Steps:**
  1. Open My Lost Items or My Found Items.
  2. Select Edit.
  3. Update the report.
  4. Select Save changes.
- **Expected Result:** The active personal report is updated and the report type cannot be changed.
- **Actual Result:** Emulator workflow tests checked an authorized update and rejected unauthorized or unsupported edits.
- **Status:** Passed

### TC-REPORT-005: Remove a personal active report

- **Feature Being Tested:** Personal report removal
- **Preconditions:** The report belongs to the logged-in user and its status is active.
- **Testing Steps:**
  1. Open My Lost Items or My Found Items.
  2. Select Remove.
  3. Confirm removal.
- **Expected Result:** The report status becomes removed and it no longer appears in public listings.
- **Actual Result:** The emulator workflow tested removal and confirmed the public item is no longer available.
- **Status:** Passed

## 8. Claim Submission Testing

### TC-CLAIM-001: Claim validation

- **Feature Being Tested:** Ownership explanation validation
- **Preconditions:** The user opens the private claim form on an active found item.
- **Testing Steps:**
  1. Leave the explanation blank.
  2. Enter fewer than 10 characters.
  3. Enter at least 10 meaningful characters.
- **Expected Result:** Blank and short explanations are rejected; a valid explanation is accepted.
- **Actual Result:** The validation unit tests confirmed rejection below 10 characters and accepted a meaningful explanation.
- **Status:** Passed

### TC-CLAIM-002: Submit a claim

- **Feature Being Tested:** Found-item claim submission
- **Preconditions:** The user is logged in, the found item is active, and the user does not own the report.
- **Testing Steps:**
  1. Open an active found-item detail page.
  2. Select Submit a claim.
  3. Enter an ownership explanation and optional details.
  4. Select Send private claim.
- **Expected Result:** A private claim is created with Submitted and Pending status history entries.
- **Actual Result:** Emulator workflow tests created claims and retrieved one private claim in My Claims.
- **Status:** Passed

### TC-CLAIM-003: Prevent duplicate active claim

- **Feature Being Tested:** Duplicate claim protection
- **Preconditions:** The user already has a pending or approved claim for the item.
- **Testing Steps:**
  1. Submit another claim for the same item.
- **Expected Result:** The system rejects the duplicate claim.
- **Actual Result:** The emulator workflow tested existing claims and duplicate protection.
- **Status:** Passed

### TC-CLAIM-004: Track claim status

- **Feature Being Tested:** My Claims timeline
- **Preconditions:** A claim exists with status history.
- **Testing Steps:**
  1. Open Dashboard.
  2. Select My Claims.
  3. Review the claim cards.
- **Expected Result:** The page shows item reference, status, submitted time, updated time, and status history.
- **Actual Result:** The dashboard view test confirmed item name, reference, Submitted, Pending, and Approved timeline labels.
- **Status:** Passed

### TC-CLAIM-005: Returned claim status

- **Feature Being Tested:** Returned status history
- **Preconditions:** An approved claim is available.
- **Testing Steps:**
  1. Complete the status transition to returned.
  2. Review the claim and item.
- **Expected Result:** The claim status and history include returned, and the item status becomes Returned.
- **Actual Result:** Emulator workflow tests confirmed the returned status history and returned item status.
- **Status:** Passed

## 9. User Dashboard Testing

### TC-DASH-001: Personal claim timeline

- **Feature Being Tested:** Claim timeline display
- **Preconditions:** The user is logged in and has a claim.
- **Testing Steps:**
  1. Open the Dashboard.
  2. Select My Claims.
- **Expected Result:** Submitted, Pending, Approved, Rejected, or Returned history is displayed where applicable.
- **Actual Result:** The dashboard view test confirmed timeline rendering for an approved claim.
- **Status:** Passed

### TC-DASH-002: Personal profile settings

- **Feature Being Tested:** Account name and profile photo settings
- **Preconditions:** The user is logged in.
- **Testing Steps:**
  1. Open Account Settings.
  2. Review name, email, and photo controls.
- **Expected Result:** The name and profile photo controls are displayed and the email is shown as non-editable.
- **Actual Result:** The view test confirmed the profile form, photo input, and email display.
- **Status:** Passed

### TC-DASH-003: Update profile name and photo

- **Feature Being Tested:** Profile update
- **Preconditions:** The user is logged in.
- **Testing Steps:**
  1. Enter a valid name.
  2. Upload an optional valid image.
  3. Save account settings.
- **Expected Result:** The profile name and photo are saved and private photo IDs are not returned publicly.
- **Actual Result:** Emulator workflow tests confirmed profile updates, photo replacement, failed upload handling, and private photo IDs.
- **Status:** Passed

### TC-DASH-004: Personal report lists

- **Feature Being Tested:** My Lost Items and My Found Items
- **Preconditions:** The user has personal reports.
- **Testing Steps:**
  1. Open Dashboard.
  2. Open My Lost Items.
  3. Open My Found Items.
- **Expected Result:** The user can view personal reports and access View, Edit, or Remove actions when allowed.
- **Actual Result:** The dashboard implementation and emulator report workflow exist, but no dedicated complete browser test was recorded.
- **Status:** Not Tested

## 10. Form Validation Testing

### TC-VAL-001: Required report fields

- **Feature Being Tested:** Report required-field validation
- **Preconditions:** A report form is open.
- **Testing Steps:**
  1. Leave category, date, description, or location blank.
  2. Submit the form.
- **Expected Result:** Each blank required field shows **This field is required.**
- **Actual Result:** Validation unit tests and server validation confirmed missing required fields.
- **Status:** Passed

### TC-VAL-002: Unsupported category

- **Feature Being Tested:** Report category validation
- **Preconditions:** A report form is open.
- **Testing Steps:**
  1. Submit a category that is not in the supported list.
- **Expected Result:** The category is rejected.
- **Actual Result:** Unit tests confirmed the unsupported category is rejected.
- **Status:** Passed

### TC-VAL-003: Future or invalid report date

- **Feature Being Tested:** Report date validation
- **Preconditions:** A report form is open.
- **Testing Steps:**
  1. Enter an invalid calendar date.
  2. Enter a date later than today.
- **Expected Result:** The invalid date format and future date are rejected.
- **Actual Result:** Unit tests confirmed both conditions.
- **Status:** Passed

### TC-VAL-004: Optional item name and name length

- **Feature Being Tested:** Item name validation
- **Preconditions:** A report form is open.
- **Testing Steps:**
  1. Leave the item name blank.
  2. Enter more than 100 characters.
- **Expected Result:** A blank name is accepted and the description first line is used as the title. A name longer than 100 characters is rejected.
- **Actual Result:** Unit tests confirmed optional titles and name generation. The server and client validation also enforce the length rule.
- **Status:** Passed

### TC-VAL-005: Private found-report details length

- **Feature Being Tested:** Found-report verification detail validation
- **Preconditions:** The found-report form is open.
- **Testing Steps:**
  1. Enter private verification details longer than 1,000 characters.
- **Expected Result:** The value is rejected.
- **Actual Result:** Unit tests confirmed the 1,000-character limit.
- **Status:** Passed

### TC-VAL-006: Negative estimated value

- **Feature Being Tested:** Lost-item estimated value validation
- **Preconditions:** The lost-item report form is open.
- **Testing Steps:**
  1. Enter a negative estimated value.
- **Expected Result:** The value is rejected.
- **Actual Result:** Unit tests confirmed a negative value is rejected.
- **Status:** Passed

### TC-VAL-007: Password and credential validation

- **Feature Being Tested:** Registration and login credential validation
- **Preconditions:** The authentication form is open.
- **Testing Steps:**
  1. Enter an invalid email.
  2. Enter a short password.
  3. Enter mismatched confirmation passwords.
- **Expected Result:** The form shows the applicable email, password, or confirmation error.
- **Actual Result:** Unit tests confirmed email, password, and password-confirmation validation.
- **Status:** Passed

## 11. Image Upload Testing

### TC-IMG-001: Unsupported item image content

- **Feature Being Tested:** Report image format validation
- **Preconditions:** The user is authenticated and opens a report form.
- **Testing Steps:**
  1. Select a file whose content does not match an allowed image type.
  2. Submit the report.
- **Expected Result:** The server rejects the file.
- **Actual Result:** The emulator workflow sent mismatched image content and received HTTP 400.
- **Status:** Passed

### TC-IMG-002: Oversized item image

- **Feature Being Tested:** Report image size limit
- **Preconditions:** The user is authenticated.
- **Testing Steps:**
  1. Select an image larger than 5 MB.
  2. Submit the report.
- **Expected Result:** The server rejects the file as too large.
- **Actual Result:** Emulator workflow tests verified the oversized upload response.
- **Status:** Passed

### TC-IMG-003: Valid report image upload

- **Feature Being Tested:** Report image Cloudinary upload
- **Preconditions:** The user is authenticated and the image is valid.
- **Testing Steps:**
  1. Submit a lost or found report with a valid JPEG.
- **Expected Result:** The report stores an HTTPS image URL and does not expose the server-managed public ID.
- **Actual Result:** Emulator workflow tests confirmed an HTTPS image URL and private public-ID storage.
- **Status:** Passed

### TC-IMG-004: Replace report photo

- **Feature Being Tested:** Report image replacement
- **Preconditions:** An active report already has an uploaded image.
- **Testing Steps:**
  1. Edit the report.
  2. Select a valid replacement photograph.
  3. Save changes.
- **Expected Result:** The saved report uses the replacement image and the previous image is scheduled or cleaned up according to the configured cleanup workflow.
- **Actual Result:** Emulator workflow tests confirmed replacement and deletion scheduling.
- **Status:** Passed

### TC-IMG-005: Remove report photo through report removal

- **Feature Being Tested:** Report image cleanup
- **Preconditions:** The report has an uploaded image.
- **Testing Steps:**
  1. Remove the personal active report.
- **Expected Result:** The report becomes removed and image cleanup is scheduled or completed.
- **Actual Result:** Emulator workflow tests verified cleanup behavior for removed reports.
- **Status:** Passed

### TC-IMG-006: Profile photo upload and replacement

- **Feature Being Tested:** Account profile photo
- **Preconditions:** The user is logged in.
- **Testing Steps:**
  1. Upload a valid profile image.
  2. Replace it with another valid profile image.
- **Expected Result:** The profile photo URL is updated and replaced photo cleanup is recorded.
- **Actual Result:** Emulator workflow tests confirmed profile photo upload, replacement, private public IDs, and directory photo updates.
- **Status:** Passed

## 12. Summary of Testing Results

| Test Area | Passed | Not Tested |
| --- | ---: | ---: |
| General functional | 3 | 0 |
| User registration and login | 6 | 1 |
| Browse and search | 2 | 5 |
| Lost and found reporting | 5 | 0 |
| Claim submission | 5 | 0 |
| User dashboard | 3 | 1 |
| Form validation | 7 | 0 |
| Image upload | 6 | 0 |

The recorded automated unit and emulator tests cover registration views, login workflows, report validation, report creation and editing, claims, dashboard views, profile updates, browse labels, and image handling.

Some browser-only interactions have not been recorded as tested and remain **Not Tested**. These include manual search filtering, location and status filter changes, sort and pagination interaction, password recovery browser behavior, and complete personal report dashboard navigation.
