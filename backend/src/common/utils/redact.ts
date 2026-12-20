/** Mask an email address for logs: "jane.doe@acme.ca" -> "ja******@acme.ca". */
export function maskEmail(email?: string | null): string {
  if (!email) return '';
  const [localPart, domain = ''] = String(email).split('@');
  if (!localPart) return '***';
  return `${localPart.slice(0, 2)}${'*'.repeat(Math.max(localPart.length - 2, 2))}@${domain}`;
}

const EMAIL_PATTERN = /([A-Za-z0-9._%+-]{1,64})@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;
const PHONE_QUERY_PATTERN = /\b(phone|mobile|tel)=([^&\s"]+)/gi;
const PII_KEY_PATTERN = /^(email|phone|mobile|phoneNumber|mobileNumber|firstName|lastName|fullName|contactName|customerName|address|street|password|passwordHash)$/i;

/** Mask email addresses and phone query parameters inside free text (log messages, URLs). */
export function redactText(text: string): string {
  return text
    .replace(EMAIL_PATTERN, (_match, local: string, domain: string) => maskEmail(`${local}@${domain}`))
    .replace(PHONE_QUERY_PATTERN, (_match, key: string) => `${key}=***`);
}

/**
 * Copy of log metadata with personal fields masked: values under keys such as
 * email/phone/firstName become "***" (emails keep a hint), and emails inside
 * any other string are masked. Errors and non-plain objects are left alone.
 */
export function redactLogValue(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return redactText(value);
  if (depth > 5 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((item) => redactLogValue(item, depth + 1));
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return value;

  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (PII_KEY_PATTERN.test(key) && item !== null && item !== undefined && item !== '') {
      result[key] = /email/i.test(key) && typeof item === 'string' ? maskEmail(item) : '***';
    } else {
      result[key] = redactLogValue(item, depth + 1);
    }
  }
  return result;
}
