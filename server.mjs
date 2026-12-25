// שרת וואטסאפ אישי לסוכן AI.
// ברירת מחדל: קריאה בלבד. לא שולח, לא מסמן נקרא, לא משנה כלום.
// שליחה אפשרית רק לקבוצה אחת שהוגדרה במפורש ב־config.json, דרך תור יוצא מקומי.
// מצב החיבור נשמר ב־auth/ כדי לא לצמד מחדש אחרי נפילה או החלפת מחשב.
// לפני שינוי בקוד הזה, קרא את GUARDRAILS.md.
import makeWASocket, { useMultiFileAuthState, DisconnectReason, fetchLatestWaWebVersion } from '@whiskeysockets/baileys';
import pino from 'pino';
import { HttpsProxyAgent } from 'https-proxy-agent';
import QRCode from 'qrcode';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const authDir = path.join(dir, 'auth');
const dataDir = path.join(dir, 'data');
fs.mkdirSync(dataDir, { recursive: true });
const eventsFile = path.join(dataDir, 'events.ndjson');
const statusFile = path.join(dataDir, 'status.json');

// הגדרות: config.json ליד השרת. בלי קובץ או עם allowed_group ריק, השרת בקריאה בלבד.
// דוגמה: { "allowed_group": "123456789@g.us" }
let config = {};
try { config = JSON.parse(fs.readFileSync(path.join(dir, 'config.json'), 'utf8')); } catch {}
const ALLOWED_GROUP = (config.allowed_group || '').trim();
// רשימת היתר אופציונלית: allowed_chats עם מזהי שיחות וקבוצות.
// ריק או חסר פירושו שכל ההודעות נשמרות, כמו קודם. כשמוגדר, רק שיחות מהרשימה נשמרות.
const ALLOWED_CHATS = new Set((Array.isArray(config.allowed_chats) ? config.allowed_chats : []).map((x) => String(x).trim()).filter(Boolean));

function writeStatus(patch) {
  let cur = {};
  try { cur = JSON.parse(fs.readFileSync(statusFile, 'utf8')); } catch {}
  fs.writeFileSync(statusFile, JSON.stringify({ ...cur, ...patch, updated_at: new Date().toISOString() }, null, 2));
}

// מופע אחד בלבד: אם כבר רץ שרת, יוצאים מיד.
// שני מופעים עם אותם פרטי חיבור מנתקים זה את זה ויוצרים לולאות חיבור מחדש.
const lockFile = path.join(dataDir, 'server.lock');
try {
  const old = Number(fs.readFileSync(lockFile, 'utf8'));
  if (old && old !== process.pid) { process.kill(old, 0); console.log('ALREADY_RUNNING', old); process.exit(0); }
} catch {}
fs.writeFileSync(lockFile, String(process.pid));


// סינון קודי אימות לפני שמירה: הודעה עם קוד חד־פעמי לא נשמרת עם גוף ההודעה.
// שומרים רק מטא־דאטה וסימון redacted, כדי שקוד בתוקף לא יישב בקובץ ההודעות.
// מזהים הקשר של קוד אימות בעברית ובאנגלית יחד עם רצף של 4 עד 8 ספרות,
// כדי לא לפגוע בהודעות רגילות עם מספרים.
const OTP_CONTEXT = /(ה?קוד\s*(ה?אימות|ה?חד[- ]?פעמי|ה?כניסה|ה?התחברות|ה?אישור|ה?זיהוי|שלך|הוא)|סיסמ[הת]\s*חד[- ]?פעמי|אימות\s*דו[- ]?שלבי|\botp\b|one[- ]?time\s*(code|password|passcode)|verification\s*code|security\s*code|login\s*code|passcode|your\s+code\s+is|code\s+is\s*:?|2fa)/i;
const OTP_DIGITS = /\b\d{4,8}\b|\b\d{3}[- ]\d{3}\b/;
function redactOtp(text) {
  if (text && OTP_CONTEXT.test(text) && OTP_DIGITS.test(text)) return { text: '', redacted: true };
  return { text, redacted: false };
}

let reconnects = 0;
async function start() {
  const { state, saveCreds } = await useMultiFileAuthState(authDir);
  // גרסת פרוטוקול עדכנית. גרסה ישנה גורמת לוואטסאפ לסגור את החיבור עם קוד 408.
  const { version } = await fetchLatestWaWebVersion().catch(() => ({ version: undefined }));
  const sock = makeWASocket({
    version,
    auth: state,
    logger: pino({ level: 'silent' }),
    browser: ['Muse', 'Chrome', '1.0'],
    markOnlineOnConnect: false,
    syncFullHistory: false,
    shouldSyncHistoryMessage: () => false,
    agent: process.env.https_proxy ? new HttpsProxyAgent(process.env.https_proxy) : undefined,
  });

  if (!sock.authState.creds.registered) {
    // צימוד ב־QR בלבד. לא מבקשים קוד צימוד להקלדה:
    // בקשות קוד חוזרות גורמות לוואטסאפ לחסום זמנית עם rate-overlimit.
    sock.ev.on('connection.update', async (u) => {
      if (u.qr) {
        await QRCode.toFile(path.join(dataDir, 'qr.png'), u.qr, { width: 640, margin: 2 });
        writeStatus({ state: 'qr_ready', qr_at: new Date().toISOString() });
        console.log('QR_READY');
      }
    });
  }

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', (u) => {
    const { connection, lastDisconnect } = u;
    if (connection === 'open') {
      reconnects = 0;
      writeStatus({ state: 'connected', connected_at: new Date().toISOString() });
      console.log('CONNECTED');
      // רשימת קבוצות ושמותיהן, לקריאה בלבד, כדי לזהות קבוצה לפי שם
      sock.groupFetchAllParticipating().then((groups) => {
        const list = Object.values(groups).map((g) => ({ id: g.id, subject: g.subject, participants: g.participants?.length }));
        fs.writeFileSync(path.join(dataDir, 'groups.json'), JSON.stringify(list, null, 2));
        console.log('GROUPS', list.length);
      }).catch((e) => console.log('GROUPS_ERROR', e?.message || e));
    }
    if (connection === 'close') {
      const code = lastDisconnect?.error?.output?.statusCode;
      const loggedOut = code === DisconnectReason.loggedOut;
      writeStatus({ state: loggedOut ? 'logged_out' : 'disconnected', disconnect_code: code ?? null });
      console.log('CLOSED', code);
      if (!loggedOut) {
        // חיבור מחדש עם המתנה מתרווחת: 30 שניות, הכפלה בכל ניסיון, תקרה 5 דקות.
        // לא חיבור מחדש מיידי, ולא צימוד מחדש אוטומטי אם החשבון נותק.
        reconnects += 1;
        const delay = Math.min(300000, 30000 * 2 ** (reconnects - 1));
        setTimeout(() => start().catch((e) => console.log('RESTART_ERROR', e?.message || e)), delay);
      }
    }
  });

  // קליטת הודעות חדשות בלבד, בלי היסטוריה אחורה ובלי סימון נקרא.
  sock.ev.on('messages.upsert', ({ messages, type }) => {
    if (type !== 'notify') return;
    for (const m of messages) {
      if (!m.message || m.key.fromMe) continue;
      if (ALLOWED_CHATS.size && !ALLOWED_CHATS.has(m.key.remoteJid)) continue;
      const rawText = m.message.conversation || m.message.extendedTextMessage?.text || '';
      const { text, redacted } = redactOtp(rawText);
      const ev = {
        id: m.key.id,
        chat: m.key.remoteJid,
        from: m.key.participant || m.key.remoteJid,
        push_name: m.pushName || null,
        ts: Number(m.messageTimestamp || 0),
        text,
        ...(redacted ? { redacted: true } : {}),
        received_at: new Date().toISOString(),
      };
      fs.appendFileSync(eventsFile, JSON.stringify(ev) + '\n');
    }
  });

  // שליחה מוגבלת: רק לקבוצה שהוגדרה ב־config.json, רק שורות שנכתבו לתור היוצא.
  // כל שורה ב־data/outbox.ndjson: {"id":"מזהה ייחודי","text":"..."}
  // כפילות לפי id לא נשלחת שוב. בלי allowed_group בקונפיג, אין שליחה בכלל.
  if (ALLOWED_GROUP) {
    const outboxFile = path.join(dataDir, 'outbox.ndjson');
    const sentFile = path.join(dataDir, 'sent.json');
    let sending = false;
    async function processOutbox() {
      if (sending || !fs.existsSync(outboxFile)) return;
      sending = true;
      try {
        const sent = fs.existsSync(sentFile) ? JSON.parse(fs.readFileSync(sentFile, 'utf8')) : {};
        const lines = fs.readFileSync(outboxFile, 'utf8').split('\n').filter(Boolean);
        for (const line of lines) {
          let item;
          try { item = JSON.parse(line); } catch { continue; }
          if (!item.id || !item.text || sent[item.id]) continue;
          await sock.sendMessage(ALLOWED_GROUP, { text: item.text });
          sent[item.id] = new Date().toISOString();
          fs.writeFileSync(sentFile, JSON.stringify(sent, null, 2));
          console.log('SENT', item.id);
        }
      } catch (e) {
        console.log('SEND_ERROR', e?.message || e);
      } finally {
        sending = false;
      }
    }
    setInterval(processOutbox, 5000);
  }
}

start().catch((e) => { console.log('FATAL', e?.message || e); process.exit(1); });

