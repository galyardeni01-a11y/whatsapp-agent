/**
 * webhook/route.ts — שער הכניסה של הסוכן
 *
 * זה הקובץ שמקבל הודעות וואטסאפ מ-Kapso.
 *
 * יש כאן שתי פונקציות:
 * - GET  → לאימות ה-webhook (Kapso בודק שהשרת שלנו אמיתי)
 * - POST → לקבלת הודעות נכנסות
 *
 * הכתובת של ה-webhook היא:
 *   https://[הדומיין שלך]/api/webhook
 */

import { NextRequest, NextResponse } from "next/server";
import { runAgent } from "@/lib/agent";

/**
 * GET — אימות ה-webhook
 *
 * כשמגדירים webhook ב-Kapso, הם שולחים בקשת GET
 * עם "verify_token" כדי לוודא שהשרת שלנו שייך לנו.
 * אנחנו בודקים שהטוקן תואם ל-WEBHOOK_VERIFY_TOKEN שב-.env
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);

  const mode      = searchParams.get("hub.mode");
  const token     = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  // אם הטוקן נכון — מחזירים את ה-challenge (אישור לKapso)
  if (mode === "subscribe" && token === process.env.WEBHOOK_VERIFY_TOKEN) {
    return new NextResponse(challenge, { status: 200 });
  }

  // אם הטוקן לא נכון — דוחים את הבקשה
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

/**
 * POST — קבלת הודעה נכנסת מוואטסאפ
 *
 * כשמשתמש שולח הודעה בוואטסאפ:
 * 1. Kapso שולח POST לכתובת ה-webhook שלנו
 * 2. אנחנו מחלצים את תוכן ההודעה ומספר השולח
 * 3. מעבירים לסוכן שמעבד ומשיב
 *
 * אנחנו מאשרים מיד (200) ועושים את העבודה ברקע
 * כדי ש-Kapso לא יחשוב שהשרת תקוע ולא ישלח שוב
 */
export async function POST(req: NextRequest) {
  let body: unknown;

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  // מתעד את הבקשה המלאה כדי שנוכל לראות בלוגים מה Kapso שולח
  console.log("📨 Kapso webhook received:", JSON.stringify(body, null, 2));

  // אישור מיידי ל-Kapso — עיבוד ברקע
  handleMessage(body as KapsoWebhookPayload).catch(console.error);

  return NextResponse.json({ status: "ok" }, { status: 200 });
}

/**
 * handleMessage — עיבוד ההודעה הנכנסת
 *
 * מחלץ את ההודעות מה-payload של Kapso
 * ומעביר כל הודעת טקסט לסוכן
 */
async function handleMessage(body: KapsoWebhookPayload) {
  const entries = body.entry ?? [];

  for (const entry of entries) {
    for (const change of entry.changes ?? []) {
      for (const msg of change.value?.messages ?? []) {

        // מתעסקים רק עם הודעות טקסט (לא תמונות/קבצים)
        if (msg.type !== "text" || !msg.text?.body) continue;

        const senderPhone = msg.from;       // מספר השולח
        const text        = msg.text.body;  // תוכן ההודעה

        try {
          // הסוכן מעבד את ההודעה ושולח תשובה חזרה דרך Kapso MCP
          await runAgent(senderPhone, text);
        } catch (err) {
          console.error(`שגיאה בעיבוד הודעה מ-${senderPhone}:`, err);
        }
      }
    }
  }
}

// ── טיפוסי הנתונים של ה-webhook ──────────────────────────────────────────────

interface KapsoWebhookPayload {
  object?: string;
  entry?:  WebhookEntry[];
}

interface WebhookEntry {
  id?:      string;
  changes?: WebhookChange[];
}

interface WebhookChange {
  value?: WebhookValue;
  field?: string;
}

interface WebhookValue {
  messaging_product?: string;
  metadata?:  { display_phone_number: string; phone_number_id: string };
  contacts?:  { profile: { name: string }; wa_id: string }[];
  messages?:  IncomingMessage[];
}

interface IncomingMessage {
  from:       string;
  id:         string;
  timestamp:  string;
  type:       string;
  text?:      { body: string };
}
