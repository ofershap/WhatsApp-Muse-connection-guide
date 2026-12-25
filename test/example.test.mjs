import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runExample } from '../example/run-example.mjs';
import { classify } from '../example/classify.mjs';

function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dummy-example-'));
  const eventsFile = path.join(dir, 'events.ndjson');
  const outputFile = path.join(dir, 'output.ndjson');
  fs.copyFileSync(new URL('../example/events.dummy.ndjson', import.meta.url), eventsFile);
  return { eventsFile, outputFile };
}
const read = (f) => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));

test('classifies dummy spam, transaction and otp', () => {
  assert.equal(classify({ text: 'מבצע דמה, הנחה היום' }).kind, 'spam');
  assert.equal(classify({ text: 'חיוב אשראי דמה: 10 ש״ח' }).kind, 'transaction');
  assert.equal(classify({ text: 'קוד אימות דמה: 000000' }).action, 'ignore');
});

test('writes local output only, otp content never written', () => {
  const { eventsFile, outputFile } = fixture();
  runExample({ eventsFile, outputFile });
  const out = read(outputFile);
  assert.equal(out.length, 4);
  assert.equal(out.find((r) => r.id === 'dummy-1').kind, 'spam');
  assert.match(out.find((r) => r.id === 'dummy-2').alert, /חיוב אשראי דמה/);
  assert.ok(!fs.readFileSync(outputFile, 'utf8').includes('000000'));
});

test('rerun creates no duplicates', () => {
  const { eventsFile, outputFile } = fixture();
  runExample({ eventsFile, outputFile });
  const second = runExample({ eventsFile, outputFile });
  assert.equal(second.written, 0);
  assert.equal(read(outputFile).length, 4);
});

test('interrupted run loses no event', () => {
  const { eventsFile, outputFile } = fixture();
  // מדמים קטיעה אחרי האירוע הראשון: רק הוא בפלט.
  const first = read(eventsFile)[0];
  fs.writeFileSync(outputFile, JSON.stringify({ id: first.id, kind: 'spam', action: 'log_spam', sender: first.sender }) + '\n');
  const result = runExample({ eventsFile, outputFile });
  assert.equal(result.written, 3);
  assert.deepEqual(read(outputFile).map((r) => r.id), ['dummy-1', 'dummy-2', 'dummy-3', 'dummy-4']);
});

