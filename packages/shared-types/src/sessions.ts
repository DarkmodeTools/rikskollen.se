// Explicitly supported source selections, not inferred government terms.
export const SUPPORTED_SESSIONS = ['2026/27', '2025/26'] as const;
export const CURRENT_SESSION = '2026/27' as const;
export type Session = (typeof SUPPORTED_SESSIONS)[number];
// Preserve the existing read API default. The website supplies its route-selected session explicitly.
export const DEFAULT_SESSION: Session = '2025/26';
export function parseSession(value: unknown = DEFAULT_SESSION): Session {
  if (!SUPPORTED_SESSIONS.includes(value as Session))
    throw new Error('Unsupported parliamentary session');
  return value as Session;
}
export function documentSession(id: string): Session {
  if (/^HD01/i.test(id)) return '2025/26';
  if (/^HE01/i.test(id)) return '2026/27';
  throw new Error('Unsupported report document ID');
}
export function documentPrefix(session: Session) {
  return parseSession(session) === '2026/27' ? 'HE01' : 'HD01';
}
