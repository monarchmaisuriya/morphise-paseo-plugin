// Text shaped like a key or token, which Activities never copies into a brief.

const SECRET = [
  /\bsk-[A-Za-z0-9_-]{16,}/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/g,
  /\bxox[abposr]-[A-Za-z0-9-]{10,}/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  // Long base64 runs, but not hex (commit hashes) and not paths: needs upper and lower case and a digit, and no slash.
  /\b(?=[A-Za-z0-9+]*[A-Z])(?=[A-Za-z0-9+]*[a-z])(?=[A-Za-z0-9+]*[0-9])[A-Za-z0-9+]{40,}={0,2}(?![A-Za-z0-9+/=])/g,
];
/** True when the text holds something shaped like a key or token. */
export function looksSecret(value: string): boolean {
  return SECRET.some((pattern) => { pattern.lastIndex = 0; return pattern.test(value); });
}
/** The text with each key-shaped span replaced by "[hidden]". */
export function hideSecrets(value: string): string {
  return SECRET.reduce((out, pattern) => out.replace(pattern, "[hidden]"), value);
}
