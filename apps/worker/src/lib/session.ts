import { AsyncLocalStorage } from 'node:async_hooks';
import { parseSession, type Session } from '@rikskollen/shared-types';
const scope = new AsyncLocalStorage<Session>();
export const importSession = () =>
  scope.getStore() ?? parseSession(process.env['RIKSDAG_SESSION'] ?? '2025/26');
export const withSession = <T>(session: Session, work: () => T): T =>
  scope.run(parseSession(session), work);
export function scheduledSessions(): Session[] {
  const values = (process.env['IMPORT_SESSIONS'] ?? '2025/26')
    .split(',')
    .map((value) => parseSession(value.trim()));
  if (new Set(values).size !== values.length)
    throw new Error('Duplicate scheduled session');
  return values;
}
