# Current handoff — December 6, 2026

## Production baseline

PR #43 (vote archive filename encoding and document identifiers) and PR #44 (rollout handoff) are merged. Production deployment and the two-session vote replay completed from main `0069cabd0d11bd5da860e53392d618390cbdeb38` on December 6. This is the current operator-confirmed production baseline.

P0 issue [#42](https://github.com/DarkmodeTools/rikskollen.se/issues/42) remains open for the next live correction-rotation observation and normal close-out. Data and title/link acceptance for the archive fix passed; the daily correction pass was not due during this rollout.

## Deployment and recovery evidence

All three checks on commit `0069cab` passed: [build-and-test](https://github.com/DarkmodeTools/rikskollen.se/actions/runs/47667195241), [Playwright](https://github.com/DarkmodeTools/rikskollen.se/actions/runs/47667195227), and [container smoke](https://github.com/DarkmodeTools/rikskollen.se/actions/runs/47667195245).

| Service | Image tag | Image ID |
| --- | --- | --- |
| API | `rikskollen-api:0069cabd0d11bd5da860e53392d618390cbdeb38` | `sha256:6d061dcfad0ca12030c09d1847ceedc2854f33773418bfc0bcc0de1f25149b5e` |
| Worker/scheduler | `rikskollen-worker:0069cabd0d11bd5da860e53392d618390cbdeb38` | `sha256:9f8aecb5246b9cb5fef8e6fa02189fd3cfb0cea9d8299a3da4614a2815cbe080` |
| Web | `rikskollen-web:0069cabd0d11bd5da860e53392d618390cbdeb38` | `sha256:5e4175393b9b1e6cbff678885564b943bebf5fe9162b49b5683cf1c0c151a03c` |

No migration was needed. API, web, database and public HTTPS health checks passed. The repository HTTPS smoke script and live browser checks passed. The existing `10.99.0.1:8092` Compose bind override and saved `compose.staging.yml.1` were preserved.

The pre-rollout bundle on `darkmode01` is `backups/20261206T153433Z-pre-p0-encoding`, SHA-256 `f6409c0e0687a223de00b37f7ebec7183ff467c7027e2ea7b760a1a1a64caf75`. Isolated PostgreSQL 18 restore passed. The backup metadata's `repository_commit` field is blank because the script's Git ownership check was rejected; the pre-change revision was separately captured as web `57157eacf12b84b7acbfc46638dcca8a02c40699` and API/worker `aeb9b99e724a7a42cb909a47cf66d42a89919112`.

## Vote imports and data checks

Previous snapshots were retained. Forced imports completed sequentially with the new worker:

| Session | New snapshot | Events | Choices | Source archive SHA-256 |
| --- | --- | ---: | ---: | --- |
| 2025/26 | `d6d7d520-2689-4e52-a3ca-0db392458ab3` | 798 | 278,502 | `ff9a625f43cb6eb9c8b125dcb3b3d6f715429e9fe550c279314d14f9fe390d37` |
| 2026/27 | `ab26ac5e-dbfe-4e99-b559-6316a98a8d1b` | 18 | 6,282 | `d063680474f8b607396a24c2ed4fe741cf51b90086f8dda89ce9f2c8305e38e8` |

Read-only database checks reconciled the latest completed snapshot hashes, event counts and choice counts. Both had zero control-character IDs and zero old U+0094 IDs; corrected `ö` IDs numbered 49 in 2025/26 and 2 in 2026/27.

The affected [2026/27 vote](https://rikskollen.se/2026-27/votering/b3b9ce2c-aa2a-4c52-847c-362db4c7a6c8) now uses `HE01UFöU1`. Its report title is “Svenskt bidrag till Natos avskräckning och försvar under 2027”; the proposal-point heading and official source links resolve. The public detail shows 349 choices: 310 Ja and 39 Frånvarande.

Browser verification confirmed the current overview's 18/18 votes and 6,282 choices. Historical navigation to `/2025-26` still shows 798/798 votes, 2,415 points, 469/474 reports and the five known source gaps.

## Scheduler and next check

The existing scheduler configuration was restored: `IMPORT_SESSIONS=2025/26,2026/27`, `IMPORT_BATCH_LIMIT=10`. The container started and its initial scheduled pass returned no due jobs.

The scheduler checks every 15 minutes. The latest `refresh-decisions` checks completed at 13:36:52 UTC for 2025/26 and 14:15:00 UTC for 2026/27 on December 6. Because the correction interval is 24 hours, neither correction run was due during rollout. Observe the next eligible pass after December 7 at those times and confirm each session records its own outcome before closing #42. Do not describe correction rotation as live-verified until that pass succeeds.

Other open release gates (off-host recovery, real alert delivery, privacy/analytics, Cloudflare review and final accessibility/release acceptance) remain separate.
