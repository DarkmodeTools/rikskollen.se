# M4.3 — scheduled source checks and corrections

This slice adds an **opt-in** worker scheduler for the existing 2025/26 dataset. It does not activate imports on a host. Apply migration `0007` before starting the new API or worker. The previous [import-status acceptance](m4.3-test-protocol.md) remains evidence for that slice; scheduler host acceptance is separate below.

## Policy and evidence

The scheduler checks due work at startup and every 15 minutes after a pass. Due times are persisted indirectly through `import_attempts`, so restarting does not reset completed-job intervals. Jobs run sequentially; a failed job does not prevent other due jobs from running. Manual attempts also count towards due times. Successful jobs use their finish time; failed or abandoned jobs have a one-hour retry delay. No cron/time-zone boundary is involved.

| Job | Interval after success | Bound |
| --- | --- | --- |
| Member directory | 24 hours | Existing reconciled roster and party batches |
| 2025/26 vote archive | 24 hours | Existing 32 MB compressed / 300 MB expanded / 2,000-file caps |
| 2025/26 decided-report catalog | 24 hours | Existing paginated, reconciled catalog caps |
| Missing decision reports | 1 hour | `IMPORT_BATCH_LIMIT`, default 10, maximum 25 reports |
| Decision corrections | 24 hours | Same batch limit, split between recent and older reports |

These are provisional operating choices, not a Riksdag update guarantee or a public freshness SLA. The official [vote dataset catalog](https://data.riksdagen.se/dataset/katalog/dataset-votering.html) was observed with a 2025/26 archive timestamp of `2026-10-07 07:40:27` in a cached search result and `2026-10-08 06:47:11` on the live catalog on 2026-10-08. This is limited evidence of daily archive regeneration; it does not establish when individual source records changed. There is no equivalent measured update schedule established here for directory, catalog or status records. Daily checks are a starting point to measure against host attempt history and source changes.

Under healthy operation, daily jobs are checked roughly every 24 hours plus the next 15-minute tick and time spent running a pass. A whole pass has a 30-minute process deadline. Actual lag, retries, pending coverage and storage growth must be measured before accepting a service target. This slice retains all changed snapshots and attempt history; retention, alerting and backup/restore remain M4.4 work.

## Correction selection

Only reports in the latest completed decided-report catalog for 2025/26 are eligible. Missing reports use the existing resumable import path. Scheduled batches attempt every selected report even if one fails, retain completed reports and mark the parent batch failed with its actual published count. Manual catalog batches keep their existing stop-on-first-failure behaviour. Corrections select already imported reports:

- Recent: a valid source date within the last 30 UTC calendar dates (including today), not in the future, and no successful status check in the preceding 24 hours.
- Older or unknown source date: no successful status check in the preceding seven days.
- The recent group gets half the batch (rounded up); the older group gets the rest. At a limit of one, the reserved group alternates by UTC day. Unused slots go to the remaining oldest eligible checks. Within each group, oldest successful check comes first, with document ID as a stable tie-breaker.

The last check is the later of the completed snapshot time and a successful per-document `decision` attempt. An unchanged result therefore advances the operational check time without changing publication freshness. Failures never advance a successful check. Each selected correction is attempted once per batch; one failed report does not prevent the other selected reports being checked. A partially failed parent batch records its actual published count and ends failed.

The window and budget deliberately do not promise all reports are refreshed daily. With the current historical session, most source dates will be outside the recent window and use the older rotation. A source change outside a batch remains undetected until that report is checked. Use the normal single-report command to force a correction/replay when needed. Current-session imports and broader history remain separately scoped.

## Publication, unchanged checks and overlap

All manual import entry points and the scheduler share PostgreSQL session advisory lock `724031`. A scheduled pass holds it across all its due jobs; nested batch/report imports reuse ownership. An overlapping scheduled pass logs `busy` and performs no source fetch. An overlapping manual command records a failed attempt, exits nonzero and performs no source fetch. Retry it after the owning import ends. The lock is released on normal completion/failure and by PostgreSQL on process disconnect. Losing the lock connection terminates the worker rather than allowing writes without ownership. This assumes every writer uses these entry points; it is not a substitute for database permissions.

For scheduled votes, source-file names and SHA-256 hashes are compared to the latest completed snapshot, including actual event/choice counts. Repacking an identical ZIP does not create another 349-choices-per-event snapshot. Any changed file or membership causes the existing full validation/reconciliation import. Scheduled corrections fully fetch and parse each status, then compare its source hash and point count. Changed versions retain existing atomic publication rules. Manual vote/status commands continue to publish explicit replay versions.

Migration `0007` adds `trigger` (`manual` by default for historical attempts) and `unchanged` (`false` by default). The API and `/datastatus` expose both. A successful unchanged check has zero newly published records, an existing snapshot ID, and the label **Kontrollerad – oförändrad**. Parent batch and child report attempts are separate; do not sum them as independent records. The page describes actual recorded starts and outcomes, not whether a daemon is currently alive. A hard stop/deadline can leave an unfinished attempt and incomplete staged vote run; neither becomes published coverage. Automatic cleanup of abandoned staging/history is deferred to retention work.

## Deployment and rollback

Use the existing [deployment runbook](deployment.md), with its `dc` alias and tested `GIT_SHA`/image tag. Stop any previous scheduler and allow other import jobs to finish before upgrading:

```sh
dc stop scheduler
dc build api web worker migrate scheduler
dc run --rm migrate
dc up -d --wait api web
```

An ordinary `dc up` does not enable the scheduler because it has the `scheduled-imports` profile. Review the policy and current coverage first. **The following commands perform live imports**, including pending-report backfill:

```sh
# Validate configuration without source requests or database writes.
dc run --rm worker dist/scheduler.js --check

# One pass, useful for reviewing recorded outcomes before enabling repetition.
dc run --rm worker dist/scheduler.js --once

# Explicitly enable repeated imports.
dc --profile scheduled-imports up -d scheduler
dc logs --tail=100 scheduler
```

Set `IMPORT_BATCH_LIMIT=1` in the deployment environment for a smaller initial batch, rebuild/recreate the scheduler as appropriate, and use `-e IMPORT_BATCH_LIMIT=1` for a one-off worker pass. Do not run an external cron as well as this daemon. Manual commands remain available; they fail early if another import owns the lock. A busy `--once` pass logs `busy` and returns success because it performed no work; a pass containing a failed job exits nonzero. The daemon keeps running after job failures, which remain visible in the API and logs.

Disable with `dc stop scheduler`; confirm the container stopped before changing versions. SIGTERM stops future passes and waits for current work until Compose's 30-second grace expires; a forced stop leaves completed snapshots usable and releases the session lock. Rolling back application images can leave the additive columns in place. To remove them later, first stop all new workers/API instances, then explicitly drop `unchanged` and `trigger`; this destroys those operational fields and requires coordinated migration-history handling, so leaving the additive migration is preferred.

## Acceptance record

Implementation checks use source fixtures; they never run live scheduled passes. CI's Verify workflow runs the migration and database tests against PostgreSQL 18, including independent-session contention and nested-lock/release behaviour. Local PGlite checks can exercise publication/query behaviour but **cannot validate PostgreSQL session locks**. Browser tests cover SSR and hydrated desktop/mobile manual/scheduled/unchanged labels with unchanged coverage times.

Local verification on 2026-10-08: workspace build and worker/E2E type checks passed; the PGlite-backed full fixture suite passed 30 tests with the independent-session lock test skipped. The subsequently expanded scheduler suite passed six tests with that same lock test skipped, including persisted due-time restart behaviour. All 46 Chromium desktop/mobile browser tests passed. Migration history applied to a fresh PGlite database and replayed without change. The temporary adapter bypassed advisory-lock calls; these results are publication/query evidence, not PostgreSQL lock or Compose acceptance. CI results for this slice are not recorded here. Subsequent host observations are recorded in the [M4.3 test protocol](m4.3-test-protocol.md#scheduled-import-slice--host-verification-2026-10-0809).

| Host check | Status | Required evidence |
| --- | --- | --- |
| Exact deployed commit/images and migration `0007` | PARTIAL | Migration completed and readiness recovered; exact revision/images and journal/replay not recorded. |
| Opt-in service and one bounded scheduled pass | PASS | Limit 1 initial pass and overnight backfill; recreated daemon confirmed limit 10 and published a 10-report batch. |
| Restart respects successful-job due times | PASS (observed paths) | Empty immediate/recreated passes, followed by due member retry and missing-report batches. |
| Manual/scheduled overlap performs no second fetch | PARTIAL | Scheduled contender returned `busy`; manual overlap/source-request instrumentation not performed on host. |
| Changed and unchanged checks preserve correct freshness | PASS (observed paths) | TU8 reuse preserved all API coverage objects; votes published then reused the new snapshot. Mobile history confirms zero new versions on the vote repeat; its coverage timestamp was not separately captured. |
| Failure preserves completed data and retries are bounded | PARTIAL | Earlier controlled manual member failure preserved coverage; scheduler retry succeeded after cooldown. Scheduled partial failure/deadline not induced. |
| Recent/older correction selection and pending backfill | PARTIAL | Bounded backfill verified; all 28 imported reports were ineligible for correction. Eligible selection/rotation pending. |
| `/datastatus` on desktop/mobile and disable/restart | PARTIAL | Desktop labels and mobile unchanged history readable; recreation verified, explicit disable not recorded. Known report singular wording defect remains open. |

The daemon was observed operating on October 8–9; acceptance remains partial with the boundaries above. Review measured lag and request/storage load over several days before choosing an accepted cadence or alert threshold.

## Correction rotation repair — December 6, 2026

Read-only production investigation found a casing mismatch: catalog/snapshot IDs can retain source casing (`HD01FiU11`), while per-report attempt IDs are uppercase (`HD01FIU11`). The correction query previously missed successful unchanged checks, repeatedly selecting the same old reports. Match these IDs case-insensitively and restrict successful check history to the configured 2025/26 session. Preserve original IDs, snapshots, timestamps and attempt history; no data rewrite or migration is required.

The PostgreSQL regression uses mixed-case report fixtures and uppercase attempts. An unchanged first pass must advance its check time, the next pass selects the other old report, and the third fetches neither. Snapshot identities/counts/publication times must remain unchanged. This complements the existing scheduled failure/retry and lock tests; pure selection tests alone do not exercise the database lookup.

Rollout remains pending review/merge and explicit deployment approval. During the approved rollout, preserve host Compose overrides, record the exact images and baseline coverage, and observe a bounded correction batch and subsequent selection. Do not infer publication freshness from check time. Do not force a mass replay or rewrite old attempts. Verify source gaps remain explicit, recent checks advance, and the next eligible report receives its turn. Keep the prior worker image for rollback; there is no schema rollback.

Cadence remains a separate acceptance decision: ten historical reports per daily pass need approximately 47 passes for 469 reports when all slots are available. Seven days is the older-report eligibility threshold, not a weekly whole-catalog refresh guarantee. Measure backlog age and source request load before changing cadence.

The operator requires **2026/27 support** for release. This repair deliberately retains the existing 2025/26 scope. The next vertical slice must make source selection, scheduling, correction history, API/UI coverage and monitoring session-aware, preserve historical 2025/26 access, and reconcile the new session against primary sources. Do not merely replace hard-coded session strings or silently relabel historical data. Cloudflare review is postponed; other release gates remain open.

Validation for the repair: all eight scheduler tests passed against a disposable PostgreSQL 18 database with no skips; worker TypeScript checking and diff whitespace checks passed. The new mixed-case regression failed against the original query and passed with the repair. Full application/browser suites are left to CI; no UI behavior changes. Production acceptance remains pending the approved rollout.

## Two-session support — December 6, 2026

The next slice adds an explicit allowlist: **2025/26 and 2026/27**. Source identifiers remain unmodified (`HD01` and `HE01` respectively). Document payloads must agree with their identifier's session. Archive rows and catalog entries/next-page links must agree with the selected session; unsupported sessions fail before ingestion/read queries. Versioning, bounds, provenance, 349 choice rows per event and atomic publication remain unchanged. No migration or existing-history rewrite is needed.

Manual worker jobs read `RIKSDAG_SESSION`, defaulting to 2025/26 for compatibility. For example, after an approved rollout:

```sh
# Explicit new-source imports: approval required; do not run as a smoke test.
dc run --rm -e RIKSDAG_SESSION=2026/27 worker dist/sync-votes.js
dc run --rm -e RIKSDAG_SESSION=2026/27 worker dist/sync-report-catalog.js
dc run --rm -e RIKSDAG_SESSION=2026/27 worker dist/sync-catalog-decisions.js 1
```

A single-report command derives its session from the supplied supported document ID and validates the response against it. Catalog/backfill/correction selections stay in the scoped session. `IMPORT_SESSIONS=2025/26,2026/27` opts the scheduler into both sessions, sequentially under the existing importer lock. The roster remains global, and persisted due times are selected independently for each session. Batch limits apply per session. Default remains 2025/26 until the protected deployment configuration explicitly enables the new selection. `--check` reports the enabled sessions without imports. Do not start two competing schedulers or infer new-session health from a successful historical pass.

Read endpoints accept `?session=2026%2F27` on overview, votes/import status, member vote history, decision lists and Datastatus. Coverage, source gaps, history, totals and latest jobs are session scoped; roster attempts are shared. Missing new-session snapshots remain absent/empty, never filled with historical data. Unqualified URLs keep 2025/26 compatibility. A source-ID detail URL resolves its own report/vote session. UI selectors explicitly label the current 2026/27 option, preserve selection in navigation/pagination and canonical URLs, and reset page/filter offsets when switching.

Monitoring is separately configured with `MONITOR_SESSION=2026/27`, which requests that session's Datastatus and defaults to a separate state file. Run an independently named monitor instance for each enabled session with distinct persistent state; never point both at the same state file. Historical success must not satisfy current-session checks. This slice adds configuration and fixture checks, not live alert-delivery acceptance or automatic provisioning of a second daemon.

Approved rollout acceptance: preserve the host Compose customization; back up and verify restore; build the exact reviewed images; update API/web before enabling new-session workers; explicitly approve the bounded archive/catalog/one-report imports; reconcile counts/provenance against the source response observed at import time; verify 2025/26 remains unchanged, current-session empty/partial states remain truthful, and UI links retain selection. Only then enable the two-session scheduler/monitor instances and observe independent check histories. Roll back images/configuration if necessary while retaining versioned data; never relabel or delete historical records. Production import, new-session activation, and final release acceptance remain NOT RUN by this implementation.

Local implementation acceptance: workspace production build, worker/API/E2E TypeScript checks and diff checks PASS; all 63 backend tests (3 DB mapping, 49 worker, 11 API) passed on isolated PostgreSQL 18 with no skips, including monitor receiver sockets. Eight Angular unit tests and all 64 desktop/mobile browser cases passed. Mobile session selection was visually inspected. Full current-session source parsing reconciled the methodology counts without database writes. CI and live rollout acceptance remain separately recorded in the PR; no production data, services or configuration changed.

## Latest-first public routes — December 6 follow-up

The operator requested 2026/27 first and preselected, followed by a route parameter instead of a public session query. The website now uses `/2026-27`, `/2026-27/voteringar`, `/2025-26/arenden`, and corresponding detail/history/Datastatus routes. `/` temporarily redirects to `/2026-27`; missing current-session data stays unavailable rather than falling back. The session selector lists the current selection first and resets page/history filters when changing the session path. Changing only the path session refetches affected API data.

This supersedes the preceding website default/URL policy. Internal read API query selectors and their compatibility defaults remain unchanged; the website passes its path selection explicitly. Old `?session=2025/26` website URLs redirect to named routes with other filters and fragments retained. Unqualified historic vote-detail URLs stay on 2025/26; unqualified report IDs retain their HD01/HE01 source session. Other unqualified website pages open the latest selection. API and static-asset paths are unaffected. Unsupported named sessions return a 404 and unsupported legacy session query values a 400 on direct HTTP requests.

Canonical/share URLs retain the named session and supported list pagination. Sitemap entries list both sessions, newest first. Search forms use session-scoped paths without JavaScript. This change needs normal reviewed web-image rollout and live redirect/navigation acceptance; it requires no migration, production import, scheduler change or data replay. Production was not changed during implementation.

## P0 replay after PR #43

The unchanged vote check also compares derived document identifiers. Manual replay publishes fresh snapshots; retain prior versions. Follow [current handoff](handoff.md) for both sessions and restore the previously approved scheduler configuration after verification.
