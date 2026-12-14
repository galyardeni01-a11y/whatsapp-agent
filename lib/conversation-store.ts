/**
 * conversation-store.ts — זיכרון השיחות
 *
 * הקובץ הזה שומר את היסטוריית השיחה של כל משתמש.
 *
 * איך זה עובד:
 * - כל משתמש מזוהה לפי מספר הטלפון שלו
 * - השיחה נשמרת בזיכרון (RAM) של השרת
 * - שומרים עד 20 הודעות אחרונות לכל משתמש
 *
 * ⚠️ חשוב לדעת:
 * אם השרת נכבה — הזיכרון נמחק!
 * לשמירה קבועה (פרודקשן) — להחליף ב-Redis או מסד נתונים.
 */

interface Message {
  role: "user" | "assistant";
  content: string;
}

// מילון: מספר טלפון → רשימת הודעות
const store = new Map<string, Message[]>();

// כמה הודעות לשמור לכל משתמש (20 הודעות = 10 זוגות שאלה-תשובה)
const MAX_TURNS = 20;

/**
 * getHistory — מחזיר את היסטוריית השיחה של משתמש
 * אם אין עדיין היסטוריה — מחזיר רשימה ריקה
 */
export function getHistory(phone: string): Message[] {
  return store.get(phone) ?? [];
}

/**
 * appendHistory — מוסיף הודעה חדשה להיסטוריה
 * אם ההיסטוריה ארוכה מדי — חותך את הישנות ביותר
 */
export function appendHistory(
  phone: string,
  userMessage: string,
  assistantMessage: string
): void {
  const history = store.get(phone) ?? [];

  history.push({ role: "user", content: userMessage });
  history.push({ role: "assistant", content: assistantMessage });

  // חיתוך לגודל מקסימלי
  const trimmed =
    history.length > MAX_TURNS * 2
      ? history.slice(history.length - MAX_TURNS * 2)
      : history;

  store.set(phone, trimmed);
}

/**
 * clearHistory — מוחק את כל השיחה עם משתמש מסוים
 * שימושי למשל כשהמשתמש כותב "התחל מחדש"
 */
export function clearHistory(phone: string): void {
  store.delete(phone);
}
