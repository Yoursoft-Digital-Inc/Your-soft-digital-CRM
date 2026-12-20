# Foreign-key audit (Final-A #135)

Many `*Id` columns in `schema.prisma` are plain strings with no Prisma
`@relation`, so Postgres does not stop them pointing at rows that were
deleted, or that belong to another company. This file lists them, gives an
orphan check for each, and suggests an order for adding constraints.

**No constraint in this list has been applied to production.** Only the three
in "Done in this pass" were added, by migration
`20261220220000_fk_task_lead_client_salesrep`.

## How to use

1. Run the orphan check for a column against the target database. Expect `0`.
2. If it is not `0`, decide per row: set the column to `NULL`, or repair the
   link. `ADD CONSTRAINT` fails on any orphan, so this step is required.
3. Add the relation in `schema.prisma` (`onDelete: SetNull` for optional
   links, `Cascade` for `tenantId`), create the migration with
   `prisma migrate diff`, review it, and test it on a copy first.
4. Add the index Prisma suggests for the new foreign key if one is missing.

The checks also require the target row to be in the same company when both
tables have `tenantId`, so they find cross-tenant links as well as deleted ones.

## Done in this pass

Orphan checks on the local `zodo_e2e` copy (read-only, 2026-12-20) returned 0
for all three, so the relations and constraints were added:

| Column | Target | Rows with a value | Orphans |
| --- | --- | --- | --- |
| `Task.leadId` | `Lead` (SET NULL) | 48 | 0 |
| `Lead.convertedToClientId` | `Client` (SET NULL) | 21 | 0 |
| `Project.salesRepId` | `Employee` (SET NULL) | 33 | 0 |

Before running that migration on staging or production, run these there:

```sql
SELECT count(*) FROM "Task" t WHERE t."leadId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Lead" l WHERE l."id" = t."leadId" AND l."tenantId" = t."tenantId");
SELECT count(*) FROM "Lead" l WHERE l."convertedToClientId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Client" c WHERE c."id" = l."convertedToClientId" AND c."tenantId" = l."tenantId");
SELECT count(*) FROM "Project" p WHERE p."salesRepId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Employee" e WHERE e."id" = p."salesRepId" AND e."tenantId" = p."tenantId");
```

The FK itself checks only that the row exists; the tenant match stays an
application rule (and is what the checks above also verify).

## Findings on the local zodo_e2e copy

All checks below return 0 on `zodo_e2e` except these. They point to mixed
data, not just deleted rows, so they need a data decision before any FK:

| Column | Result | Meaning |
| --- | --- | --- |
| `Project.createdById` | 31 not an Employee of the tenant; every value is a User or an Employee id | Code has written both User ids and Employee ids. Pick one (Employee matches the other `createdById` columns) and convert the rest. |
| `ProjectTask.createdById` | 174, same pattern | Same as above. |
| `ProjectNote.createdById` | 8, same pattern | Same as above. |
| `ProjectStageHistory.changedById` | 30, same pattern | Same as above. |

`Project.completedById` matches `User` (0 orphans) and `ChatMessage.senderId`
matches `Employee` (0 orphans); the tables below use those targets.

## Recommended order

1. **Phase 1: `tenantId` columns.** Cheapest and most valuable (tenant
   deletion cascades, no cross-tenant rows). ON DELETE CASCADE.
2. **Phase 2: creator / owner columns.** ON DELETE SET NULL, after fixing the
   mixed User/Employee columns above.
3. **Phase 3: business links with a clear target.**
4. **Phase 4: targets inferred from the column name.** Confirm in code what id
   is written before adding anything.
5. Never: polymorphic ids and external provider ids (listed at the end).

## Columns

Counts: 109 String `*Id` columns without a Prisma relation: 77 internal references, 4 with no matching table, 5 polymorphic, 23 external provider ids.


### Phase 1: tenantId columns (ON DELETE CASCADE, like every other tenant link)

| # | Column | Target | Orphan check (expect 0) |
| --- | --- | --- | --- |
| 1 | `ProjectStage.tenantId` | `Tenant` | `SELECT count(*) FROM "ProjectStage" c WHERE c."tenantId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Tenant" p WHERE p."id" = c."tenantId");` |
| 2 | `ProjectStageHistory.tenantId` | `Tenant` | `SELECT count(*) FROM "ProjectStageHistory" c WHERE c."tenantId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Tenant" p WHERE p."id" = c."tenantId");` |
| 3 | `ProjectTask.tenantId` | `Tenant` | `SELECT count(*) FROM "ProjectTask" c WHERE c."tenantId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Tenant" p WHERE p."id" = c."tenantId");` |
| 4 | `ProjectMaterial.tenantId` | `Tenant` | `SELECT count(*) FROM "ProjectMaterial" c WHERE c."tenantId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Tenant" p WHERE p."id" = c."tenantId");` |
| 5 | `ProjectCrewAssignment.tenantId` | `Tenant` | `SELECT count(*) FROM "ProjectCrewAssignment" c WHERE c."tenantId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Tenant" p WHERE p."id" = c."tenantId");` |
| 6 | `ProjectLabor.tenantId` | `Tenant` | `SELECT count(*) FROM "ProjectLabor" c WHERE c."tenantId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Tenant" p WHERE p."id" = c."tenantId");` |
| 7 | `ProjectExpense.tenantId` | `Tenant` | `SELECT count(*) FROM "ProjectExpense" c WHERE c."tenantId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Tenant" p WHERE p."id" = c."tenantId");` |
| 8 | `ProjectDocument.tenantId` | `Tenant` | `SELECT count(*) FROM "ProjectDocument" c WHERE c."tenantId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Tenant" p WHERE p."id" = c."tenantId");` |
| 9 | `ProjectPhoto.tenantId` | `Tenant` | `SELECT count(*) FROM "ProjectPhoto" c WHERE c."tenantId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Tenant" p WHERE p."id" = c."tenantId");` |
| 10 | `ProjectNote.tenantId` | `Tenant` | `SELECT count(*) FROM "ProjectNote" c WHERE c."tenantId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Tenant" p WHERE p."id" = c."tenantId");` |
| 11 | `ProjectCommunication.tenantId` | `Tenant` | `SELECT count(*) FROM "ProjectCommunication" c WHERE c."tenantId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Tenant" p WHERE p."id" = c."tenantId");` |
| 12 | `ProjectInspection.tenantId` | `Tenant` | `SELECT count(*) FROM "ProjectInspection" c WHERE c."tenantId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Tenant" p WHERE p."id" = c."tenantId");` |
| 13 | `ChangeOrder.tenantId` | `Tenant` | `SELECT count(*) FROM "ChangeOrder" c WHERE c."tenantId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Tenant" p WHERE p."id" = c."tenantId");` |
| 14 | `WeatherDelay.tenantId` | `Tenant` | `SELECT count(*) FROM "WeatherDelay" c WHERE c."tenantId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Tenant" p WHERE p."id" = c."tenantId");` |
| 15 | `Crew.tenantId` | `Tenant` | `SELECT count(*) FROM "Crew" c WHERE c."tenantId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Tenant" p WHERE p."id" = c."tenantId");` |
| 16 | `Supplier.tenantId` | `Tenant` | `SELECT count(*) FROM "Supplier" c WHERE c."tenantId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Tenant" p WHERE p."id" = c."tenantId");` |
| 17 | `PurchaseOrder.tenantId` | `Tenant` | `SELECT count(*) FROM "PurchaseOrder" c WHERE c."tenantId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Tenant" p WHERE p."id" = c."tenantId");` |
| 18 | `TwoStepChallenge.tenantId` | `Tenant` | `SELECT count(*) FROM "TwoStepChallenge" c WHERE c."tenantId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Tenant" p WHERE p."id" = c."tenantId");` |
| 19 | `ScheduledJob.tenantId` | `Tenant` | `SELECT count(*) FROM "ScheduledJob" c WHERE c."tenantId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Tenant" p WHERE p."id" = c."tenantId");` |

### Phase 2: creator / owner columns (ON DELETE SET NULL)

| # | Column | Target | Orphan check (expect 0) |
| --- | --- | --- | --- |
| 1 | `LeadSource.createdById` | `Employee` | `SELECT count(*) FROM "LeadSource" c WHERE c."createdById" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Employee" p WHERE p."id" = c."createdById" AND p."tenantId" = c."tenantId");` |
| 2 | `LeadInspection.createdById` | `Employee` | `SELECT count(*) FROM "LeadInspection" c WHERE c."createdById" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Employee" p WHERE p."id" = c."createdById" AND p."tenantId" = c."tenantId");` |
| 3 | `LeadInsuranceClaim.createdById` | `Employee` | `SELECT count(*) FROM "LeadInsuranceClaim" c WHERE c."createdById" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Employee" p WHERE p."id" = c."createdById" AND p."tenantId" = c."tenantId");` |
| 4 | `Project.createdById` | `Employee` | `SELECT count(*) FROM "Project" c WHERE c."createdById" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Employee" p WHERE p."id" = c."createdById" AND p."tenantId" = c."tenantId");` |
| 5 | `ProjectTask.assignedToId` | `Employee` | `SELECT count(*) FROM "ProjectTask" c WHERE c."assignedToId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Employee" p WHERE p."id" = c."assignedToId" AND p."tenantId" = c."tenantId");` |
| 6 | `ProjectTask.createdById` | `Employee` | `SELECT count(*) FROM "ProjectTask" c WHERE c."createdById" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Employee" p WHERE p."id" = c."createdById" AND p."tenantId" = c."tenantId");` |
| 7 | `ProjectLabor.userId` | `User` | `SELECT count(*) FROM "ProjectLabor" c WHERE c."userId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "User" p WHERE p."id" = c."userId" AND p."tenantId" = c."tenantId");` |
| 8 | `ProjectLabor.createdById` | `Employee` | `SELECT count(*) FROM "ProjectLabor" c WHERE c."createdById" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Employee" p WHERE p."id" = c."createdById" AND p."tenantId" = c."tenantId");` |
| 9 | `ProjectExpense.createdById` | `Employee` | `SELECT count(*) FROM "ProjectExpense" c WHERE c."createdById" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Employee" p WHERE p."id" = c."createdById" AND p."tenantId" = c."tenantId");` |
| 10 | `ProjectPhoto.uploadedById` | `Employee` | `SELECT count(*) FROM "ProjectPhoto" c WHERE c."uploadedById" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Employee" p WHERE p."id" = c."uploadedById" AND p."tenantId" = c."tenantId");` |
| 11 | `ProjectNote.createdById` | `Employee` | `SELECT count(*) FROM "ProjectNote" c WHERE c."createdById" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Employee" p WHERE p."id" = c."createdById" AND p."tenantId" = c."tenantId");` |
| 12 | `ProjectCommunication.createdById` | `Employee` | `SELECT count(*) FROM "ProjectCommunication" c WHERE c."createdById" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Employee" p WHERE p."id" = c."createdById" AND p."tenantId" = c."tenantId");` |
| 13 | `ProjectInspection.createdById` | `Employee` | `SELECT count(*) FROM "ProjectInspection" c WHERE c."createdById" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Employee" p WHERE p."id" = c."createdById" AND p."tenantId" = c."tenantId");` |
| 14 | `ChangeOrder.createdById` | `Employee` | `SELECT count(*) FROM "ChangeOrder" c WHERE c."createdById" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Employee" p WHERE p."id" = c."createdById" AND p."tenantId" = c."tenantId");` |
| 15 | `WeatherDelay.createdById` | `Employee` | `SELECT count(*) FROM "WeatherDelay" c WHERE c."createdById" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Employee" p WHERE p."id" = c."createdById" AND p."tenantId" = c."tenantId");` |
| 16 | `PurchaseOrder.createdById` | `Employee` | `SELECT count(*) FROM "PurchaseOrder" c WHERE c."createdById" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Employee" p WHERE p."id" = c."createdById" AND p."tenantId" = c."tenantId");` |
| 17 | `TwoStepChallenge.userId` | `User` | `SELECT count(*) FROM "TwoStepChallenge" c WHERE c."userId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "User" p WHERE p."id" = c."userId" AND p."tenantId" = c."tenantId");` |
| 18 | `StripeConnection.createdByUserId` | `User` | `SELECT count(*) FROM "StripeConnection" c WHERE c."createdByUserId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "User" p WHERE p."id" = c."createdByUserId" AND p."tenantId" = c."tenantId");` |
| 19 | `StripeOAuthState.userId` | `User` | `SELECT count(*) FROM "StripeOAuthState" c WHERE c."userId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "User" p WHERE p."id" = c."userId" AND p."tenantId" = c."tenantId");` |
| 20 | `StripeCheckout.createdByUserId` | `User` | `SELECT count(*) FROM "StripeCheckout" c WHERE c."createdByUserId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "User" p WHERE p."id" = c."createdByUserId" AND p."tenantId" = c."tenantId");` |

### Phase 3: business links with a confirmed target

| # | Column | Target | Orphan check (expect 0) |
| --- | --- | --- | --- |
| 1 | `LeadSource.assignedUserId` | `User` (confirm) | `SELECT count(*) FROM "LeadSource" c WHERE c."assignedUserId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "User" p WHERE p."id" = c."assignedUserId" AND p."tenantId" = c."tenantId");` |
| 2 | `LeadSourceLog.leadId` | `Lead` | `SELECT count(*) FROM "LeadSourceLog" c WHERE c."leadId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Lead" p WHERE p."id" = c."leadId");` |
| 3 | `Lead.duplicateOfLeadId` | `Lead` | `SELECT count(*) FROM "Lead" c WHERE c."duplicateOfLeadId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Lead" p WHERE p."id" = c."duplicateOfLeadId" AND p."tenantId" = c."tenantId");` |
| 4 | `Project.completedById` | `User` (confirm) | `SELECT count(*) FROM "Project" c WHERE c."completedById" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "User" p WHERE p."id" = c."completedById" AND p."tenantId" = c."tenantId");` |
| 5 | `Project.adjusterId` | `Contact` (confirm) | `SELECT count(*) FROM "Project" c WHERE c."adjusterId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Contact" p WHERE p."id" = c."adjusterId" AND p."tenantId" = c."tenantId");` |
| 6 | `Project.projectManagerId` | `Employee` | `SELECT count(*) FROM "Project" c WHERE c."projectManagerId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Employee" p WHERE p."id" = c."projectManagerId" AND p."tenantId" = c."tenantId");` |
| 7 | `ProjectStageHistory.changedById` | `Employee` (confirm) | `SELECT count(*) FROM "ProjectStageHistory" c WHERE c."changedById" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Employee" p WHERE p."id" = c."changedById" AND p."tenantId" = c."tenantId");` |
| 8 | `ProjectTask.completedById` | `Employee` (confirm) | `SELECT count(*) FROM "ProjectTask" c WHERE c."completedById" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Employee" p WHERE p."id" = c."completedById" AND p."tenantId" = c."tenantId");` |
| 9 | `ProjectMaterial.orderedById` | `Employee` (confirm) | `SELECT count(*) FROM "ProjectMaterial" c WHERE c."orderedById" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Employee" p WHERE p."id" = c."orderedById" AND p."tenantId" = c."tenantId");` |
| 10 | `ProjectCrewAssignment.crewLeadId` | `Employee` (confirm) | `SELECT count(*) FROM "ProjectCrewAssignment" c WHERE c."crewLeadId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Employee" p WHERE p."id" = c."crewLeadId" AND p."tenantId" = c."tenantId");` |
| 11 | `ProjectLabor.verifiedById` | `Employee` (confirm) | `SELECT count(*) FROM "ProjectLabor" c WHERE c."verifiedById" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Employee" p WHERE p."id" = c."verifiedById" AND p."tenantId" = c."tenantId");` |
| 12 | `ProjectExpense.receiptDocumentId` | `File` (confirm) | `SELECT count(*) FROM "ProjectExpense" c WHERE c."receiptDocumentId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "File" p WHERE p."id" = c."receiptDocumentId" AND p."tenantId" = c."tenantId");` |
| 13 | `ProjectExpense.reimbursedToId` | `Employee` (confirm) | `SELECT count(*) FROM "ProjectExpense" c WHERE c."reimbursedToId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Employee" p WHERE p."id" = c."reimbursedToId" AND p."tenantId" = c."tenantId");` |
| 14 | `ProjectDocument.documentId` | `File` (confirm) | `SELECT count(*) FROM "ProjectDocument" c WHERE c."documentId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "File" p WHERE p."id" = c."documentId" AND p."tenantId" = c."tenantId");` |
| 15 | `ProjectDocument.signedById` | `User` (confirm) | `SELECT count(*) FROM "ProjectDocument" c WHERE c."signedById" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "User" p WHERE p."id" = c."signedById" AND p."tenantId" = c."tenantId");` |
| 16 | `ProjectDocument.signatureDocumentId` | `File` (confirm) | `SELECT count(*) FROM "ProjectDocument" c WHERE c."signatureDocumentId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "File" p WHERE p."id" = c."signatureDocumentId" AND p."tenantId" = c."tenantId");` |
| 17 | `ProjectDocument.addedById` | `Employee` (confirm) | `SELECT count(*) FROM "ProjectDocument" c WHERE c."addedById" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Employee" p WHERE p."id" = c."addedById" AND p."tenantId" = c."tenantId");` |
| 18 | `ProjectPhoto.takenById` | `Employee` (confirm) | `SELECT count(*) FROM "ProjectPhoto" c WHERE c."takenById" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Employee" p WHERE p."id" = c."takenById" AND p."tenantId" = c."tenantId");` |
| 19 | `ProjectCommunication.fromUserId` | `User` (confirm) | `SELECT count(*) FROM "ProjectCommunication" c WHERE c."fromUserId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "User" p WHERE p."id" = c."fromUserId" AND p."tenantId" = c."tenantId");` |
| 20 | `ProjectCommunication.toClientId` | `Client` | `SELECT count(*) FROM "ProjectCommunication" c WHERE c."toClientId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Client" p WHERE p."id" = c."toClientId" AND p."tenantId" = c."tenantId");` |
| 21 | `ProjectInspection.reportDocumentId` | `File` (confirm) | `SELECT count(*) FROM "ProjectInspection" c WHERE c."reportDocumentId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "File" p WHERE p."id" = c."reportDocumentId" AND p."tenantId" = c."tenantId");` |
| 22 | `ChangeOrder.clientSignatureId` | `File` (confirm) | `SELECT count(*) FROM "ChangeOrder" c WHERE c."clientSignatureId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "File" p WHERE p."id" = c."clientSignatureId" AND p."tenantId" = c."tenantId");` |
| 23 | `ChangeOrder.documentId` | `File` (confirm) | `SELECT count(*) FROM "ChangeOrder" c WHERE c."documentId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "File" p WHERE p."id" = c."documentId" AND p."tenantId" = c."tenantId");` |
| 24 | `Crew.crewLeadId` | `Employee` (confirm) | `SELECT count(*) FROM "Crew" c WHERE c."crewLeadId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Employee" p WHERE p."id" = c."crewLeadId" AND p."tenantId" = c."tenantId");` |
| 25 | `ChatMessage.senderId` | `Employee` (confirm) | `SELECT count(*) FROM "ChatMessage" c WHERE c."senderId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Employee" p WHERE p."id" = c."senderId");` |
| 26 | `TwoStepChallenge.sessionId` | `RefreshToken` (confirm) | `SELECT count(*) FROM "TwoStepChallenge" c WHERE c."sessionId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "RefreshToken" p WHERE p."id" = c."sessionId");` |
| 27 | `TenantSettings.mfaActivationId` | `TwoStepChallenge` (confirm) | `SELECT count(*) FROM "TenantSettings" c WHERE c."mfaActivationId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "TwoStepChallenge" p WHERE p."id" = c."mfaActivationId" AND p."tenantId" = c."tenantId");` |
| 28 | `Quote.signedPdfFileId` | `File` (confirm) | `SELECT count(*) FROM "Quote" c WHERE c."signedPdfFileId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "File" p WHERE p."id" = c."signedPdfFileId" AND p."tenantId" = c."tenantId");` |
| 29 | `SignedContract.proposalId` | `Proposal` | `SELECT count(*) FROM "SignedContract" c WHERE c."proposalId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Proposal" p WHERE p."id" = c."proposalId" AND p."tenantId" = c."tenantId");` |
| 30 | `SignedContract.leadId` | `Lead` | `SELECT count(*) FROM "SignedContract" c WHERE c."leadId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Lead" p WHERE p."id" = c."leadId" AND p."tenantId" = c."tenantId");` |
| 31 | `SignedContract.clientId` | `Client` | `SELECT count(*) FROM "SignedContract" c WHERE c."clientId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Client" p WHERE p."id" = c."clientId" AND p."tenantId" = c."tenantId");` |
| 32 | `StripeCheckout.invoiceId` | `Invoice` | `SELECT count(*) FROM "StripeCheckout" c WHERE c."invoiceId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Invoice" p WHERE p."id" = c."invoiceId" AND p."tenantId" = c."tenantId");` |
| 33 | `StripeCheckout.subscriptionId` | `Subscription` | `SELECT count(*) FROM "StripeCheckout" c WHERE c."subscriptionId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Subscription" p WHERE p."id" = c."subscriptionId" AND p."tenantId" = c."tenantId");` |
| 34 | `StripeSubscription.checkoutId` | `StripeCheckout` | `SELECT count(*) FROM "StripeSubscription" c WHERE c."checkoutId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "StripeCheckout" p WHERE p."id" = c."checkoutId" AND p."tenantId" = c."tenantId");` |
| 35 | `AdminAuditLog.adminId` | `SuperAdmin` | `SELECT count(*) FROM "AdminAuditLog" c WHERE c."adminId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "SuperAdmin" p WHERE p."id" = c."adminId");` |
| 36 | `ConstructionEstimate.clientId` | `Client` | `SELECT count(*) FROM "ConstructionEstimate" c WHERE c."clientId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Client" p WHERE p."id" = c."clientId" AND p."tenantId" = c."tenantId");` |
| 37 | `ConstructionEstimate.leadId` | `Lead` | `SELECT count(*) FROM "ConstructionEstimate" c WHERE c."leadId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Lead" p WHERE p."id" = c."leadId" AND p."tenantId" = c."tenantId");` |
| 38 | `SupportTicket.requesterUserId` | `User` | `SELECT count(*) FROM "SupportTicket" c WHERE c."requesterUserId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "User" p WHERE p."id" = c."requesterUserId" AND p."tenantId" = c."tenantId");` |

### Columns with no table to point at (decide: create the table, or drop the column)

| Column | Note |
| --- | --- |
| `LeadSource.assignedTeamId` | No `assignedTeam` model in the schema. |
| `LeadSource.welcomeEmailTemplateId` | No `welcomeEmailTemplate` model in the schema. |
| `LeadSource.welcomeSmsTemplateId` | No `welcomeSmsTemplate` model in the schema. |
| `ProjectMaterial.inventoryItemId` | No `inventoryItem` model in the schema. |

### Polymorphic ids (never a single FK)

| Column | Note |
| --- | --- |
| `AuditLog.entityId` | Points at different tables depending on another column, or across tenants. Keep as a soft link. |
| `WalletTransaction.referenceId` | Points at different tables depending on another column, or across tenants. Keep as a soft link. |
| `AdminAuditLog.targetId` | Points at different tables depending on another column, or across tenants. Keep as a soft link. |
| `DemoRequest.crmLeadId` | Points at different tables depending on another column, or across tenants. Keep as a soft link. |
| `DemoRequest.crmLeadTenantId` | Points at different tables depending on another column, or across tenants. Keep as a soft link. |

### External provider ids (never an FK)

`LeadSource.externalAccountId`, `LeadSourceWebhook.externalWebhookId`, `ProjectCommunication.emailMessageId`, `ProjectCommunication.emailThreadId`, `Email.messageId`, `Email.threadId`, `RoofEstimate.placeId`, `RoofEstimate.attomPropertyId`, `Quote.sourceEventId`, `StripeCustomer.customerId`, `StripeConnection.accountId`, `StripeCheckout.connectedAccountId`, `StripeCheckout.customerId`, `StripeCheckout.sessionId`, `StripeCheckout.paymentIntentId`, `StripeWebhookEvent.objectId`, `StripeSubscription.customerId`, `StripeSubscription.providerSubscriptionId`, `StripeInvoiceSettlement.providerSubscriptionId`, `ConstructionEstimate.placeId`, `EstimateMeasurement.eagleViewOrderId`, `EstimateMeasurement.eagleViewReportId`, `WebsiteChatMessage.clientMessageId`.


## Regenerating this list

Columns were found by scanning `schema.prisma` for `String` fields ending in
`Id` that are not in any `@relation(fields: [...])` of their model. Re-run the
scan after schema changes; the count drops as relations are added.
