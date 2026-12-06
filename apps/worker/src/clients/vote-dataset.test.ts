import assert from 'node:assert/strict';
import { test } from 'node:test';
import { zipSync, strToU8 } from 'fflate';
import { parseVoteFile, readVoteArchive } from './vote-dataset';

import { fixtureArchive, fixtureRows } from './vote-fixture';
process.env.RIKSDAG_API_URL = 'https://data.riksdagen.se';
test('parses the session archive and preserves one choice per stable person ID', async () => {
  const archive = await readVoteArchive(fixtureArchive());
  assert.equal(archive.names.length, 1);
  const parsed = parseVoteFile(
    archive.names[0],
    archive.files[archive.names[0]],
    'https://data.riksdagen.se/dataset/votering/votering-202526.json.zip',
  );
  assert.equal(parsed.event.documentId, 'HD01AU10');
  assert.equal(parsed.event.proposalPoint, '13');
  assert.equal(parsed.choices.length, 349);
  assert.equal(parsed.choices[0].choice, 'Frånvarande');
  assert.match(parsed.event.sourceHash, /^[a-f0-9]{64}$/);
});
test('rejects missing or duplicate member rows', async () => {
  const short = await readVoteArchive(fixtureArchive(fixtureRows(348)));
  assert.throws(
    () => parseVoteFile(short.names[0], short.files[short.names[0]], 'source'),
    /Unexpected member row count/,
  );
  const duplicate = fixtureRows();
  duplicate[1].intressent_id = duplicate[0].intressent_id;
  const archive = await readVoteArchive(fixtureArchive(duplicate));
  assert.throws(
    () =>
      parseVoteFile(
        archive.names[0],
        archive.files[archive.names[0]],
        'source',
      ),
    /duplicate vote row/,
  );
});
test('rejects a damaged or unexpected archive', async () => {
  await assert.rejects(() => readVoteArchive(new Uint8Array([1, 2, 3])), /./);
  await assert.rejects(
    () => readVoteArchive(zipSync({ 'other.txt': strToU8('bad') })),
    /Unexpected archive entry/,
  );
});

test('decodes unflagged CP437 filenames from raw ZIP bytes', async () => {
  const original = fixtureArchive();
  // Generate an ASCII fixture then replace the same byte in both ZIP headers.
  const base = await readVoteArchive(original);
  const name = base.names[0].replace('HD01AU10', 'HD01FXU1');
  const bytes = zipSync({ [name]: base.files[base.names[0]] });
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let i = 0; i + 46 < bytes.length; i++) {
    const sig = view.getUint32(i, true);
    if (sig !== 0x04034b50 && sig !== 0x02014b50) continue;
    const offset = i + (sig === 0x04034b50 ? 30 : 46);
    if (bytes[offset] === 72 && bytes[offset + 5] === 88) bytes[offset + 5] = 0x94;
  }
  const archive = await readVoteArchive(bytes);
  assert.equal(archive.names[0], name.replace('FXU1', 'FöU1'));
  assert.equal(parseVoteFile(archive.names[0], archive.files[archive.names[0]], 'source').event.documentId, 'HD01FöU1');
});
