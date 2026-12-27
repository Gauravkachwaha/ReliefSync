// Port of AI-Service/services/pii_redaction.py. Keep the patterns and order in step.
const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const INTERNATIONAL_PHONE_PATTERN = /\+\d{1,3}[\s-]?\d{4,5}[\s-]?\d{4,6}/g;
const INDIAN_PHONE_PATTERN = /(?<!\d)(?:\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?!\d)/g;
const GROUPED_ID_PATTERN = /(?<!\d)\d{4}[\s-]\d{4}[\s-]\d{4}(?!\d)/g;
const PAN_PATTERN = /\b[A-Z]{5}\d{4}[A-Z]\b/g;
const LONG_NUMBER_PATTERN = /(?<!\d)\d{7,}(?!\d)/g;

export function redactPii(text) {
  if (!text) {
    return text;
  }

  let redacted = text.replace(EMAIL_PATTERN, "[EMAIL]");
  redacted = redacted.replace(INTERNATIONAL_PHONE_PATTERN, "[PHONE]");
  redacted = redacted.replace(INDIAN_PHONE_PATTERN, "[PHONE]");
  redacted = redacted.replace(GROUPED_ID_PATTERN, "[ID]");
  redacted = redacted.replace(PAN_PATTERN, "[ID]");

  return redacted.replace(LONG_NUMBER_PATTERN, "[ID]");
}
