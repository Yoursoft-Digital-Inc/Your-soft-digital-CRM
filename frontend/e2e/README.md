# Playwright E2E

Production-grade Playwright coverage for the React + TypeScript CRM frontend.

The suite is intentionally sequential for authenticated CRM coverage, reuses a logged-in storage state, captures screenshots and runtime issues, and continues module-by-module so one broken page does not hide the rest of the run.

## Install browser

```bash
npm run test:e2e:install
```

The browser binary is stored in `frontend/.playwright-browsers` so the setup stays local to this project.

## Run tests

```bash
npm run test:e2e
```

For the authenticated CRM sweep, add local credentials first:

```bash
cp .env.e2e.example .env.e2e.local
```

Playwright now auto-loads `.env.e2e.local` and `.env.e2e`, so you do not need to `export` those variables manually if the file exists in `frontend/`.

Required variables:

- `E2E_LOGIN_EMAIL`
- `E2E_LOGIN_PASSWORD`
- `E2E_BASE_URL` (optional, defaults to local Vite preview)
- `E2E_API_BASE_URL` (optional, defaults to `https://api.zodo.ca/api/v1`)

Useful variants:

```bash
npm run test:e2e:modules
npm run test:e2e:headed
npm run test:e2e:modules:headed
npm run test:e2e:ui
npm run test:e2e:report
```

## Structure

- `specs/` contains Playwright specs.
- `page-objects/` contains app page objects.
- `fixtures/` contains authenticated test fixtures and storage-state setup.
- `utils/` contains module runner, screenshot/report helpers, env parsing, error collection, API cleanup, and test data generation.

## Coverage

- Public login/signup smoke checks.
- Authentication setup through the real login form.
- Authenticated module sweep:
  - discovers accessible modules from the live sidebar when possible,
  - merges in the current CRM route catalog as a fallback,
  - expands sidebar sections,
  - skips disabled, coming soon, and inaccessible pages with reasons,
  - captures a screenshot for every visited module,
  - writes `module-results.json`, `discovered-modules.json`, and `runtime-issues.json` attachments.
- CRUD specs for Tasks, Clients, and Quotes / Estimates with timestamped data and cleanup.
- Workflow smoke specs for Leads, Pipeline, Inspections, AI Roof Estimator, Invoices, File Manager, communication pages, settings pages, and team modules.

## Artifacts

- HTML report: `playwright-report/`
- JSON report: `test-results/results.json`
- Screenshots, traces, videos, and structured attachments: `test-results/artifacts/`

## Shared environment safety

- CRUD tests use unique timestamped names.
- Deletes are attempted through the UI where supported.
- API-assisted cleanup is used only as a teardown fallback.
- Permission failures are skipped when detected by page content or redirect behavior.
