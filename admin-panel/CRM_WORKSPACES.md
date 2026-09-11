# CRM Workspaces: One Platform Login

Sign in once to Zodo Admin. The Roofing CRM / Sales CRM selector appears only
in the sidebar workspace box below the logo, not in the top navigation bar or
login page. It is also available in the mobile drawer and collapsed sidebar.
Both workspaces use the same platform identity
and session; a Sales outage does not trigger a second sign-in or display Roofing
records as Sales data.

Roofing requests use the existing admin API. Sales requests use its protected
`/crm/sales/*` gateway. The browser never receives Sales admin credentials or a
Sales token and never sends its platform token to the Sales API. Each document
has one immutable source; switching reloads the current module without old
record IDs, filters, dialogs or streams. The selection is per-tab, and logout
clears the unified session and any legacy Sales session keys.

## Server Setup Required

Configure these **backend-only** environment variables before deploying:

- `SALES_ADMIN_API_URL`: `https://salesapi.zodo.ca/api/v1/admin`
- `SALES_ADMIN_EMAIL`: a dedicated Sales SUPER_ADMIN service account email
- `SALES_ADMIN_PASSWORD`: that service account's password, from the server secret store

The account must already be authorized in Sales. Do not use a Sales tenant or
employee login. Do not reuse the user-entered platform password or expose service
credentials via VITE variables. Restart the backend after setting/rotating them.

Only an active platform SUPER_ADMIN can use the gateway; its current database
permissions are checked on every request. Managers retain existing Roofing
access and cannot inherit the service account's Sales privileges. The gateway
allows only known admin endpoint/method pairs, disables redirects, caches the
service login in server memory, and audits mutations with the real platform
admin ID. Upstream login failures have a 15-minute cooldown to prevent lockouts.
It does not change either backend's tenant authentication or permissions.

Without this server configuration, Sales returns an explicit 503. It never falls
back to Roofing data. The production backend and admin frontend must both be
deployed for the gateway route to be available.

## Verification

- `cd backend && npm test -- --runInBand tests/unit/admin-sales-gateway.spec.ts`
- Start `node admin-panel/scripts/ui-fixture-server.mjs`.
- Start the panel at `http://127.0.0.1:4184` with its default API base URL.
- Run `node admin-panel/scripts/crm-switch-test.mjs`.

Browser tests intercept the platform API and use the local synthetic fixture.
No test credential or mutation is sent to production. Backend tests mock the
upstream and verify authentication, route restrictions, credentials, failure
handling, audit attribution, and stream disconnection independently.
