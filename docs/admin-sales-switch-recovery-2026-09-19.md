# Admin Sales workspace logout recovery

## Reproduction and cause

- Live admin sign-in opened Roofing successfully.
- Selecting Sales CRM briefly rendered its shell, then redirected to `/login`.
- The live unified admin frontend calls `/api/v1/admin/crm/sales/*` with its
  platform session. The current main backend had lost the gateway and its
  configuration that were previously deployed by the separate unified-admin
  release. The existing live frontend was unchanged.
- Missing admin endpoints fell through to the separate tenant authentication
  router. Its 401 caused the frontend to clear the otherwise valid admin session.

## Scoped repair

- Restore the previously reviewed Sales gateway and its server-only configuration
  from commit `d754cb2`, without changing the deployed admin UI or customer data.
- Register it after platform authentication. It rechecks active super-admin
  access, forwards only allowed admin operations using the existing Sales
  service account, and keeps service credentials/tokens on the backend.
- Return admin 404s inside the admin router, never through tenant authentication.
- Keep Sales authentication failures as 502 upstream errors rather than platform
  401s. Real platform authentication failures still return 401.
- Add mounted-router regressions in addition to the gateway unit tests.
- Make the normal deployment run those regressions and a read-only live check of
  both workspaces, shared auth, and unknown/unauthenticated route handling.
- No new bridge account, credential, authorization grant, or schema change.

## Verification

- Backend Jest: 27 suites, 266 tests passed (16.543 seconds).
- Backend production TypeScript build: passed.
- Deployment smoke script syntax and `git diff --check`: passed.
- Release `2b9667ad6a67112b97c63d2ef03b38141f5a02fe` deployed successfully in
  GitHub Actions run `35448155427` (2 minutes 33 seconds).
- Production deployment reran the two targeted suites: 30 tests passed.
- Production backend and frontend builds passed; API health returned 200.
- Live smoke check returned `ADMIN_WORKSPACES_PASS`: both workspaces' metrics,
  accounts and support lists returned success with the same platform token;
  unauthenticated Sales access returned 401 and unknown admin routes returned 404.
- Browser: logged in while Sales was still selected after the original failure;
  its overview loaded successfully, then survived a full reload.
- Browser: Sales Accounts showed 8 accounts; switching to Roofing showed 18,
  and switching back to Sales again showed 8, with no new login required.
- Browser: Sales support inbox loaded, showing its empty queue and Live updates.
- Existing deployed admin visuals and sidebar selector were not replaced.
- No customer record mutations are required for this repair.
