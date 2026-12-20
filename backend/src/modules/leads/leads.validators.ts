import { z } from "zod";
import {
  CreateLeadSchema,
  UpdateLeadSchema,
  LeadQuerySchema,
  LeadPipelineQuerySchema,
  LeadIdParamsSchema,
  ConvertLeadSchema,
  BulkAssignLeadsSchema,
  BulkUpdateLeadStatusSchema,
} from "@contracts/lead";

// A new lead's follow-up must be in the future (a few minutes of clock skew
// allowed). Updates are not checked: an edit form re-sends the stored value.
const FOLLOW_UP_GRACE_MS = 5 * 60 * 1000;

export const createLeadSchema = z.object({
  body: CreateLeadSchema.extend({
    skipDuplicateCheck: z.boolean().optional(),
    confirmDuplicate: z.boolean().optional(),
  }).refine(
    (lead) => !lead.followUpDateTime || new Date(lead.followUpDateTime).getTime() >= Date.now() - FOLLOW_UP_GRACE_MS,
    { message: "Follow-up date must be in the future", path: ["followUpDateTime"] },
  ),
});

export const importLeadsSchema = z.object({
  body: z.object({
    leads: z.array(z.record(z.unknown())).min(1, "No leads to import").max(5000, "Import at most 5000 leads at a time"),
  }),
});

export const updateLeadSchema = z.object({
  body: UpdateLeadSchema,
});

export const leadQuerySchema = z.object({
  query: LeadQuerySchema,
});

export const leadIdSchema = z.object({
  params: LeadIdParamsSchema,
});

export const convertLeadSchema = z.object({
  body: ConvertLeadSchema,
});

export const bulkAssignSchema = z.object({
  body: BulkAssignLeadsSchema,
});

export const bulkStatusSchema = z.object({
  body: BulkUpdateLeadStatusSchema,
});

export const pipelineQuerySchema = z.object({
  query: LeadPipelineQuerySchema,
});

export const setEstimationMethodSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    estimationMethod: z.enum(["PHYSICAL_INSPECTION", "AI_ESTIMATION", "BOTH"]),
  }),
});

export const checkDuplicatesSchema = z.object({
  body: z.object({
    phone: z.string().optional().nullable(),
    email: z.string().email().optional().nullable(),
    propertyAddress: z.string().optional().nullable(),
    excludeLeadId: z.string().uuid().optional(),
  }),
});

export const mergeLeadsSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    sourceLeadId: z.string().uuid(),
  }),
});
