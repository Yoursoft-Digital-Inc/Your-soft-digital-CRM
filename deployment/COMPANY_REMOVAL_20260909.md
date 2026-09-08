# Confirmed production company removal

Completed September 9, 2026 at 02:28 IST (September 8, 20:58 UTC).

The operator explicitly confirmed permanent removal of these three companies and
their company-owned database records, including the mud house's two projects and
CAD 3,504 wallet balance, while preserving separate user login accounts.

| Company | Exact tenant ID |
| --- | --- |
| the mud house | a3089a1e-195f-4a66-8ee5-d6374a5d87f0 |
| SO | 63411c19-0251-4ab1-84dd-9e13b01099c6 |
| Mithun-Baniya | 6596bf6e-da7f-4ba9-9726-70677bb80c7a |

## Receipt

- Successful production execution: [GitHub run 34277821465](https://github.com/YoursoftDigitalCanada/Your-soft-digital-CRM/actions/runs/34277821465).
- Execution commit: `4a960b89ee8f8f40c323a11f0dce0f41427e1877`.
- Isolated source branch: `codex/delete-three-companies-20260909`.
- Fresh reviewed preview: [run 34277651623](https://github.com/YoursoftDigitalCanada/Your-soft-digital-CRM/actions/runs/34277651623).
- Preview fingerprint: `67218dae4797b7bb91b9b29bce4f516cc06d85c2b03941829fc9a50fa9194f4d`.
- Transaction commit receipt: September 8, `20:58:14.189 UTC`.
- Independent read-only verification receipt: `20:58:15.407 UTC`.

Exactly **1,547 rows** were removed in one transaction:

| Table | Removed |
| --- | ---: |
| Tenant | 3 |
| Employee | 3 |
| Role | 12 |
| RolePermission | 1,434 |
| LeadSource | 24 |
| Tag | 15 |
| Project | 2 |
| ProjectStage | 40 |
| Subscription | 3 |
| TenantSettings | 3 |
| SupportTicket | 1 |
| TicketMessage | 3 |
| Wallet | 1 |
| WalletTransaction | 2 |
| AuditLog | 1 |

## Verification and preserved scope

- A separate connection/read-only transaction checked all **84 ownership tables**:
  zero remaining rows with the target company IDs, including scalar ownership
  fields without Tenant foreign keys.
- The three specified login accounts still exist, with their former `tenantId`
  associations cleared. Global user count remained **35 before and after**.
- Preserved-row content hashes matched before/after, normalizing only the explicitly
  allowed user/company association nullification. Credentials, login tokens,
  password-reset tokens, user preferences, platform admin records and unrelated
  company records were preserved.
- Live admin Accounts changed from **19 to 16** accounts and contains no links to
  the removed IDs. All three exact detail URLs display **“This account could not
  be found.”** The browser was returned to Accounts.
- No application code, schema migration, service restart, hosting release, refund,
  third-party cancellation, uploaded-file deletion, or backup erasure was performed.
  This is removal from the active application database, not erasure of historic
  backups, external systems, or platform audit history. No new customer-data backup
  was created by this maintenance operation.

## Safeguards and reusable checks

The current admin delete action only soft-cancels companies, so it was not used.
The maintenance script inspected the live schema (**118 tables / 229 foreign keys**),
verified exact IDs/names/slugs, included orphaned scalar-tenant records, computed
the deletion closure, checked every inbound FK action and recursive parent
ownership, rejected cross-company effects and unreviewed triggers/rewrite rules,
and enforced the reviewed content fingerprint under brief table write locks.
All deletes and preservation/postcondition checks were in one transaction.

The scripts default to read-only preview, use deployed Prisma/dotenv without
printing credentials, accept no arbitrary tenant IDs, and sanitize failure output.
The production transport used existing deployment credentials and the already
trusted pinned SSH host key. Temporary uploaded scripts were cleaned up.

**The one-time GitHub execution workflow was removed after successful verification**
to prevent later branch pushes from attempting the destructive operation again.
Do not recreate or rerun an apply job for these already-deleted records.

Twenty-one tests passed, including 15 tests against a newly created isolated
PostgreSQL cluster: successful deletion, orphan cleanup, global-user preservation,
cross-company CASCADE/SET NULL/RESTRICT relationships, composite and tenant-less
joins, ownership failures, fingerprint mismatch, unexpected triggers/rewrite rules,
and full transaction rollback after partial deletion or preservation mismatch.
The test database cluster was stopped and removed afterward.

```sh
node --test deployment/test_company_delete_preflight.cjs deployment/test_company_delete_guarded.cjs
```

Integration tests need PostgreSQL CLI tools and a generated Prisma client;
`ZODO_TEST_PRISMA_CLIENT` can identify a local client module. They never load the
production environment or connect to an existing database.
