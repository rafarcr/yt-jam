const CONTROL_CHARS = /[\u0000-\u001F\u007F]/g;

export function sanitizeText(value: string, max = 80): string {
  return value.replace(CONTROL_CHARS, "").replace(/\s+/g, " ").trim().slice(0, max);
}

export function sanitizeSessionCode(value: string): string {
  return value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 8);
}
