import {
  CURRENT_SESSION,
  DEFAULT_SESSION,
  SUPPORTED_SESSIONS,
  type Session,
} from '../../../../packages/shared-types/src/sessions';
export const sessionSlug = (session: Session) => session.replace('/', '-');
export const sessionForSlug = (slug: string) =>
  SUPPORTED_SESSIONS.find((value) => sessionSlug(value) === slug);
export function sessionFromUrl(value: string): Session {
  const url = new URL(value, 'https://rikskollen.se');
  return sessionForSlug(url.pathname.split('/')[1]) ?? CURRENT_SESSION;
}
// Return a same-origin redirect for old public URLs, preserving filters and anchors.
export function legacySessionRedirect(value: string): string | null {
  const url = new URL(value, 'https://rikskollen.se');
  if (
    !/^\/(?:ledamoter|ledamot\/[^/]+|voteringar|votering\/[^/]+|arenden|arende\/[^/]+|datastatus|om)?\/?$/.test(
      url.pathname,
    )
  )
    return null;
  const requested = url.searchParams.get('session');
  if (requested && !SUPPORTED_SESSIONS.includes(requested as Session))
    throw new Error('Unsupported parliamentary session');
  const session =
    (requested as Session | null) ??
    (/^\/(?:votering\/|arende\/HD01)/i.test(url.pathname) ? DEFAULT_SESSION : CURRENT_SESSION);
  let path = url.pathname.replace(/\/$/, '');
  if (!path && (url.searchParams.has('q') || url.searchParams.has('page'))) path = '/ledamoter';
  url.searchParams.delete('session');
  return '/' + sessionSlug(session) + path + url.search + url.hash;
}
