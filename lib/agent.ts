/**
 * agent.ts — המוח של הסוכן
 *
 * הקובץ הזה אחראי על:
 * 1. קבלת הודעה נכנסת מוואטסאפ
 * 2. שליחתה ל-GPT-4o יחד עם היסטוריית השיחה
 * 3. מתן גישה לסוכן לכלי Kapso (שליחת הודעות, קריאת שיחות וכו')
 * 4. החזרת התשובה
 */

import OpenAI from "openai";
import { getHistory, appendHistory } from "./conversation-store";

// יוצרים חיבור ל-OpenAI
// המפתח מוזרק אוטומטית על ידי ה-proxy — לא צריך לשים אותו בקוד
const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY ?? "proxy-injected" });

// ה-system prompt — האישיות של הסוכן
// אפשר לשנות אותו בקובץ .env תחת AGENT_SYSTEM_PROMPT
const SYSTEM_PROMPT =
  process.env.AGENT_SYSTEM_PROMPT ??
  "אתה עוזר אישי חכם בוואטסאף. ענה בצורה קצרה וברורה.";

/**
 * runAgent — מריץ את הסוכן עבור הודעה נכנסת
 *
 * @param senderPhone  מספר הטלפון של השולח (כולל קידומת מדינה, ללא +)
 * @param incomingText תוכן ההודעה שהגיעה
 * @returns            התשובה שהסוכן ישלח בחזרה
 */
export async function runAgent(
  senderPhone: string,
  incomingText: string
): Promise<string> {
  // שולפים את היסטוריית השיחה עם המשתמש הזה
  const history = getHistory(senderPhone);

  // בונים את רשימת ההודעות לשליחה ל-GPT
  const inputMessages: OpenAI.Responses.EasyInputMessage[] = [
    // הוראות כלליות לסוכן
    { role: "system", content: SYSTEM_PROMPT },
    // היסטוריית השיחה הקודמת (עד 20 הודעות אחרונות)
    ...history.map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    })),
    // ההודעה החדשה שהגיעה עכשיו
    { role: "user", content: incomingText },
  ];

  // שולחים ל-GPT-4o עם גישה לכלי Kapso
  const response = await client.responses.create({
    model: "gpt-4o",
    input: inputMessages,

    tools: [
      /**
       * כלי 1 — Kapso WhatsApp API (MCP)
       * מאפשר לסוכן לשלוח הודעות, לקרוא שיחות,
       * לנהל תבניות הודעה, ולהגדיר webhooks
       * התיעוד: https://docs.kapso.ai/mcp
       */
      {
        type: "mcp",
        server_label: "kapso",
        server_url: "https://api.kapso.ai/mcp",
        headers: {
          // המפתח מוזרק על ידי ה-proxy — proxy-injected הוא placeholder בלבד
          Authorization: `Bearer ${process.env.KAPSO_API_KEY ?? "proxy-injected"}`,
        },
      } as unknown as OpenAI.Responses.Tool,

      /**
       * כלי 2 — Kapso Docs (Mintlify MCP)
       * מאפשר לסוכן לחפש בתיעוד של Kapso
       * שימושי כשצריך לדעת איך פועל API מסוים
       */
      {
        type: "mcp",
        server_label: "kapso-docs",
        server_url: "https://docs.kapso.ai/mcp",
      } as unknown as OpenAI.Responses.Tool,
    ],
  });

  // שולפים את תשובת הטקסט מהסוכן
  const replyText = response.output_text ?? "";

  // שומרים את השיחה הזו בזיכרון (להמשך שיחה עתידי)
  appendHistory(senderPhone, incomingText, replyText);

  return replyText;
}
