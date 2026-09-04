import { z } from 'zod';
import { normalizeSmsPhone } from '../../common/services/sms.service';

export const demoCrmInterests = ['roofing', 'sales', 'recruiter', 'not-sure'] as const;
export const demoRoles = ['owner-founder', 'sales', 'operations', 'office-admin', 'other'] as const;
export const demoTeamSizes = ['1-5', '6-15', '16-50', '51-100', '101+'] as const;
export const demoSources = ['google', 'social', 'referral', 'event', 'partner', 'other', ''] as const;

export const isValidTimeZone = (value: string): boolean => {
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: value }).format(new Date());
    return true;
  } catch {
    return false;
  }
};

const optionalText = (max: number) => z.string().trim().max(max).optional().default('');

export const createDemoRequestSchema = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  email: z.string().trim().email().max(254),
  phone: optionalText(40),
  company: z.string().trim().min(1).max(160),
  role: z.enum(demoRoles),
  teamSize: z.enum(demoTeamSizes),
  interest: z.enum(demoCrmInterests),
  source: z.enum(demoSources).optional().default(''),
  notes: optionalText(1000),
  timezone: z.string().trim().max(100).refine(isValidTimeZone, 'Select a valid timezone'),
  contactConsent: z.literal(true),
  marketingConsent: z.boolean().optional().default(false),
  smsConsent: z.boolean().optional().default(false),
  whatsappConsent: z.boolean().optional().default(false),
  sourcePage: optionalText(500),
  utmSource: optionalText(120),
  utmMedium: optionalText(120),
  utmCampaign: optionalText(160),
  website: z.string().max(0).optional().default(''),
}).superRefine((input, context) => {
  if (input.phone && !normalizeSmsPhone(input.phone)) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['phone'],
      message: 'Enter a complete phone number including country code.',
    });
  }
  if (input.smsConsent && !input.phone) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['phone'],
      message: 'Enter a phone number to receive text reminders.',
    });
  }
  if (input.whatsappConsent && !input.phone) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['phone'],
      message: 'Enter a WhatsApp phone number including country code.',
    });
  }
});

export const scheduleDemoRequestSchema = z.object({
  slotStart: z.string().datetime({ offset: true }),
  timezone: z.string().trim().max(100).refine(isValidTimeZone, 'Select a valid timezone'),
});

export const demoRequestTokenSchema = z.string().uuid();

export type CreateDemoRequestInput = z.infer<typeof createDemoRequestSchema>;
export type ScheduleDemoRequestInput = z.infer<typeof scheduleDemoRequestSchema>;
