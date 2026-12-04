# Reagan’s operational read-only reporting

## Scope
Give Muhindo Reagan a new **Operational Reports** permission for Store purchases, Inventory batches and Quality assessments. He can view, print and save those reports. Do not grant the existing general **Reports** permission or change his Supervisor role and existing Store/Inventory/Quality duties.

## Changes
1. Add a dedicated `/operational-reports` page containing only the existing read-only Store Purchases and Inventory Batches reports plus Quality Assessment reports.
2. Load quality assessments through the existing authenticated Supabase rules; include no record forms, edit/delete controls, approvals, payment actions, finance reports, staff-private records or security/activity data.
3. Add **Operational Reports** to desktop, mobile/tablet and V2 navigation, guarded by the new permission. Keep `/reports` and every existing financial/business-wide report route unchanged and closed to Reagan.
4. Add the permission only to Reagan’s saved employee permissions, preserving all current permissions and avoiding duplicates. Record the permission change in the existing audit log.
5. Verify the saved permission and underlying read policies, run focused permission tests and the build, and check the new page at phone and desktop sizes without changing operational records.

## Technical details
- Reuse `StorePurchasesReport`, `InventoryBatchesReport` and `QualityAssessmentReports`; their printing and verification flows remain intact.
- Existing RLS already reads Store deliveries through Store Management/Quality Control, Quality assessments through Quality Control, and Inventory batches/sources for active staff. No broader table policies or financial-table grants are needed.
- Add a small shared permission constant/helper and tests proving that Operational Reports does not imply general Reports, Finance, staff or security access.
- Apply Reagan’s one-person permission update with the database migration tool; no new role or table is required.

## Verification limit
A real signed-in session as Reagan is unavailable in the sandbox, so final signed-in viewing and PDF issuance must be confirmed by an authorized user after publishing.
