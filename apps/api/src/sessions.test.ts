import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDatabaseClient } from '@rikskollen/db';
import { sessionScope } from './session';
import { readOverview } from './overview';
import { readDataStatus } from './data-status';
import { app } from './server';
import { closeDatabase } from './db';

test('HTTP rejects unsupported sessions before querying data', async () => {
  for (const path of [
    '/api/overview',
    '/api/votes',
    '/api/decisions',
    '/api/data-status',
  ]) {
    assert.equal(
      (await app.inject({ url: path + '?session=2024%2F25' })).statusCode,
      400,
    );
  }
});

test(
  'concurrent session reads and HTTP context isolate catalogs, coverage and attempt histories',
  { skip: !process.env.DATABASE_URL },
  async () => {
    const { pgPool } = createDatabaseClient();
    const runs: string[] = [],
      attempts: string[] = [];
    try {
      for (const [index, session] of (
        ['2025/26', '2026/27'] as const
      ).entries()) {
        const run = (
          await pgPool.query(
            `INSERT INTO report_catalog_runs(session,source_url,source_hash,expected_count,page_count,completed_at) VALUES($1,'fixture','fixture',1,1,'2035-01-01') RETURNING id`,
            [session],
          )
        ).rows[0].id;
        runs.push(run);
        await pgPool.query(
          "INSERT INTO report_catalog_pages(run_id,page,source_url,source_hash,item_count) VALUES($1,1,'fixture','fixture',1)",
          [run],
        );
        await pgPool.query(
          "INSERT INTO report_catalog_entries(run_id,document_id,designation,title,page) VALUES($1,$2,'TU986',$3,1)",
          [run, index ? 'HE01TU986' : 'HD01TU986', session],
        );
        attempts.push(
          (
            await pgPool.query(
              `INSERT INTO import_attempts(dataset,job,session,status,finished_at) VALUES('catalog','report-catalog',$1,'succeeded',now()) RETURNING id`,
              [session],
            )
          ).rows[0].id,
        );
      }
      await Promise.all(
        (['2025/26', '2026/27'] as const).map((session, index) =>
          sessionScope.run(session, async () => {
            await new Promise((resolve) => setTimeout(resolve, 2));
            const overview = await readOverview(pgPool);
            assert.equal(overview.session, session);
            assert.equal(overview.decisions!.catalogRunId, runs[index]);
            assert.equal(overview.decisions!.reports, 0);
            const status = await readDataStatus(pgPool, 1);
            assert.ok(
              status.coverage
                .filter((c) => c.session !== null)
                .every((c) => c.session === session),
            );
            assert.ok(
              status.history.items.every(
                (a) => a.session === null || a.session === session,
              ),
            );
            assert.ok(
              status.history.items.some((a) => a.id === attempts[index]),
            );
            assert.ok(
              !status.history.items.some((a) => a.id === attempts[1 - index]),
            );
            const response = await app.inject({
              url: '/api/overview?session=' + encodeURIComponent(session),
            });
            assert.equal(response.statusCode, 200);
            assert.equal(response.json().decisions.catalogRunId, runs[index]);
            const list = await app.inject({
              url: '/api/decisions?session=' + encodeURIComponent(session),
            });
            assert.equal(list.statusCode, 200);
            assert.ok(
              list
                .json()
                .items.every(
                  (row: { session: string }) => row.session === session,
                ),
            );
          }),
        ),
      );
      assert.equal(
        (await app.inject({ url: '/api/overview' })).json().session,
        '2025/26',
      );
    } finally {
      await pgPool.query(
        'DELETE FROM import_attempts WHERE id=ANY($1::uuid[])',
        [attempts],
      );
      await pgPool.query(
        'DELETE FROM report_catalog_runs WHERE id=ANY($1::uuid[])',
        [runs],
      );
      await pgPool.end();
      await closeDatabase();
    }
  },
);
