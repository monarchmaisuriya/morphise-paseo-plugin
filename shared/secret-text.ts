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
  // A JSON Web Token.
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}(?:\.[A-Za-z0-9_-]*)?/g,
];
// A value that only its name or its place gives away; what stands before it is kept.
const NAMED = [
  /((?:password|passwd|secret|api[_-]?key|access[_-]?key|[_-]token|\btoken)["']?\s{0,3}[=:]\s{0,3})"(?:\\[\s\S]|[^"\\])*(?:"|$)/gi,
  /((?:password|passwd|secret|api[_-]?key|access[_-]?key|[_-]token|\btoken)["']?\s{0,3}[=:]\s{0,3})'(?:\\[\s\S]|[^'\\])*(?:'|$)/gi,
  /(\s--?[\w-]{0,40}(?:password|secret|token|api-key)\s{1,3})"(?:\\[\s\S]|[^"\\])*(?:"|$)/gi,
  /(\s--?[\w-]{0,40}(?:password|secret|token|api-key)\s{1,3})'(?:\\[\s\S]|[^'\\])*(?:'|$)/gi,
  /(\b[a-z][a-z0-9+.-]{0,20}:\/\/)[^\s/@:]{0,200}:[^\s/@]{1,300}(?=@)/gi,
  /((?:password|passwd|secret|api[_-]?key|access[_-]?key|[_-]token)["']?\s{0,3}[=:]\s{0,3}["']?|\btoken=["']?)[^\s"'&;,]{3,}/gi,
  /(\s--?[\w-]{0,40}(?:password|secret|token|api-key)\s{1,3}["']?)[^\s"'-][^\s"']{2,}/gi,
  /(\bauthorization["']?\s{0,3}[=:]\s{0,3}["']?(?:(?:bearer|basic|token|digest)\s{1,3})?)(?!(?:bearer|basic|token|digest)\s)[^\s"']{3,}/gi,
  /(\bbearer\s{1,3})(?=[^\s"']{0,300}\d)[^\s"']{8,}/gi,
];
/** True when the text holds something shaped like a key or token. */
export function looksSecret(value: string): boolean {
  return SECRET.some((pattern) => { pattern.lastIndex = 0; return pattern.test(value); });
}
/** The text with each key-shaped span, and each value named as a secret, replaced by "[hidden]". Hide before cutting: a cut key has no shape. */
export function hideSecrets(value: string): string {
  return NAMED.reduce((out, pattern, index) => out.replace(pattern, (_match, prefix: string) => index < 4 ? `${prefix}${index % 2 === 0 ? '"[hidden]"' : "'[hidden]'"}` : `${prefix}[hidden]`), SECRET.reduce((out, pattern) => out.replace(pattern, "[hidden]"), value));
}
