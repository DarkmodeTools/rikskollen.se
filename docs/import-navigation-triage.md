# Import, navigation and transparency correction slices — 2026-11-18

These slices precede the next production release. No deployment, source import, host configuration change or production database write is authorized by implementation alone.

## 1. Votation title/date investigation

**Confirmed cause for the three undated archive events:** the archive is a thinner source than `/votering/{id}/json`. It contains `dokvotering.votering[]` with `datum: null` and no title. The richer response contains `votering.dokument` with an exact `sourceid`, session, designation, point, title and date. There is no nested document to extract from an archive row. This is not evidence of missing upstream title/date data.

Inspected read-only on November 18: the latest production vote snapshot has exactly three null dates and null committee-report IDs. All three matched the following richer source records:

| Vote ID | Detail source date | Source designation |
| --- | --- | --- |
| [80c0be09-4795-45d8-a51e-5ca1f8d751da](https://data.riksdagen.se/votering/80c0be09-4795-45d8-a51e-5ca1f8d751da/json) | 2026-03-11 | 0311-1 |
| [e8fb66ff-62fc-4999-9745-fdb0009adcd5](https://data.riksdagen.se/votering/e8fb66ff-62fc-4999-9745-fdb0009adcd5/json) | 2026-06-04 | 0604-1 |
| [ca4ce393-fb64-4b3f-b78c-f77a6ad02228](https://data.riksdagen.se/votering/ca4ce393-fb64-4b3f-b78c-f77a6ad02228/json) | 2025-10-21 | 1021-1 |

Event-only detail responses and an archive-event projection are retained under `apps/worker/src/clients/fixtures/vote-*`. The manifest records observation date, source archive URL and hashes. No actual person/choice rows are committed. Regression tests combine real event fields with synthetic 349-row choices. The previous description of these as ceremonial records was unsupported and is withdrawn.

### Correction contract

- Keep original archive `vote_date`, file and hash unchanged. Add nullable `detail_title`, `detail_date`, URL, response hash and retrieval time via additive migration 0009.
- During a vote import/check, fetch details sequentially only for records without a date or verified committee-report ID. At most 20 candidates; a larger set fails for review. Each request has a 30-second limit and 256 KiB streamed response bound.
- Require matching vote UUID, session, designation and proposal point, vote document type, a nonempty title and valid midnight ISO date. Identity errors, conflicting dates, malformed responses and fetch failures fail the attempt; no guessed metadata or partial completed snapshot is published.
- Unchanged detection compares archive-file hashes AND detail-response hashes. A metadata correction publishes a new full version; previous completed versions remain intact. A successful unchanged check does not relabel the previous retrieval/publication time.
- Reads never fetch upstream. Titles prefer exact vote metadata, then matched point/report context. Display/order uses archive date, falling back to verified detail date; unknown dates sort last. Member-history unknown-date counts use the same fallback. Counts of votes/choices and committee-report linkage are unchanged.
- The detail document IDs are vote documents, not verified committee-report IDs. Do not store them as `document_id` or manufacture local report trails.

### HTML entities

The previously deployed correction already decodes proposal HTML once during ingestion, with named, numeric and double-encoding regression coverage. CU21 was replayed and checked successfully on November 15. Do not decode again in Angular. Other affected stored reports, if identified, need a reviewed bounded replay; unchanged-source checks intentionally retain previous stored text. No mass rewrite is included here.

## 2. Scroll behavior

New list/detail links and pagination start at the top. Browser Back and Forward restore each history entry's stored position. URL fragments continue to scroll/focus their target, including direct fragment reloads. No browser storage or visitor identifier is introduced.

Angular's immediate restoration can clamp a position to a short loading shell. The navigation scroller waits for application stability and the next browser frame before applying the router's saved position. New navigations invalidate older pending restoration; wheel/touch interaction cancels it. Initial fragment loads prioritize the explicit anchor. See [Angular scrolling options](https://angular.dev/api/router/InMemoryScrollingOptions).

## 3. Licence and privacy

The operator chose AGPL-3.0 on November 18. `LICENSE` contains the official version-3 text; this project uses `AGPL-3.0-only`, without the optional “or later” grant. The footer's repository link and `/om` provide source access. Third-party licences and Riksdag data terms remain separate. Privacy evidence, proposed retention/access policy and unresolved account-level checks are in [privacy operations](privacy-operations.md).

## Release acceptance (not performed by implementation)

1. Review CI/database, browser and source-fixture evidence; approve merge and release separately.
2. Preserve dm01's modified Compose bind/untracked copy. Update its Git remote to DarkmodeTools as part of the approved rollout. Back up and verify isolated restore; retain rollback images.
3. Apply additive migration 0009 before starting matching API/web/worker images. The new readiness check requires the column. Old application images can use the additive schema; leave the added columns intact on rollback.
4. An approved vote archive check/reimport is needed to publish metadata for existing events. The next scheduled check will also detect absent detail hashes and publish a new version. Do not restart the updated scheduler before approving that data write. Reconcile 798 events/278,502 choices against the actually fetched source; if newer source totals differ, investigate rather than force these historical numbers.
5. Verify all three exact IDs, source titles/dates and detail provenance over HTTPS. Compare list, detail and member history; source null dates stay available, unknown report linkage remains unknown, no count changes are implied by metadata.
6. Verify homepage/legacy directory links and DarkmodeTools links from merged #33/#34, desktop/mobile scroll/Back/Forward/fragment behavior, healthy Datastatus and scheduler.
7. Verify API logs omit request paths/search/IP/header values. Review Cloudflare and shared proxy settings before claiming privacy acceptance. Do not remove old logs or alter shared host logging without separate approval.

Production acceptance remains NOT RUN. Privacy account-level verification is an explicit release blocker until evidence is supplied; implementing these slices does not certify v1.0.


## December 6 — P0 identifier integrity investigation (#42)

Operator confirms PR #41 is deployed. Release remains blocked on data integrity. Vote `b3b9ce2c-aa2a-4c52-847c-362db4c7a6c8` links to `HE01UF%C2%94U1` rather than `HE01UF%C3%B6U1`; the latter authoritative document exists and has a title.

Static code findings (not yet raw archive or database verification):

- `clients/vote-dataset.ts`: `fflate.unzipSync` supplies filenames; JSON contents use fatal UTF-8 decoding independently. `parseVoteFile` derives document ID from filename and validates only prefix plus first committee letter. U+0094 later in the ID passes. Byte 0x94 represents ö in CP437/CP850; inspect central/local ZIP filename bytes, UTF-8 flag and Unicode path extra field before choosing a decoder. Do not globally replace control characters.
- `clients/decision-status.ts` and `report-catalog.ts`: full report ID schema already accepts Swedish letters and rejects controls; compare source IDs and designations against archive and vote detail. HTTP text decoding is non-fatal here and in shared HTTP helper; audit separately.
- `vote-context.ts`: case-insensitive, session-scoped joins cannot match corrupted IDs, explaining missing report title if catalog/status exists. Verify actual rows independently.
- `sync-votes.ts`: detail enrichment selects only missing dates or null document IDs; malformed non-null IDs with dates bypass it. `vote-detail.ts` validates UUID/session/designation/point but does not currently extract dok_id. The unchanged shortcut compares filenames/content/detail hashes, not derived identifiers; a parser-only repair may require forced reimport or derived-field comparison.

Next: capture official archives for both sessions and inspect raw filename bytes/flags, compare JSON designation and authoritative detail dok_id, reproduce with a byte-level fixture, establish canonical identifier policy and reject unexplained mismatches. Audit existing snapshots read-only, then publish corrected snapshots without rewriting historical provenance. Verify counts, links, titles, scheduler and correction rotation. No production changes or tests executed in this investigation pass.


### Official archive evidence — 2026-12-06

[Successful diagnostic run 47663457200](https://github.com/DarkmodeTools/rikskollen.se/actions/runs/47663457200/job/146126007589), commit 062c425. Parsed job log summary below (non-ASCII entries only). Legacy byte 0x94 decodes as ö in CP437 and CP850 and U+0094 in Latin-1. This matches the reported malformed URL. CP437 is the ZIP default for unflagged legacy filenames; observed bytes do not distinguish CP437 from CP850 where mappings agree. Production row audit and importer-level regression remain pending.

```json
[
  {
    "header": {
      "archive": "/home/runner/work/_temp/votering-202526.zip",
      "entries": 798,
      "sha256": "ff9a625f43cb6eb9c8b125dcb3b3d6f715429e9fe550c279314d14f9fe390d37"
    },
    "count": 49,
    "flags": [
      "0x0"
    ],
    "bytes": [
      "94"
    ],
    "allMatch": true,
    "extra": 0,
    "example": {
      "raw_hex": "48443031469455312d342d33413834433135442d463443432d344142392d383632342d3944424132373834394334312e6a736f6e",
      "flags": "0x0",
      "utf8_flag": false,
      "utf8": null,
      "cp437": "HD01FöU1-4-3A84C15D-F4CC-4AB9-8624-9DBA27849C41.json",
      "cp850": "HD01FöU1-4-3A84C15D-F4CC-4AB9-8624-9DBA27849C41.json",
      "latin1": "HD01FU1-4-3A84C15D-F4CC-4AB9-8624-9DBA27849C41.json",
      "local_flags": "0x0",
      "local_name_matches": true,
      "unicode_paths": []
    }
  },
  {
    "header": {
      "archive": "/home/runner/work/_temp/votering-202627.zip",
      "entries": 18,
      "sha256": "d063680474f8b607396a24c2ed4fe741cf51b90086f8dda89ce9f2c8305e38e8"
    },
    "count": 2,
    "flags": [
      "0x0"
    ],
    "bytes": [
      "94"
    ],
    "allMatch": true,
    "extra": 0,
    "example": {
      "raw_hex": "4845303155469455312d322d42334239434532432d414132412d344335322d383437432d3336324442344337413643382e6a736f6e",
      "flags": "0x0",
      "utf8_flag": false,
      "utf8": null,
      "cp437": "HE01UFöU1-2-B3B9CE2C-AA2A-4C52-847C-362DB4C7A6C8.json",
      "cp850": "HE01UFöU1-2-B3B9CE2C-AA2A-4C52-847C-362DB4C7A6C8.json",
      "latin1": "HE01UFU1-2-B3B9CE2C-AA2A-4C52-847C-362DB4C7A6C8.json",
      "local_flags": "0x0",
      "local_name_matches": true,
      "unicode_paths": []
    }
  }
]
```


### Corrected parser acceptance — 2026-12-06

Runs [47665756705](https://github.com/DarkmodeTools/rikskollen.se/actions/runs/47665756705) and [47665752749](https://github.com/DarkmodeTools/rikskollen.se/actions/runs/47665752749), commit bc83e0c, both passed with matching original archive hashes. 2025/26: 798 events, 278502 choices, 49 corrected non-ASCII identifiers. 2026/27: 18 events, 6282 choices, 2 corrected identifiers. Reported vote b3b9ce2c-aa2a-4c52-847c-362db4c7a6c8 parses as HE01UFöU1. Verify and Frontend E2E passed; staging was still running at observation. This is read-only parser acceptance, not production database or title-join acceptance. Before rollout, verify staging, back up database, coordinate scheduler, deploy approved revision, force fresh vote snapshots for both sessions, reconcile counts and metadata joins, verify original public URL/title and correction rotation. Preserve prior snapshots and record rollback procedure before production changes.


### Production rollout checklist (operator approval required)

1. Record deployed revision, latest completed vote snapshot IDs/counts per session, and take a verified database backup. Record scheduler configuration; prevent overlapping imports during rollout.
2. Deploy the approved merged revision using the existing deployment procedure. In the deployed worker environment (with its existing database configuration), run the following commands sequentially from the workspace root, or their equivalent inside the worker container:

```sh
RIKSDAG_SESSION=2025/26 pnpm --filter @rikskollen/worker sync:votes
RIKSDAG_SESSION=2026/27 pnpm --filter @rikskollen/worker sync:votes
```

The CLI defaults to forced import (onlyChanged=false); it creates new completed snapshots, not in-place rewrites. Do not delete previous snapshots. Compare counts to current official archives, not hard-coded December counts. Verify no control characters in active document IDs, all affected IDs match source, and catalog/decision joins and titles resolve in each session. Verify original vote URL, historical navigation, and correction rotation. Resume scheduler and verify subsequent runs.

Rollback: stop overlapping imports, restore previous application revision and use the verified pre-rollout database backup if snapshot selection must be reverted. Database restoration may discard subsequent writes; coordinate downtime and assess intervening changes before restoring. Do not manually delete completed runs without a separately reviewed recovery plan. Exact host/container commands and backup availability require operator confirmation. Keep #42 open until live acceptance.

### Post-merge handoff

PR #43 merged. Staging also passed at bc83e0c. Use the actual Compose worker commands and approval gates in [current handoff](handoff.md). Production acceptance remains pending.


### Production acceptance — 2026-12-06

PR #43 was deployed from main commit `0069cabd0d11bd5da860e53392d618390cbdeb38` after build-and-test, Playwright and container-smoke checks passed. No migration was required. The host Compose bind override and saved copy were preserved. The repository HTTPS smoke script, health endpoints and live browser checks passed.

A pre-rollout database bundle `backups/20261206T153433Z-pre-p0-encoding` was restored successfully in isolated PostgreSQL 18. Dump SHA-256: `f6409c0e0687a223de00b37f7ebec7183ff467c7027e2ea7b760a1a1a64caf75`. The backup script left its repository_commit field blank after Git's safe-directory check failed; the deployed pre-change image revisions were recorded separately in [the current handoff](handoff.md).

Forced imports retained their previous completed snapshots and published:

| Session | New snapshot | Events | Choices | Source hash |
| --- | --- | ---: | ---: | --- |
| 2025/26 | `d6d7d520-2689-4e52-a3ca-0db392458ab3` | 798 | 278,502 | `ff9a625f43cb6eb9c8b125dcb3b3d6f715429e9fe550c279314d14f9fe390d37` |
| 2026/27 | `ab26ac5e-dbfe-4e99-b559-6316a98a8d1b` | 18 | 6,282 | `d063680474f8b607396a24c2ed4fe741cf51b90086f8dda89ce9f2c8305e38e8` |

Read-only queries reconciled each latest completed snapshot with its archive hash, event count and stored choice count. Neither snapshot has a control-character document ID or the former U+0094 byte-decoding result. The corrected identifier counts are 49 and 2. The affected [2026/27 vote](https://rikskollen.se/2026-27/votering/b3b9ce2c-aa2a-4c52-847c-362db4c7a6c8) now uses `HE01UFöU1`, resolves its report title “Svenskt bidrag till Natos avskräckning och försvar under 2027” and proposal-point heading, and links to the official vote and document-status sources. The live detail page shows all 349 choices.

The browser confirmed the current-session overview and vote detail, plus historical `/2025-26` navigation with 798 votes, 2,415 points, 469/474 report details and five known gaps. Public health and the repository HTTPS smoke script passed.

The previous scheduler configuration was restored (`IMPORT_SESSIONS=2025/26,2026/27`, `IMPORT_BATCH_LIMIT=10`). Its initial pass reported no due jobs. The daily correction interval is 24 hours; latest checks finished on December 6 at 13:36:52 UTC (2025/26) and 14:15:00 UTC (2026/27). A live correction-rotation pass was therefore **not due or observed in this rollout window**. The scheduler's 15-minute tick should observe eligible work after the corresponding December 7 times. Keep #42 open until independent per-session outcomes are verified and normal close-out is complete.
