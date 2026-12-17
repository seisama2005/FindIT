# Report an Item

## 1. Introduction to the Report an Item feature

The Report an Item feature allows a logged-in FindIT user to publish a lost item or found item on the campus listings. A report can include an item name, category, date, description, location, estimated value for a lost item, private details for a found item, and an optional photograph.

When a report is submitted, FindIT creates a reference for it and assigns an **active** status.

## 2. How to access the reporting form

1. Log in to your FindIT account.
2. Select **Report an Item** from the top navigation.
3. The report form opens with **Lost item** as the default choice.
4. Use the **Lost item** or **Found item** link near the top of the form to choose the report type.

You can also open the reporting form from the homepage or other item pages:

- Select **Report an Item** from the homepage or navigation.
- Select **Report a found item** from a lost-item detail page.

If you are not logged in, FindIT will ask you to log in before it opens or submits the report form.

## 3. How to report a LOST item

1. Open **Report an Item**.
2. Select **Lost item**.
3. Enter or leave the item name.
4. Select a category.
5. Enter the date the item was lost.
6. Describe the item.
7. Enter the location where the item was last seen.
8. Optionally enter an estimated value in Philippine pesos.
9. Optionally select an item photograph.
10. Select **Submit report**.

The lost-item form uses **Date lost** and **Location last seen** for the date and location fields.

## 4. How to report a FOUND item

1. Open **Report an Item**.
2. Select **Found item**.
3. Enter or leave the item name.
4. Select a category.
5. Enter the date the item was found.
6. Describe the item.
7. Enter the location where the item was found.
8. Optionally enter private verification details.
9. Optionally select an item photograph.
10. Select **Submit report**.

The found-item form uses **Date found** and **Location found** for the date and location fields.

The **Private verification details** field is available only when creating a found report. It is optional and is used to store details that may help verify ownership. The field is not a public description.

## 5. Required and optional form fields

### Required fields

The following fields are required:

- Category
- Date lost or Date found
- Description
- Location last seen or Location found

Required fields are marked with an asterisk.

### Optional fields

The following fields are optional:

- Item name
- Estimated value for lost items
- Private verification details for a newly created found item
- Item photograph

### Item name

The item name field accepts up to 100 characters.

If you leave the item name blank, FindIT uses the first line of the description as the report title. If no title can be generated from the description, the system uses a title based on the selected category.

### Categories

Choose one of these categories:

- Electronics
- Personal Belongings
- Identification Cards
- School Supplies
- Clothing
- Accessories
- Others

### Estimated value

For a lost item, the estimated value is an optional number in Philippine pesos. It must be non-negative and can include decimal values.

## 6. How to provide item descriptions and locations

### Description

Enter the item description in the **Description** field. This field is required and may contain up to 2,000 characters.

A useful description can include:

- The item type or appearance.
- Color or size.
- Brand or model name, if known.
- Distinguishing features.
- Any relevant but non-sensitive details.

Do not include passwords, phone numbers, home addresses, full identification numbers, or other sensitive information in the public description.

### Location

Enter the exact or closest known campus location in the location field.

- Lost item: enter the location in **Location last seen**.
- Found item: enter the location in **Location found**.

The location field is required and may contain up to 200 characters. Short, specific examples include a building name, campus facility, room, lobby, or study area.

## 7. How to upload item photographs

The **Item photograph** field is optional.

1. Select **Choose File** or the item photograph input.
2. Select a JPG, PNG, WebP, or GIF image.
3. Confirm that the file is no larger than 5 MB.
4. Check the preview shown below the input.

FindIT displays a preview before submission. When a report is submitted, the photograph is uploaded and shown on the public report if the upload succeeds.

The browser checks for the following formats:

- JPG
- PNG
- WebP
- GIF

The browser also checks for a file size limit of 5 MB. The server also verifies the file content and format.

When editing an existing report, choosing a new photograph replaces the previous report photo. The original image is cleaned up separately after the update.

## 8. How to submit a report

1. Complete the required fields.
2. Add optional information if available.
3. Review the item name, category, date, description, and location.
4. Check the photograph preview, if a photograph was selected.
5. Select **Submit report**.

After submission, FindIT creates a report reference and returns to the user dashboard.

If saving fails, the form displays an error message. Keep the form open and correct or retry as indicated by the message.

## 9. How to edit or remove an existing personal report

Editing and removing are available from the signed-in user's Dashboard.

### Edit a report

1. Open **Dashboard**.
2. Open **My Lost Items** or **My Found Items**.
3. Find the report you want to change.
4. Select **Edit**.
5. Update the available fields.
6. Select **Save changes**.

The Edit button appears only for reports with an **active** status.

After opening the edit form, you can change report details and replace the photograph. The report type cannot be changed after it is created.

### Remove a report

1. Open **Dashboard**.
2. Open **My Lost Items** or **My Found Items**.
3. Find the active report you want to remove.
4. Select **Remove**.
5. Confirm the removal prompt.

Only active reports can be removed. The report no longer appears in public listings after it is removed.

## 10. Form validation and common error messages

### Required field errors

If category, description, date, or location is blank, the form shows:

- **This field is required.**

The server also reports that these fields are required.

### Item name

If the item name is longer than 100 characters, FindIT shows:

- **Use 100 characters or fewer.**

### Category

If the category is not selected or is not in the supported list, the form shows:

- **Choose a category from the list.**

The server may report:

- **Choose a valid item category.**

### Date

The date must be in YYYY-MM-DD format and cannot be later than today.

Possible messages include:

- **Enter a valid date in YYYY-MM-DD format.**
- **The report date cannot be in the future.**

### Location

The location field is required and accepts up to 200 characters.

### Description

The description is required and accepts up to 2,000 characters.

### Estimated value

An estimated value must be a valid non-negative amount.

Possible messages include:

- **Enter a valid non-negative amount.**
- **Estimated value must be a non-negative number.**

### Private verification details

Private verification details are optional for a found report and accept up to 1,000 characters.

Possible messages include:

- **Use 1000 characters or fewer.**
- **Private verification details must be 1000 characters or fewer.**

### Photograph errors

Possible photograph messages include:

- **Choose a JPG, PNG, WebP, or GIF image under 5 MB.**
- **Upload a JPG, PNG, WebP, or GIF image.**
- **The uploaded file content does not match an allowed image type.**

A selected photograph must meet both the format and file-size requirements. Removing the selected photograph and trying the upload again can help when the file is not valid.

### Report submission errors

If saving the report fails, FindIT may show a general report error or an image cleanup message. Review the message in the form and try again. Do not repeatedly submit until you confirm whether the report was saved.

## 11. Tips for submitting accurate reports

1. Use a clear and specific item name when possible.
2. Select the correct category.
3. Enter the actual lost or found date.
4. Describe the item using visible and identifiable details.
5. Add an accurate campus location.
6. Use the public description for general information.
7. Keep sensitive identifying details out of public descriptions.
8. For a found item, use the private verification-details field only for information that can help establish ownership.
9. Upload a clear, well-lit photograph when available.
10. Review the entire form before selecting **Submit report**.
11. For lost items, add an estimated value only if it is known and reasonable.
12. If the report is edited, confirm that the information is still accurate and that no report type change is needed.
