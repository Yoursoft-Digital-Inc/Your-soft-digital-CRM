import crypto from 'crypto';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  // Application
  // Fail safe: an unset NODE_ENV runs hardened (no stack traces, Swagger or SQL logs). `npm run dev` sets development.
  NODE_ENV: z.enum(['development', 'staging', 'production']).default('production'),
  PORT: z.string().transform(Number).default('3000'),
  API_VERSION: z.string().default('v1'),
  APP_NAME: z.string().default('SaaS CRM'),
  SALES_ADMIN_API_URL: z.string().url().default('https://salesapi.zodo.ca/api/v1/admin'),
  SALES_ADMIN_EMAIL: z.string().email().optional(),
  SALES_ADMIN_PASSWORD: z.string().min(1).optional(),

  // Database
  DATABASE_URL: z.string(),
  DB_CONNECT_RETRIES: z.string().transform(Number).default('10'),
  DB_CONNECT_RETRY_DELAY_MS: z.string().transform(Number).default('2000'),

  // Redis
  REDIS_URL: z.string().optional(),

  // JWT
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  // Short-lived; the CRM and crew portal renew it with the 7-day refresh token.
  JWT_ACCESS_EXPIRY: z.string().default('1h'),
  JWT_REFRESH_EXPIRY: z.string().default('7d'),

  // Bcrypt
  BCRYPT_ROUNDS: z.string().transform(Number).default('12'),

  // Rate Limiting
  RATE_LIMIT_WINDOW_MS: z.string().transform(Number).default('60000'),
  RATE_LIMIT_MAX_REQUESTS: z.string().transform(Number).default('1000'),

  // File Upload
  MAX_FILE_SIZE: z.string().transform(Number).default('10485760'),
  UPLOAD_PATH: z.string().default('./uploads'),
  ALLOWED_FILE_TYPES: z.string().default('jpg,jpeg,png,gif,pdf,doc,docx,xls,xlsx,csv'),

  // Email
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.string().transform(Number).optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().optional(),
  DEMO_SALES_EMAIL: z.string().email().default('support@zodo.ca'),
  DEMO_FROM_NAME: z.string().trim().min(1).default('ZODO'),
  DEMO_SCHEDULING_TIMEZONE: z.string().trim().min(1).default('America/Toronto'),
  DEMO_MEETING_DURATION_MINUTES: z.coerce.number().int().min(15).max(120).default(30),
  DEMO_MEETING_LOCATION: z.string().trim().min(1).default('Online video call - meeting link follows by email'),
  CORPORATE_SITE_URL: z.string().url().default('https://www.zodo.ca'),
  PUBLIC_API_URL: z.string().url().default('https://api.zodo.ca'),
  DEMO_CRM_SYNC_ENABLED: z.string().transform((value) => value === 'true').default('false'),
  DEMO_CRM_API_URL: z.string().url().optional(),
  DEMO_CRM_SIGNING_PRIVATE_KEY_BASE64: z.string().min(32).optional(),
  SETTINGS_ENCRYPTION_KEY: z.string().min(16).optional(),

  // Twilio Verify
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_PHONE_NUMBER: z.string().optional(),
  TWILIO_MESSAGING_SERVICE_SID: z.string().regex(/^MG[0-9a-fA-F]{32}$/).optional(),
  TWILIO_STATUS_CALLBACK_URL: z.string().url().optional(),
  TWILIO_VERIFY_SERVICE_SID: z.string().optional(),
  TWILIO_VERIFY_CHANNEL: z.enum(['sms', 'call', 'whatsapp']).default('sms'),
  TWILIO_VERIFY_WHATSAPP_ENABLED: z.string().transform((value) => value === 'true').default('false'),
  TWILIO_WHATSAPP_MESSAGING_SERVICE_SID: z.string().regex(/^MG[0-9a-fA-F]{32}$/).optional(),
  TWILIO_WHATSAPP_STATUS_CALLBACK_URL: z.string().url().optional(),
  TWILIO_WHATSAPP_DEMO_CONFIRMATION_CONTENT_SID: z.string().regex(/^HX[0-9a-fA-F]{32}$/).optional(),
  TWILIO_WHATSAPP_DEMO_REMINDER_24H_CONTENT_SID: z.string().regex(/^HX[0-9a-fA-F]{32}$/).optional(),
  TWILIO_WHATSAPP_DEMO_REMINDER_1H_CONTENT_SID: z.string().regex(/^HX[0-9a-fA-F]{32}$/).optional(),
  DEMO_SMS_ENABLED: z.string().transform((value) => value === 'true').default('false'),
  DEMO_SMS_REMINDERS_ENABLED: z.string().transform((value) => value === 'true').default('true'),
  DEMO_WHATSAPP_ENABLED: z.string().transform((value) => value === 'true').default('false'),
  DEMO_WHATSAPP_REMINDERS_ENABLED: z.string().transform((value) => value === 'true').default('true'),

  // Frontend
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  OAUTH_REDIRECT_BASE_URL: z.string().url().optional(),
  GOOGLE_OAUTH_CLIENT_ID: z.string().optional(),
  GOOGLE_OAUTH_CLIENT_SECRET: z.string().optional(),
  MICROSOFT_OAUTH_CLIENT_ID: z.string().optional(),
  MICROSOFT_OAUTH_CLIENT_SECRET: z.string().optional(),
  APPLE_OAUTH_CLIENT_ID: z.string().optional(),
  APPLE_OAUTH_CLIENT_SECRET: z.string().optional(),

  // Logging
  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'debug']).default('info'),
  LOG_FILE_PATH: z.string().default('./logs'),

  // Storage Quotas
  DEFAULT_FILE_STORAGE_QUOTA: z.string().transform(Number).default('5368709120'),
  DEFAULT_EMAIL_STORAGE_QUOTA: z.string().transform(Number).default('1073741824'),

  // AI / LLM (optional — copilot falls back to deterministic mode if missing)
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().default('gpt-4o-mini'),
  COPILOT_PAID_USAGE_ENABLED: z.string().transform((value) => value === 'true').default('false'),

  // Roof estimator integrations (optional, required only for roof endpoints)
  ROOF_ESTIMATOR_PAID_USAGE_ENABLED: z.string().transform((value) => value === 'true').default('false'),
  GOOGLE_GEOCODING_API_KEY: z.string().optional(),
  GOOGLE_STATIC_MAPS_API_KEY: z.string().optional(),
  GOOGLE_PLACES_API_KEY: z.string().optional(),
  GOOGLE_MAPS_JS_API_KEY: z.string().optional(),
  GOOGLE_SOLAR_API_KEY: z.string().optional(),
  AI_SERVICE_URL: z.string().default('http://127.0.0.1:8001'),
  HEAT_SERVICE_URL: z.string().default('http://127.0.0.1:5001'),
  SAM_SERVICE_URL: z.string().default('http://127.0.0.1:5002'),
  NEARMAP_API_KEY: z.string().optional(),
  ATTOM_API_KEY: z.string().optional(),

  // EagleView integration
  EAGLEVIEW_ENV: z.enum(['sandbox', 'production']).default('sandbox'),
  EAGLEVIEW_API_KEY: z.string().optional(),
  EAGLEVIEW_CLIENT_ID: z.string().optional(),
  EAGLEVIEW_CLIENT_SECRET: z.string().optional(),
  EAGLEVIEW_BASE_URL: z.string().default('https://sandbox.apis.eagleview.com'),
  EAGLEVIEW_TOKEN_URL: z.string().default('https://apicenter.eagleview.com/oauth2/v1/token'),
  EAGLEVIEW_WEBHOOK_SECRET: z.string().optional(),

  // Super Admin
  ADMIN_JWT_SECRET: z.string().min(32).optional(),
  ADMIN_JWT_EXPIRY: z.string().default('4h'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const config = {
  app: {
    env: parsed.data.NODE_ENV,
    port: parsed.data.PORT,
    apiVersion: parsed.data.API_VERSION,
    name: parsed.data.APP_NAME,
    isProduction: parsed.data.NODE_ENV === 'production',
    isDevelopment: parsed.data.NODE_ENV === 'development',
  },
  database: {
    url: parsed.data.DATABASE_URL,
    connectRetries: parsed.data.DB_CONNECT_RETRIES,
    connectRetryDelayMs: parsed.data.DB_CONNECT_RETRY_DELAY_MS,
  },
  redis: {
    url: parsed.data.REDIS_URL,
  },
  jwt: {
    accessSecret: parsed.data.JWT_ACCESS_SECRET,
    refreshSecret: parsed.data.JWT_REFRESH_SECRET,
    accessExpiry: parsed.data.JWT_ACCESS_EXPIRY,
    refreshExpiry: parsed.data.JWT_REFRESH_EXPIRY,
  },
  bcrypt: {
    rounds: parsed.data.BCRYPT_ROUNDS,
  },
  rateLimit: {
    windowMs: parsed.data.RATE_LIMIT_WINDOW_MS,
    maxRequests: parsed.data.RATE_LIMIT_MAX_REQUESTS,
  },
  upload: {
    maxFileSize: parsed.data.MAX_FILE_SIZE,
    uploadPath: parsed.data.UPLOAD_PATH,
    allowedTypes: parsed.data.ALLOWED_FILE_TYPES.split(','),
  },
  email: {
    host: parsed.data.SMTP_HOST,
    port: parsed.data.SMTP_PORT,
    user: parsed.data.SMTP_USER,
    pass: parsed.data.SMTP_PASS,
    from: parsed.data.SMTP_FROM,
  },
  publicApiUrl: (process.env.PUBLIC_API_URL || (parsed.data.NODE_ENV === 'development'
    ? `http://localhost:${parsed.data.PORT}`
    : parsed.data.PUBLIC_API_URL)).replace(/\/$/, ''),
  demo: {
    salesEmail: parsed.data.DEMO_SALES_EMAIL,
    fromName: parsed.data.DEMO_FROM_NAME,
    schedulingTimezone: parsed.data.DEMO_SCHEDULING_TIMEZONE,
    meetingDurationMinutes: parsed.data.DEMO_MEETING_DURATION_MINUTES,
    meetingLocation: parsed.data.DEMO_MEETING_LOCATION,
    siteUrl: parsed.data.CORPORATE_SITE_URL.replace(/\/$/, ''),
    apiUrl: parsed.data.PUBLIC_API_URL.replace(/\/$/, ''),
    crmSyncEnabled: parsed.data.DEMO_CRM_SYNC_ENABLED,
    crmApiUrl: parsed.data.DEMO_CRM_API_URL,
    crmSigningPrivateKeyBase64: parsed.data.DEMO_CRM_SIGNING_PRIVATE_KEY_BASE64,
  },
  settings: {
    encryptionKey: parsed.data.SETTINGS_ENCRYPTION_KEY || parsed.data.JWT_ACCESS_SECRET,
  },
  twilio: {
    accountSid: parsed.data.TWILIO_ACCOUNT_SID,
    authToken: parsed.data.TWILIO_AUTH_TOKEN,
    phoneNumber: parsed.data.TWILIO_PHONE_NUMBER,
    messagingServiceSid: parsed.data.TWILIO_MESSAGING_SERVICE_SID,
    statusCallbackUrl: parsed.data.TWILIO_STATUS_CALLBACK_URL,
    verifyServiceSid: parsed.data.TWILIO_VERIFY_SERVICE_SID,
    verifyChannel: parsed.data.TWILIO_VERIFY_CHANNEL,
    verifyWhatsappEnabled: parsed.data.TWILIO_VERIFY_WHATSAPP_ENABLED,
    whatsappMessagingServiceSid: parsed.data.TWILIO_WHATSAPP_MESSAGING_SERVICE_SID,
    whatsappStatusCallbackUrl: parsed.data.TWILIO_WHATSAPP_STATUS_CALLBACK_URL,
    whatsappDemoContentSids: {
      confirmation: parsed.data.TWILIO_WHATSAPP_DEMO_CONFIRMATION_CONTENT_SID,
      reminder24h: parsed.data.TWILIO_WHATSAPP_DEMO_REMINDER_24H_CONTENT_SID,
      reminder1h: parsed.data.TWILIO_WHATSAPP_DEMO_REMINDER_1H_CONTENT_SID,
    },
    demoSmsEnabled: parsed.data.DEMO_SMS_ENABLED,
    demoSmsRemindersEnabled: parsed.data.DEMO_SMS_REMINDERS_ENABLED,
    demoWhatsappEnabled: parsed.data.DEMO_WHATSAPP_ENABLED,
    demoWhatsappRemindersEnabled: parsed.data.DEMO_WHATSAPP_REMINDERS_ENABLED,
  },
  frontend: {
    url: parsed.data.FRONTEND_URL,
  },
  oauth: {
    redirectBaseUrl: parsed.data.OAUTH_REDIRECT_BASE_URL,
    google: {
      clientId: parsed.data.GOOGLE_OAUTH_CLIENT_ID,
      clientSecret: parsed.data.GOOGLE_OAUTH_CLIENT_SECRET,
    },
    microsoft: {
      clientId: parsed.data.MICROSOFT_OAUTH_CLIENT_ID,
      clientSecret: parsed.data.MICROSOFT_OAUTH_CLIENT_SECRET,
    },
    apple: {
      clientId: parsed.data.APPLE_OAUTH_CLIENT_ID,
      clientSecret: parsed.data.APPLE_OAUTH_CLIENT_SECRET,
    },
  },
  logging: {
    level: parsed.data.LOG_LEVEL,
    filePath: parsed.data.LOG_FILE_PATH,
  },
  storage: {
    defaultFileQuota: parsed.data.DEFAULT_FILE_STORAGE_QUOTA,
    defaultEmailQuota: parsed.data.DEFAULT_EMAIL_STORAGE_QUOTA,
  },
  ai: {
    paidUsageEnabled: parsed.data.COPILOT_PAID_USAGE_ENABLED,
    openaiApiKey: parsed.data.OPENAI_API_KEY,
    openaiModel: parsed.data.OPENAI_MODEL,
  },
  integrations: {
    paidEstimatorUsageEnabled: parsed.data.ROOF_ESTIMATOR_PAID_USAGE_ENABLED,
    google: {
      geocodingApiKey: parsed.data.GOOGLE_GEOCODING_API_KEY || parsed.data.GOOGLE_MAPS_JS_API_KEY,
      staticMapsApiKey: parsed.data.GOOGLE_STATIC_MAPS_API_KEY || parsed.data.GOOGLE_MAPS_JS_API_KEY,
      placesApiKey:
        parsed.data.GOOGLE_PLACES_API_KEY
        || parsed.data.GOOGLE_GEOCODING_API_KEY
        || parsed.data.GOOGLE_MAPS_JS_API_KEY,
      solarApiKey:
        parsed.data.GOOGLE_SOLAR_API_KEY
        || parsed.data.GOOGLE_GEOCODING_API_KEY
        || parsed.data.GOOGLE_MAPS_JS_API_KEY,
    },
    aiServiceUrl: parsed.data.AI_SERVICE_URL,
    heatServiceUrl: parsed.data.HEAT_SERVICE_URL,
    samServiceUrl: parsed.data.SAM_SERVICE_URL,
    nearmapApiKey: parsed.data.NEARMAP_API_KEY,
    attomApiKey: parsed.data.ATTOM_API_KEY,
    eagleview: {
      environment: parsed.data.EAGLEVIEW_ENV,
      apiKey: parsed.data.EAGLEVIEW_API_KEY,
      clientId: parsed.data.EAGLEVIEW_CLIENT_ID,
      clientSecret: parsed.data.EAGLEVIEW_CLIENT_SECRET,
      baseUrl: parsed.data.EAGLEVIEW_BASE_URL,
      tokenUrl: parsed.data.EAGLEVIEW_TOKEN_URL,
      webhookSecret: parsed.data.EAGLEVIEW_WEBHOOK_SECRET,
    },
  },
  admin: {
    // Never the CRM secret itself: a customer token must not verify as a super-admin token.
    jwtSecret: parsed.data.ADMIN_JWT_SECRET
      || crypto.createHmac('sha256', parsed.data.JWT_ACCESS_SECRET).update('zodo-super-admin-jwt').digest('hex'),
    jwtExpiry: parsed.data.ADMIN_JWT_EXPIRY,
    sales: {
      apiUrl: parsed.data.SALES_ADMIN_API_URL,
      email: parsed.data.SALES_ADMIN_EMAIL,
      password: parsed.data.SALES_ADMIN_PASSWORD,
    },
  },
} as const;

export type Config = typeof config;
