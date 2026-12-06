# Current handoff — December 6, 2026

## Baseline and next action

PR #43 merged (3453b594f33d24996f3192c668825b203945b9eb). Last operator-confirmed production revision is PR #41; do not infer deployment from merge. P0 [#42](https://github.com/DarkmodeTools/rikskollen.se/issues/42) remains open. Next task is controlled production deployment and reimport, not another feature. Use local SSH-capable execution with operator approval; no remote host access was established in the preceding session.

## Evidence

Both official archives passed the corrected parser at bc83e0c ([CI evidence](https://github.com/DarkmodeTools/rikskollen.se/actions/runs/47665756705)): 798/278502/49 and 18/6282/2 events/choices/affected filenames respectively. All four CI workflows passed at that revision. ZIP legacy byte 0x94 decodes as ö under CP437; yauzl replaces the previous production ZIP reader. JSON remains strict UTF-8. The example vote b3b9ce2c-aa2a-4c52-847c-362db4c7a6c8 now parses as HE01UFöU1. No production database/title acceptance yet.

## Operator sequence

- Read [deployment](deployment.md), [backup and restore](backup-restore.md), [scheduled imports](scheduled-imports.md), and [P0 evidence](import-navigation-triage.md).
- On the existing host checkout, inspect git status, current image IDs, Compose project/overrides, disk, active scheduler/monitor and per-session coverage. Preserve exact host configuration; do not print secrets. Verify merged revision CI before deployment.
- Obtain approval before stopping services or writing production. Quiesce imports, capture completed snapshot IDs/counts/hashes, take backup and verify isolated restore using existing scripts. Preserve previous images.
- Build approved revision and deploy using existing Compose configuration; apply migrations per runbook. Verify readiness. No schema change is expected for #43.
- Using the existing dc function with the correct image tag, run sequentially:

```sh
dc run --rm -e RIKSDAG_SESSION=2025/26 worker dist/sync-votes.js
dc run --rm -e RIKSDAG_SESSION=2026/27 worker dist/sync-votes.js
```

- Stop on failure. Reconcile latest completed snapshots against actual source hashes/counts; 349 choices per event, no control characters in active IDs, preserve previous snapshots. Check session-scoped report joins and original public vote title/link. If metadata still missing, investigate catalog/status coverage independently; do not assume parser repair guarantees title restoration.
- Restore previously approved scheduler/monitor configuration and observe correction rotation and independent session histories. Do not enable new services implicitly. Run public smoke and browser checks. Record exact revision, image IDs, backup evidence, run IDs, counts, URL/title and remaining failures. Close #42 only after live acceptance. Rollback per recovery runbook; prefer isolated replacement database and explicit cutover if needed, never destructive snapshot deletion.

Other release gates (off-host recovery, alerts, privacy/analytics, Cloudflare review, accessibility and final release acceptance) remain open as applicable; see roadmap. No production actions were performed by this documentation handoff.
