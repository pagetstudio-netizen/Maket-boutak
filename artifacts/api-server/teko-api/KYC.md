# Seller KYC deployment

The seller submission flow accepts a national identity card, passport, or voter card; the required photos depend on the selected document. It collects the seller's legal name, phone number, address, and document number, plus a photo holding the document.

The raw document number is sent over HTTPS to the API only long enough to calculate a keyed HMAC fingerprint for duplicate detection. The raw number is not written to PostgreSQL, application logs, or a public image URL. The seller app submits the legal name and date of birth with the KYC form; the date is stored as a private calendar date on the submission. The seller app uploads each KYC photo as a separate binary stream to private staging, then submits upload IDs with the form. The API moves those references into the KYC submission records. Document photos stay in a dedicated private directory; the database stores private storage keys and file metadata, never a public URL. Never put KYC documents under `httpdocs`, `public_html`, `public`, or `wwwroot`, and never use the public media host for them.

## Required Plesk environment

- `KYC_STORAGE_DIR`: an absolute path, or a path relative to the API application root, to a dedicated directory outside the website's document root. For the current Plesk layout, set `../../../teko-kyc-private`; it resolves to the private folder beside `artifacts`.
- `KYC_DEDUP_SECRET`: a secret of at least 32 characters. Keep it stable and private; changing it prevents comparison with fingerprints created using the previous secret.

Do not put either value in the mobile app, GitHub, or chat. Configure them in the Node.js application's Plesk environment.

## Database migration

Run `npm run migrate` from the API application's root against the intended database before deploying updated API code. The full idempotent schema includes the KYC submission and private-file tables; it does not drop KYC submissions or files. Restart the API after configuring the environment.

## Review and retention

The seller API exposes only the seller's submission status. Administrator-only API routes list submissions, stream private documents with no-store headers, and record approval or rejection with an audit event. There is no administrator review screen yet.

The administrator console lists and reviews submissions through authenticated API routes with role checks. Pending photos remain until an administrator decides. Approved photos are kept and are never automatically deleted. Photos on rejected submissions are deleted five days after the decision; the submission record, contact details, review note, and keyed document-number fingerprint remain for duplicate detection. The raw document number is not retained.

The API process also checks for expired rejected photos and unsubmitted image uploads every 15 minutes. Configure a Plesk scheduled task to run `npm run kyc:cleanup` from the API application root every 15 minutes as a backup when Passenger has stopped the API process. The task deletes rejected-submission photos after five days and marks their file records with `deleted_at`; abandoned product and KYC staging uploads are deleted after 24 hours.

The administrator console reviews submissions and reads photos through the authenticated, no-store API endpoint. Do not accept real identity documents until the private directory, stable HMAC secret, database migration, scheduled cleanup task, and administrator access are all configured.
