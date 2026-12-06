import assert from 'node:assert/strict';
import { test } from 'node:test';
import { strToU8, zipSync } from 'fflate';
import { createDatabaseClient } from '@rikskollen/db';
import { parseSession, documentSession } from '@rikskollen/shared-types';
import { importSession, withSession, scheduledSessions } from './lib/session';
import { archiveUrl, parseVoteFile } from './clients/vote-dataset';
import { fixtureRows, fixtureVoteId } from './clients/vote-fixture';
import { decisionFixture } from './clients/decision-fixture';
import { parseDecisionStatus } from './clients/decision-status';
import { syncVotes } from './sync-votes';
import { syncReportCatalog } from './sync-report-catalog';
import { syncCatalogDecisions } from './sync-catalog-decisions';
import { scheduledPass } from './scheduler';

process.env.RIKSDAG_API_URL = 'https://data.riksdagen.se';
test('session validation and asynchronous scopes reject mismatched source identities', async () => {
  assert.throws(() => parseSession('2024/25'));
  assert.equal(documentSession('HE01JuU4'), '2026/27');
  const original = process.env.IMPORT_SESSIONS;
  try {
    process.env.IMPORT_SESSIONS = '2025/26,2026/27';
    assert.deepEqual(scheduledSessions(), ['2025/26', '2026/27']);
    process.env.IMPORT_SESSIONS = '2026/27,2026/27';
    assert.throws(() => scheduledSessions());
  } finally {
    if (original === undefined) delete process.env.IMPORT_SESSIONS;
    else process.env.IMPORT_SESSIONS = original;
  }
  await Promise.all(
    ['2025/26', '2026/27'].map(async (value) =>
      withSession(parseSession(value), async () => {
        await new Promise((resolve) => setTimeout(resolve, 2));
        assert.equal(importSession(), value);
        assert.ok(archiveUrl().includes(value.replace('/', '')));
        const rows = fixtureRows();
        rows.forEach((row) => (row.rm = value));
        const id = value === '2026/27' ? 'HE01AU10' : 'HD01AU10';
        const bytes = strToU8(
          JSON.stringify({ dokvotering: { votering: rows } }),
        );
        assert.equal(
          parseVoteFile(`${id}-13-${fixtureVoteId}.json`, bytes, archiveUrl())
            .event.documentId,
          id,
        );
        rows[0].rm = value === '2026/27' ? '2025/26' : '2026/27';
        assert.throws(() =>
          parseVoteFile(
            `${id}-13-${fixtureVoteId}.json`,
            strToU8(JSON.stringify({ dokvotering: { votering: rows } })),
            archiveUrl(),
          ),
        );
      }),
    ),
  );
  const source = decisionFixture
    .split('HD01TU8')
    .join('HE01TU8')
    .split('2025/26')
    .join('2026/27');
  assert.equal(
    parseDecisionStatus(source, 'HE01TU8').document.session,
    '2026/27',
  );
  assert.throws(() =>
    parseDecisionStatus(source.split('2026/27').join('2025/26'), 'HE01TU8'),
  );
});

test(
  'two sessions import independently and preserve per-session restart due times',
  { skip: !process.env.DATABASE_URL },
  async () => {
    const { pgPool } = createDatabaseClient();
    const before = (
      await pgPool.query('SELECT id FROM import_attempts')
    ).rows.map((row) => row.id);
    const voteRuns: string[] = [],
      catalogRuns: string[] = [],
      reportRuns: string[] = [];
    try {
      for (const session of ['2025/26', '2026/27'] as const)
        await withSession(session, async () => {
          const prefix = session === '2026/27' ? 'HE01' : 'HD01';
          const id = prefix + 'TU987';
          const rows = fixtureRows();
          rows.forEach((row) => {
            row.rm = session;
            row.beteckning = 'TU987';
          });
          const archive = zipSync({
            [`${id}-13-${fixtureVoteId}.json`]: strToU8(
              JSON.stringify({ dokvotering: { votering: rows } }),
            ),
          });
          const votes = await syncVotes(async () => archive);
          voteRuns.push(votes.runId);
          const repeat = await syncVotes(async () => archive, true);
          assert.equal(repeat.runId, votes.runId);
          assert.equal(repeat.unchanged, true);
          const page = JSON.stringify({
            dokumentlista: {
              '@sida': '1',
              '@sidor': '1',
              '@traffar': '1',
              '@traff_fran': '1',
              '@traff_till': '1',
              dokument: {
                dok_id: id,
                rm: session,
                doktyp: 'bet',
                beteckning: 'TU987',
                titel: 'Session fixture',
                datum: '2026-01-01',
                beslutad: '1',
              },
            },
          });
          const catalog = await syncReportCatalog(async () => page);
          catalogRuns.push(catalog.runId);
          const source = decisionFixture
            .split('HD01TU8')
            .join(id)
            .split('TU8')
            .join('TU987')
            .split('2025/26')
            .join(session);
          const batch = await syncCatalogDecisions(1, async () => source);
          assert.equal(batch.imported.length, 1);
          reportRuns.push(batch.imported[0].runId);
          const jobs: string[] = [];
          await scheduledPass(1, async (job) => {
            jobs.push(job);
          });
          assert.ok(!jobs.includes('votes'));
          assert.ok(!jobs.includes('report-catalog'));
          assert.ok(!jobs.includes('catalog-decisions'));
        });
      assert.notEqual(voteRuns[0], voteRuns[1]);
      assert.deepEqual(
        (
          await pgPool.query(
            'SELECT session,count(*)::int AS count FROM vote_import_runs WHERE id=ANY($1::uuid[]) GROUP BY session ORDER BY session',
            [voteRuns],
          )
        ).rows,
        [
          { session: '2025/26', count: 1 },
          { session: '2026/27', count: 1 },
        ],
      );
    } finally {
      await pgPool.query(
        'DELETE FROM report_catalog_runs WHERE id=ANY($1::uuid[])',
        [catalogRuns],
      );
      await pgPool.query(
        'DELETE FROM decision_import_runs WHERE id=ANY($1::uuid[])',
        [reportRuns],
      );
      await pgPool.query(
        "DELETE FROM decision_source_checks WHERE document_id IN ('HD01TU987','HE01TU987')",
      );
      await pgPool.query(
        'DELETE FROM vote_import_runs WHERE id=ANY($1::uuid[])',
        [voteRuns],
      );
      await pgPool.query(
        'DELETE FROM import_attempts WHERE NOT(id=ANY($1::uuid[]))',
        [before],
      );
      await pgPool.end();
    }
  },
);
