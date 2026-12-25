// כללי סינון לדוגמת הדמה בלבד. אין כאן חיבור לחשבון, למייל או לקבוצה.
// קוד אימות מסווג כדי שיושמט, ותוכנו לא נכתב לפלט.
export function classify(event) {
  const text = String(event.text || '');
  if (/קוד אימות|סיסמה חד|otp/i.test(text)) return { kind: 'otp', action: 'ignore' };
  if (/חיוב אשראי/.test(text)) return { kind: 'transaction', action: 'log_alert' };
  if (/מבצע|הנחה|לחצו כאן/.test(text)) return { kind: 'spam', action: 'log_spam' };
  return { kind: 'other', action: 'ignore' };
}

