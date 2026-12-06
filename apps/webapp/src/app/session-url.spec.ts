import { legacySessionRedirect, sessionFromUrl } from './session-url';
describe('session URL selection', () => {
  it('defaults to latest and respects the named historical route', () => {
    expect(sessionFromUrl('/')).toBe('2026/27');
    expect(sessionFromUrl('/2025-26/voteringar?page=2')).toBe('2025/26');
  });
  it('preserves filters and fragments while removing the old session query', () => {
    expect(legacySessionRedirect('/?session=2025%2F26&q=Test&page=2#results')).toBe(
      '/2025-26/ledamoter?q=Test&page=2#results',
    );
    expect(legacySessionRedirect('/2026-27/voteringar')).toBeNull();
    expect(legacySessionRedirect('/api/votes')).toBeNull();
    expect(legacySessionRedirect('/main.js')).toBeNull();
    expect(() => legacySessionRedirect('/?session=2024%2F25')).toThrow();
  });
});
