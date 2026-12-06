import { readFile } from 'node:fs/promises';
import { readVoteArchive, parseVoteFile } from './clients/vote-dataset';
import { importSession } from './lib/session';

async function main() {
  const path = process.argv[2];
  if (!path) throw new Error('Archive path required');
  const archive = await readVoteArchive(await readFile(path));
  const ids = new Set<string>();
  const affected = [];
  let choices = 0;
  for (const name of archive.names) {
    const parsed = parseVoteFile(name, archive.files[name], 'official archive');
    const { event } = parsed;
    if (ids.has(event.voteId)) throw new Error('Duplicate vote ID');
    ids.add(event.voteId);
    choices += parsed.choices.length;
    if (/[^\x00-\x7f]/u.test(name)) {
      if (!event.documentId) throw new Error('Missing non-ASCII document ID');
      affected.push({ filename: name, voteId: event.voteId, documentId: event.documentId });
    }
    if (event.voteId === 'b3b9ce2c-aa2a-4c52-847c-362db4c7a6c8' && event.documentId !== 'HE01UFöU1')
      throw new Error('Reported vote identifier remains incorrect');
  }
  if (choices !== ids.size * 349) throw new Error('Choice reconciliation failed');
  console.log(JSON.stringify({ session: importSession(), archiveHash: archive.archiveHash, events: ids.size, choices, affected }, null, 2));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
