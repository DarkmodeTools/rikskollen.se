# Data sources and methodology

This document records the implemented M1–M3 handling rules, inspected source examples and remaining limitations. Source sample counts are tied to their inspected snapshots; they are not evidence of a deployed server's coverage. M4.0 host acceptance is recorded separately in the [deployment test protocol](m4.0-test-protocol.md).

## Primary sources

| Domain | Riksdag source | Intended use |
| --- | --- | --- |
| Members and assignments | [Ledamöter](https://www.riksdagen.se/sv/dokument-och-lagar/riksdagens-oppna-data/ledamoter/) | Stable person identifiers, current/historical assignments and terms |
| Recorded votes | [Voteringar](https://www.riksdagen.se/sv/dokument-och-lagar/riksdagens-oppna-data/voteringar/) | Vote ID, proposal point, member choice and recorded absence |
| Documents and decisions | [Dokument](https://www.riksdagen.se/sv/dokument-och-lagar/riksdagens-oppna-data/dokument/) | Context for what was proposed and decided |
| Formats and caveats | [API overview](https://www.riksdagen.se/sv/dokument-och-lagar/riksdagens-oppna-data/anvandarstod/om-apiet/), [known deviations](https://www.riksdagen.se/sv/dokument-och-lagar/riksdagens-oppna-data/anvandarstod/avvikelser-i-data/) | Import validation, visible coverage limitations |
| Reuse | [Terms of use](https://www.riksdagen.se/sv/dokument-och-lagar/riksdagens-oppna-data/anvandarstod/anvandningsvillkor/) | Attribution, independence, image rights and personal-data review |

The Riksdag describes voting records from session 1993/94 onward. Availability is not a promise of complete, uniform coverage across all years.

## Meaning of a vote

Riksdag vote data reports “Ja”, “Nej”, “Avstår” or “Frånvarande” for a member in a recorded vote. A committee report can have several proposal points; show all relevant points when explaining the matter's result. The source includes main votes, which may concern the substantive question or the motivation. Many decisions are made by acclamation and do not appear in vote data. Never label a missing vote as an abstention, a vote against, or proof of absence from the chamber. See the Riksdag's [voting guidance](https://www.riksdagen.se/sv/dokument-och-lagar/riksdagens-oppna-data/voteringar/).

**Attendance wording:** until there is a separate, validated attendance source and denominator, show “Recorded as Frånvarande in this vote” (or the source's Swedish equivalent). A count of such records is a count of **vote events**, not days absent or a measure of overall work. Do not infer illness, leave, pairing, or a substitute's role from the value alone.

## Proposed data pipeline

1. Fetch paginated source data for one bounded session; persist source URL, identifiers, fetched time and a checksum/raw snapshot reference for audit and replay.
2. Validate response shape and preserve unknown or changed source values for review; do not silently coerce malformed data.
3. Upsert idempotently by stable Riksdag identifiers. Model each vote and each member's choice separately, linking vote, proposal point, document and person. Keep source values and normalized display values.
4. Reconcile totals and sample records against the Riksdag's own views/datasets; flag incomplete pages, source changes and known deviations.
5. Serve a read-only API and UI that display source links, coverage range and last successful import.
6. Re-fetch a recent overlap window for corrections; retain enough provenance to explain changes.

Before implementing ratios, define eligible members per event and whether substitutes, leave, role changes and incomplete records are included. Display numerator, denominator, time period and excluded events. No aggregate is published until the definition is documented and verified with examples.

## Publication requirements

Credit “Källa: Sveriges riksdag” and state clearly that Rikskollen is independent. If member photos are used, credit “Foto: Sveriges riksdag” and review applicable rights. Review personal-data processing and the [source terms](https://www.riksdagen.se/sv/dokument-och-lagar/riksdagens-oppna-data/anvandarstod/anvandningsvillkor/) before going live. Link each displayed fact to the most specific available primary record.

## M1 member import (2026-09-29)

The serving list at `personlista/?utformat=json` returned `@hits=349` with 349 records in the observed sample. Page parameters `p` and `sz` did not reduce the response. The importer therefore treats the unfiltered result as a roster of stable `intressent_id` values and fetches separate `parti` batches. It requires each batch's `@hits` to match its record count and reconciles every ID and party before a database transaction. The latest completed run is the sole directory snapshot; old records are hidden from this view. The API shows its completed time, expected/imported/current count and source URL. A missing or changed person is unknown until a subsequent complete run; no attendance inference follows from status or assignments.

The worker maps source person and assignment fields, preserves the source's assignment date strings, and records source URL, retrieval time and SHA-256 of each person JSON object. Nested biography attributes can have an empty `intressent_id`; mapping uses the parent person ID in that case. Attribute values are validated but not published in the M1 directory. The import stores a checksum but not the complete raw JSON; correcting a past run requires re-fetching the source, which may have changed. More durable replay and corrections belong in a later milestone.

## M2 recorded votes (2025/26)

The official session ZIP `votering-202526.json.zip` is the import boundary. In the inspected 2026-09-29 archive there were 798 files, each one main-vote event with 349 member-choice rows, totalling 278,502 choices. The tested `voteringlista` `p`/`sz` page parameters repeated the first rows, so this import uses every file in the official session dataset instead of claiming that list pagination works. A new complete run is published only after every archive file passes validation and all row counts reconcile. Runs are versioned; prior completed runs remain available in storage but only the latest complete run is served. The archive and each file have SHA-256 checksums; the raw archive is not stored by the service.

One `votering_id` identifies an event. `punkt` identifies its proposal point within `beteckning`, and the document ID is derived from the archive filename only where it matches a verifiable committee document (`HD01` followed by a committee code). Three numbered events in the inspected archive have no verified committee-report ID and no `datum`. November 18 investigation found titles/dates in their separate vote-detail responses; the bounded correction below preserves both sources. Committee-report links remain unknown. Member choices keep source `intressent_id`, name, party, constituency and exact `rost` value. The IDs can be joined to the member directory where a current profile exists, but historical choices do not require a current member record. A displayed count of `Frånvarande` means that many source rows were marked absent **in that particular recorded vote**. It is not a count of days absent or a measure of overall attendance.

The vote detail links its primary voter record and, where validated, its committee document. The import does not infer the full decision from one main vote: a document can have multiple proposal points and decisions by acclamation do not appear in this vote dataset. UI counts are simple counts of the 349 source choices for the selected event. No percentages, rankings or derived attendance rates are published.

## M3 decision trail: bounded report (2026-09-30)

The first report is `HD01TU8` (`2025/26:TU8`), fetched from [its document status](https://data.riksdagen.se/dokumentstatus/HD01TU8.json). In the inspected response, 15 proposal points are present: five have `beslutstyp=röstning` and a `votering_id`, and ten have `beslutstyp=acklamation` with no vote ID. The document-level `beslutdatumtid` is 2026-02-25. These are source values for this one report, not session totals.

The importer retains all source proposal points, their headings, proposal text converted from presentation HTML to plain text, decision type, winning proposal label where present and exact source vote ID. It records a SHA-256 of the response, the source URL and import time in a versioned single-report snapshot. The raw JSON is not retained; a checksum alone cannot reproduce an old response after the upstream source changes. A transaction publishes only a complete report. The API serves its latest completed version.

An M3 vote link inside Rikskollen requires a match on document ID, proposal point **and** vote ID in the latest completed M2 session snapshot. If the vote dataset is not imported or a record does not match, the source link remains available but no local vote link is asserted. `Acklamation` means the source marks that point as decided by acclamation; a missing vote ID with another decision type remains unknown. The UI does not infer the final wording of a law, a member's intent, general attendance or an aggregate from these values. Other reports are outside the first demonstrated import; no claim of 2025/26 decision coverage is made.

### Source-shape review (2026-10-11)

[CU21 document status](https://data.riksdagen.se/dokumentstatus/HD01CU21.json) contains three points. Point 2 has `beslutstyp=acklamation` and vote ID `62FBD172-047F-402B-B878-F5BA1A07005B`; the source vote caption identifies a vote on the motivation. Those fields are compatible: the decision method and a linked vote describe different aspects of the point. The importer preserves both, validates the UUID and does not relabel the decision as `röstning`. Local links still require document, point and vote ID to match. Decision-method summaries continue to count the source method, independently of the presence of a vote ID.

[FiU10 document status](https://data.riksdagen.se/dokumentstatus/HD01FiU10.json) has no `dokutskottsforslag` section in the inspected response. Its source summary describes notification of a compilation of budget decisions. The [separate proposal endpoint](https://data.riksdagen.se/utskottsforslag/HD01FiU10.json) also provides no structured proposal points. The current point-based importer does not derive points from the report HTML or publish an empty snapshot. It records a failed attempt with an explicit unavailable-points error, preserves previous completed versions, and leaves this document in the catalog denominator. Missing points are unknown, not evidence of zero decisions or acclamation. Representing compilation-only documents requires a separately defined coverage/state contract; this fix does not pretend to resolve that limitation.

Reduced fixtures identify the source URL, observation date and full-response SHA-256 in `apps/worker/src/clients/fixtures`. Raw responses were inspected read-only; no live database import formed part of implementation verification.

The following [source-availability slice](source-availability.md) supersedes the failed-attempt handling for validated missing/empty points: it records an explicit unavailable observation and a successful source check with no published snapshot. Malformed replies still fail. Catalog coverage retains the report; absence is never turned into zero decisions. Earlier failed attempts are not rewritten.

## M3 vote-linked import coverage

The bounded batch's candidate set comes from distinct, non-null committee report IDs in the **latest completed 2025/26 M2 vote snapshot**. The batch validates every candidate ID before fetching, imports at most 25 missing reports per invocation, and stops at the first source/mapping failure. Each successful report is a separate atomic versioned import; rerunning skips completed IDs. The snapshot's source URL and run ID identify the provenance of the candidate set. Report JSON may change between runs, and historical response bytes are not stored.

The `/arenden` coverage count has numerator = distinct candidate report IDs with at least one completed M3 report import; denominator = distinct non-null report IDs referenced by vote events in the latest completed M2 session snapshot; period = 2025/26. The API also reports how many M2 vote **events** lack a verified report ID; these events are excluded from the denominator. Reports decided wholly without a recorded vote are absent from the M2-derived candidate set and cannot be counted in either side of this fraction. The count describes data linkage, not the share of parliamentary decisions recorded, and is not a member performance measure. With the first TU8 example alone, the fraction cannot be presented as complete 2025/26 coverage.

Worked integration fixture: one imported M2 vote references `HD01TU8` point 1 and vote ID `32518106-3c98-46ad-9271-fa4c5b1fca5e`, matching the [TU8 source document status](https://data.riksdagen.se/dokumentstatus/HD01TU8.json). With that single report imported, the fixture has numerator 1 and denominator 1; its second proposal point is marked `acklamation` and has no vote ID. The 1/1 is a fixture result for a one-report candidate set, never a claim about the real session.

## M3 decided-report catalog (2026-09-30)

The source list is [dokumentlista for decided 2025/26 committee reports](https://data.riksdagen.se/dokumentlista/?a=s&doktyp=bet&rm=2025/26&beslutad=1&utformat=json&sort=datum&sortorder=asc&p=1). In the inspected response, it reported 474 records over 24 pages (20 per page except the last). Fetching all pages with the explicit `sort=datum&sortorder=asc` returned 474 distinct document IDs. Fetches without an explicit sort repeated an ID across pages in the inspected sample. The importer therefore rejects missing/duplicated IDs, a changed total/page count, unexpected source filters or a broken next-page link. It publishes only a fully reconciled, versioned list. A per-page URL, SHA-256 and row count are stored, plus a hash of the ordered page hashes; the complete raw responses are not retained.

The catalog includes reports marked `beslutad=1` in the Riksdag's list, whether or not they appear in the M2 vote dataset. It does **not** represent every matter before the Riksdag or reports that have not been marked decided. Its `datum` is retained as a source date, not relabeled as a decision date. A report status is imported separately and may fail validation; such a document remains in the catalog denominator but not the status-import numerator.

The catalog coverage numerator is the number of unique catalog document IDs with a completed M3 status import; denominator is the number of document IDs in the latest complete decided-report catalog for 2025/26; exclusions are reports not marked decided or outside this session. If an M2 vote snapshot exists, a separate count shows catalog reports with at least one matching M2 vote event by document ID. **No vote event for a report** does not imply that every proposal point was decided without a vote or that its members were absent. Worked integration fixture: a two-report catalog contains the [TU8 report](https://data.riksdagen.se/dokumentstatus/HD01TU8.json) and one synthetic report with no vote event; one report status is imported and one M2 event references TU8. The fixture returns 1/2 status coverage and one report with a recorded vote. These are fixture counts, not 2025/26 totals.

## M3 decision method summary (2025/26)

The `/arenden` summary groups the **source's `beslutstyp` on proposal points**, using only the latest completed status version for each report in the latest complete 2025/26 decided-report catalog. Its denominator is the count of proposal points in those imported report statuses. Its numerators are the counts whose trimmed, case-insensitive source value is `röstning` or `acklamation`, plus separate counts for other nonempty values and missing/empty values. The API also exposes the exact source values and their counts. These groups add up to the proposal-point denominator. This is a count of source-labeled points, not a count of M2 vote events or member choices; a `röstning` point does not require a matching local M2 vote to be included.

The period is the catalog session 2025/26. The view states how many of the catalog's decided reports have imported status and excludes the remaining reports' **unknown number of points** from the method denominator. Reports outside the latest catalog (including reports not marked decided) and earlier status versions are excluded. Reimporting a corrected report replaces its earlier points in the summary. The catalog and status records retain source URLs, hashes and completed times; old raw JSON is not stored, so historical source bytes cannot be reconstructed from a hash. No share of *all* parliamentary decisions is inferred while status coverage is incomplete, and no attendance claim follows from these methods.

Source-linked worked example: [2025/26:TU8 status](https://data.riksdagen.se/dokumentstatus/HD01TU8.json) had 15 points in the inspected response, with 5 labeled `röstning` and 10 `acklamation` (5 + 10 = 15). These numbers describe **TU8 alone**. The integration fixture uses a two-report catalog, imports two TU8-like points and excludes the second report's unknown points: 1 `röstning` + 1 `acklamation` = 2 imported points, with 1 of 2 report statuses available. Its correction check changes the latest two points to 1 `acklamation` + 1 `annat`, without counting the old version.

## M3 member vote-choice summary (2025/26)

The member history counts exact source `rost` values in the latest completed 2025/26 vote snapshot, selected by `intressent_id`. Each numerator is the number of that person's rows with the displayed value; the denominator is **all source rows for that person ID in that snapshot**, including `Frånvarande`, unexpected source values, events about a motivation, and rows without a date or verified report ID. Each row identifies one vote event, not a day, a unique report or a unique proposal point. Several events can concern the same point. The UI shows the session, source archive, completed import time and these exclusions next to the counts.

Events without a row for that person are excluded from the denominator and counted separately as missing source records. The service does not infer whether that person was eligible, serving, on leave, replaced by a substitute, or absent. Historical votes are selected by the source ID, not today's party or assignment. Decisions without recorded votes and events outside the snapshot/session are also excluded. No participation percentage, attendance rate, ranking or cross-member comparison is published. An empty row set means no records for this ID in this snapshot; no completed snapshot is reported separately as unavailable.

The choice filter is an exact match on the source value. It changes the paginated event list and its matching total, while the summary still counts all of the person's rows. Unknown source strings stay visible and can be filtered; they are not coerced to one of the four familiar choices. A correction replaces the old snapshot throughout the list and summary; staged imports remain hidden. The API returns the run ID so a consumer can identify the snapshot.

Worked source example, inspected 2026-09-30: the [official 2025/26 ZIP](https://data.riksdagen.se/dataset/votering/votering-202526.json.zip), SHA-256 `27e8f52a35f791d6bcc04f9744f7ab297a97c013dba8e27297cd2d1a0caad2df`, contained 798 events. Person ID `0499755198526` had 798 rows: `Ja` 294 + `Nej` 293 + `Avstår` 95 + `Frånvarande` 116 = 798. Three rows lacked a date and remained included; zero events lacked that ID. The [AU10 point 13 event](https://data.riksdagen.se/votering/24315a72-da70-49d3-9498-f15c5504f256) contains a `Ja` row for this ID on 2026-03-04. These are source-record counts in that inspected archive, not a general attendance assessment or a guarantee that a future archive is unchanged. Raw archive bytes are not retained by the service.

The synthetic integration fixture has seven events, six rows for the selected ID, one missing ID and one missing date. Its counts are `Ja` 2, `Nej` 1, `Avstår` 1, `Frånvarande` 1 and an unexpected `Källvärde` 1 (sum 6). Selecting `Ja` yields two matching events across two one-row pages, with the same six-row summary on both pages. A corrected snapshot produces just one `Nej` row for the ID; the previous counts and a pending import are excluded.

### M4.2 chart presentation

The member profile visualizes the existing exact choice counts as horizontal bars: each width is `choice count / recordedEvents × 100` on a shared zero-to-total scale. Exact counts, total and session appear beside the visualization. The chart stays scoped to all person rows in the snapshot when the history list is filtered; unknown values remain separate and a zero-row snapshot has no bars. This introduces no participation/attendance percentage or new denominator. See the source-linked example above and [design review](m4.2-design-review.md).

### M4.2 readable vote context and event chart

Vote list, detail and member-history responses add optional context without changing event IDs, ordering, filters or totals. A page is enriched in one bounded database query; no live-source calls or imports occur in a read request. Report titles come from the latest completed report status for the event's document ID and session, falling back to the latest completed catalog for that session. Pending snapshots stay hidden. Catalog-only titles do not imply imported proposal text or a local decision trail.

A point heading is shown only when document ID, proposal-point number and source vote ID all match in that latest completed status. A correction can therefore remove a previously matched heading. Missing context stays null; the UI says “Votering utan importerad rubrik” rather than inferring a topic from the document code. Document references remain visible as secondary text. Context includes separate source URLs and import times for the report title and matched point. The [TU8 source example](https://data.riksdagen.se/dokumentstatus/HD01TU8.json) above identifies the report title and proposal-point/vote relationship; current stored versions, not this historical example, drive the UI.

The single-vote chart visualizes the existing exact choice counts. Width = `choice count / total imported choice rows for this vote × 100`; exact counts, total and session are printed. Zero rows show an explicit empty message. Unexpected and empty source values remain distinct. It is not a participation/attendance rate, an inferred winning proposal, or the full decision on a report. The current vote-detail fixture demonstrates 1 Ja + 1 Frånvarande = 2 rows; those are synthetic test counts, not a parliamentary result.

### M4.3 import status and operational history

`/datastatus` and `/api/data-status` expose published member, vote and decided-report catalog coverage plus latest report-status coverage within that catalog. Each diagram compares actual imported records with the identified source selection, never all parliamentary activity. Report corrections replace earlier versions; pending statuses and other sessions are excluded. The report card shows oldest/newest completed status times separately, because a newly imported report does not refresh all statuses. Import times are retrieval/publication evidence, not the source's last-change time.

Worker attempts are logged separately from completed snapshots before fetches. Failure does not replace a previously published snapshot; successful reports in an interrupted batch remain published. Null planned counts and unfinished attempts remain unknown. Technical exception text is not public. Attempt history begins with this migration and cannot recover old failures. Counts, units, failure behaviour and a source-linked fixture example are documented in [the import status contract](import-status.md).

## Scheduled checks and publication freshness

Opt-in M4.3 scheduling covers the existing 2025/26 sources. Operational check times and starts are distinct from publication timestamps: unchanged vote files or decision-status payloads keep the existing snapshot and record a successful unchanged attempt. Decision correction selection combines the last 30 UTC source dates with a bounded older-report rotation; no missing status is inferred from vote rows. See [selection, intervals and evidence limitations](scheduled-imports.md).

## Homepage overview (2025/26)

`/api/overview` reads a single repeatable-read, read-only database view. No request imports or fetches live Riksdag data. The root homepage is an overview; the member directory is `/ledamoter`. Legacy root `q`/`page` URLs retain their query parameters when routed to that directory.

**Recorded voting events:** count each event once in the latest completed official 2025/26 vote-archive run, reconciled against its expected file/event count. The denominator is that archive's expected events, not all parliamentary decisions or eligible member-days. Motivation votes, undated events and events without verified report context remain included. No member participation percentage is derived. The [official archive](https://data.riksdagen.se/dataset/votering/votering-202526.json.zip) inspected for M2 had 798 events; 798/798 describes that source snapshot, not all decisions made by the Riksdag. See its provenance and correction boundaries above.

**Decision methods:** reuse the source's proposal-point method groups described in M3. Select the latest completed report version within 2025/26 first, then intersect with the latest completed decided-report catalog for that session. Numerator per group = imported point rows with trimmed/case-insensitive source values `röstning`, `acklamation`, other nonempty values or empty/unknown values. Denominator = all imported points in those selected versions. Display all four counts, their sum and imported/source report counts. Exclude pending/old versions, other sessions, reports outside the catalog and the unknown points of unimported catalog reports. Keep original source values inspectable when other values occur.

Source-linked worked example: the inspected [TU8 document status](https://data.riksdagen.se/dokumentstatus/HD01TU8.json) contains 15 points, five labeled röstning and ten acklamation: 5 + 10 + 0 + 0 = 15. That is TU8 alone, not a live session aggregate. Synthetic integration fixture: six catalog reports, five imported, one excluded report with unknown point count; latest versions contain 1 röstning + 3 acklamation + 2 other + 2 unknown = 8 points. A prior TU8 version, pending import, later other-session version and out-of-catalog report do not contribute. Correcting a report replaces its earlier contribution.

Latest unavailable source checks are counted separately for reports in the current catalog. This overlaps published report coverage when older details are retained. Do not add this count to excluded reports or subtract it again from coverage. In the fixture, two unavailable checks overlap five imported reports because one report retains published details; only one report lacks any published details.

**Dated discovery:** show at most three imported, in-catalog reports in the same selection, ordered by source decision date descending and document ID as deterministic tie-breaker. Only valid ISO calendar dates are eligible; null/malformed dates are counted separately and not guessed from catalog source dates or import times. This is the latest dated material in the imported 2025/26 selection, not a current-news/calendar feed. Each card links both its local trail and exact document-status source. A newly imported old report does not become recent merely because it was imported now.

Publication timestamps identify completed snapshots, not source modification or last successful check times. The catalogue and latest report-publication timestamps remain separately labeled. The absence of a completed source import is represented as unknown/null, while a completed catalog with no report details has known zero imported reports but an unknown total number of source points. A failed API read is shown as an error with retry, never empty/zero success.

## Supplemental vote metadata — November 18 correction

The vote archive has no title field. For the three inspected undated events, exact `/votering/{id}/json` responses supply titles and dates in `votering.dokument`; these are not missing upstream. [Investigation, source links, validation and rollout contract](import-navigation-triage.md) document the bounded enrichment. Original archive dates remain unchanged. Display and ordering use archive date first, verified detail date second; member-history unknown-date counts use that same rule. The event/choice denominator and committee-report linkage remain unchanged. Prior worked examples describing three undated archive rows remain true of the archive, not of all available source endpoints.

## 2026/27 extension — inspected December 6, 2026

The same bounded methods now support explicit 2025/26 and 2026/27 selections. A session is a parliamentary riksmöte, not a government term; no government-membership or political assessment is inferred. The serving-member directory remains the latest roster, not a historical roster for a selected session. Member vote counts follow source person IDs and the selected archive; current profile availability does not establish historical eligibility.

A read-only parse of the complete [2026/27 vote archive](https://data.riksdagen.se/dataset/votering/votering-202627.json.zip) reconciled **18 events and 6,282 choices** (18 × 349). The sorted [decided-report catalog](https://data.riksdagen.se/dokumentlista/?a=s&doktyp=bet&rm=2026/27&beslutad=1&utformat=json&sort=datum&sortorder=asc&p=1) reconciled **48 distinct reports across three pages**. The first report, [2026/27:NU8](https://data.riksdagen.se/dokumentstatus/HE01NU8.json), parsed with one proposal point. These are source observations at 2026-12-06T13:57:28Z, not production coverage or a permanent denominator. No production import was performed.

Archive SHA-256: `d063680474f8b607396a24c2ed4fe741cf51b90086f8dda89ce9f2c8305e38e8`; ordered catalog-page hash: `c554ec03b92abfbbea66c1915320061239a7b4271e8aeee1d994264f4528b0d9`; NU8 response hash: `99aea64da9773547bfa8ded2b9e6e37c4f1959addd68f67460a47d520681ef8b`. Hashes are audit identifiers, not retained raw source bytes.

Existing numerator/denominator/exclusion definitions apply independently per session. No cross-session total, political ranking or new absence/attendance metric is introduced. A new session without a complete snapshot is unavailable; it is not silently replaced by the historical session. Historical query defaults remain 2025/26 to preserve existing links; choose 2026/27 explicitly in the session selector or query.

## ZIP filename encoding correction — December 6

PR #43 decodes legacy unflagged ZIP filenames using ZIP CP437 semantics; JSON payloads remain strict UTF-8. Both official archives passed (816 events, 284784 choices, 51 affected filenames). No denominator or source identifier semantics change. Corrected snapshots require production replay; see [evidence](import-navigation-triage.md) and [handoff](handoff.md).
