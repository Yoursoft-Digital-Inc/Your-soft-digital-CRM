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
- Production deployment and post-release browser verification pending.
- No customer record mutations are required for this repair.
