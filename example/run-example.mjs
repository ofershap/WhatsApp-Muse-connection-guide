// דוגמה מקומית עם הודעות דמה בלבד.
// שלושה חלקים מופרדים: מקור אירועים (קובץ), כללי סינון (classify.mjs), פלט מקומי (קובץ).
// לא מתחבר לחשבון אישי, לא קורא הודעות אמיתיות, לא שולח למייל ולא לקבוצה.
//
// מניעת כפילויות ועמידות לקטיעה: הפלט עצמו הוא רישום מה שכבר טופל.
// כל אירוע נכתב לפלט ומסונכרן לדיסק לפני המעבר לבא. בהרצה חוזרת,
// אירועים שכבר בפלט מדולגים, ואירוע שהרצה נקטעה לפניו פשוט יטופל בהרצה הבאה,
// כי מקור האירועים לא נמחק ולא משתנה.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { classify } from './classify.mjs';

export function runExample({ eventsFile, outputFile }) {
  const events = fs.readFileSync(eventsFile, 'utf8')
    .split('\n').filter(Boolean).map((line) => JSON.parse(line));

  const done = new Set();
  if (fs.existsSync(outputFile)) {
    for (const line of fs.readFileSync(outputFile, 'utf8').split('\n').filter(Boolean)) {
      try { done.add(JSON.parse(line).id); } catch {}
    }
  }

  fs.mkdirSync(path.dirname(outputFile), { recursive: true });
  const fd = fs.openSync(outputFile, 'a');
  let written = 0;
  try {
    for (const event of events) {
      if (done.has(event.id)) continue;
      const { kind, action } = classify(event);
      // לפלט נכתב רק סיווג ופעולה. קוד אימות והודעות רגילות לא נכתבים עם תוכן.
      const record = action === 'log_alert'
        ? { id: event.id, kind, action, alert: event.text }
        : { id: event.id, kind, action, sender: event.sender };
      fs.writeSync(fd, JSON.stringify(record) + '\n');
      fs.fsyncSync(fd);
      done.add(event.id);
      written += 1;
    }
  } finally {
    fs.closeSync(fd);
  }
  return { total: events.length, written };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  const result = runExample({
    eventsFile: path.join(dir, 'events.dummy.ndjson'),
    outputFile: path.join(dir, 'output.ndjson'),
  });
  console.log(`dummy example: ${result.written} new records, ${result.total} events total`);
  console.log('output: example/output.ndjson (local file only, nothing sent)');
}

