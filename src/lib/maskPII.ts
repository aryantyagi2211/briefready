export interface MaskPIIResult {
  maskedText: string;
  tokenMap: Record<string, string>;
}

// 1. Emails (matched first so `user@gmail.com` is never misread as a UPI ID)
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

// 2. UPI IDs (matched second so `9876543210@ybl` is masked before phone regex runs)
// Matches VPAs like `name@okaxis`, `user.name@upi`, `9876543210@ybl`
// Ensures the handle is not followed by a dot + alphanumeric (avoids partial domains)
const UPI_REGEX = /\b[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}\b(?!\.[a-zA-Z0-9])/g;

// 3. Phone numbers (Indian & international formats)
// Examples: +91 98765 43210, +91-9876543210, +1-555-234-5678, +1 (555) 234-5678,
//           098765 43210, 9876543210, 98765-43210, 98765 43210
const PHONE_CANDIDATE_REGEX =
  /(?:\+\d{1,3}[\s.-]?(?:\(\d{1,4}\)[\s.-]?)?|\b0)?\d{2,5}(?:[\s.-]\d{2,5}){1,4}|\+\d{1,3}\d{7,12}|\b0?[6-9]\d{9}\b/g;

function isValidPhoneMatch(raw: string, fullText: string, offset: number): boolean {
  const before = offset > 0 ? fullText[offset - 1] : '';
  const after =
    offset + raw.length < fullText.length ? fullText[offset + raw.length] : '';

  // Reject if directly attached to digits or letters (e.g. inside a long ID or token)
  if (/[a-zA-Z0-9_]/.test(before) || /[a-zA-Z0-9_]/.test(after)) {
    return false;
  }

  // Reject already-masked tokens like `[EMAIL_1]`
  if (before === '[' || after === ']') {
    return false;
  }

  // Strip non-digits to inspect digit count
  const digits = raw.replace(/\D/g, '');
  const hasPlus = raw.startsWith('+');

  if (hasPlus) {
    // International E.164 style: 8 to 15 digits
    return digits.length >= 8 && digits.length <= 15;
  }

  // Reject obvious ISO dates like 2026-12-20 or DD-MM-YYYY
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw) || /^\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}$/.test(raw)) {
    return false;
  }

  // Reject currency-like comma-grouped numbers (not matched by regex anyway, extra guard)
  // Indian mobile with optional leading 0 (10 or 11 digits) or 91 prefix (12 digits)
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return true;
  }
  if (digits.length === 11 && /^0[6-9]/.test(digits)) {
    return true;
  }
  if (digits.length === 12 && /^91[6-9]/.test(digits)) {
    return true;
  }

  // Generic 10-digit hyphen/space-grouped landline or US number (e.g., 555-234-5678)
  if (digits.length === 10 && /[\s.-]/.test(raw)) {
    return true;
  }

  return false;
}

/**
 * Masks sensitive PII (emails, UPI IDs, Indian/international phone numbers)
 * with deterministic indexed tokens so raw PII never leaves the client/server
 * during an LLM call.
 */
export function maskPII(input: string): MaskPIIResult {
  const tokenMap: Record<string, string> = {};
  const valueToToken = new Map<string, string>();
  const counters = {
    EMAIL: 0,
    UPI: 0,
    PHONE: 0,
  };

  function getOrCreateToken(kind: keyof typeof counters, originalValue: string): string {
    const key = `${kind}:${originalValue.toLowerCase()}`;
    const existing = valueToToken.get(key);
    if (existing) {
      return existing;
    }
    counters[kind] += 1;
    const token = `[${kind}_${counters[kind]}]`;
    valueToToken.set(key, token);
    tokenMap[token] = originalValue;
    return token;
  }

  // Pass 1: Email addresses
  let maskedText = input.replace(EMAIL_REGEX, (match) =>
    getOrCreateToken('EMAIL', match)
  );

  // Pass 2: UPI IDs (runs before phone masking so `9876543210@ybl` stays intact)
  maskedText = maskedText.replace(UPI_REGEX, (match, offset: number, str: string) => {
    const before = offset > 0 ? str[offset - 1] : '';
    // Avoid matching inside brackets or preceded by another @
    if (before === '@' || before === '[') {
      return match;
    }
    return getOrCreateToken('UPI', match);
  });

  // Pass 3: Phone numbers
  maskedText = maskedText.replace(
    PHONE_CANDIDATE_REGEX,
    (match, offset: number, str: string) => {
      const trimmed = match.trim();
      const leadingSpaces = match.length - match.trimStart().length;
      const actualOffset = offset + leadingSpaces;

      if (!isValidPhoneMatch(trimmed, str, actualOffset)) {
        return match;
      }

      const trailing = match.slice(leadingSpaces + trimmed.length);
      const leading = match.slice(0, leadingSpaces);
      return `${leading}${getOrCreateToken('PHONE', trimmed)}${trailing}`;
    }
  );

  return { maskedText, tokenMap };
}

/**
 * Restores masked PII tokens back to their original values locally.
 */
export function unmaskPII(input: string, tokenMap: Record<string, string>): string {
  if (!input || Object.keys(tokenMap).length === 0) {
    return input;
  }

  return input.replace(/\[(EMAIL|UPI|PHONE)_\d+\]/g, (token) =>
    Object.prototype.hasOwnProperty.call(tokenMap, token)
      ? tokenMap[token]
      : token
  );
}
