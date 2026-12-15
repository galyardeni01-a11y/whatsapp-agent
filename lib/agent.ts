import OpenAI from "openai";
import { getHistory, appendHistory } from "./conversation-store";

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const SYSTEM_PROMPT =
  process.env.AGENT_SYSTEM_PROMPT ??
  "אתה עוזר אישי חכם בוואטסאף. ענה בצורה קצרה וברורה.";

export async function runAgent(
  senderPhone: string,
  incomingText: string
): Promise<string> {
  const history = getHistory(senderPhone);

  const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
    { role: "system", content: SYSTEM_PROMPT },
    ...history.map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    })),
    { role: "user", content: incomingText },
  ];

  const completion = await client.chat.completions.create({
    model: "gpt-4o",
    messages,
  });

  const replyText = completion.choices[0]?.message?.content ?? "";

  appendHistory(senderPhone, incomingText, replyText);

  // שליחת תשובה חזרה דרך Kapso
  if (replyText && process.env.KAPSO_API_KEY) {
    await sendKapsoMessage(senderPhone, replyText);
  }

  return replyText;
}

async function sendKapsoMessage(to: string, text: string): Promise<void> {
  try {
    // נרמול מספר טלפון — מוסיפים + רק אם עוד אין
    const normalizedTo = to.startsWith("+") ? to : `+${to}`;

    const payload = { to: normalizedTo, type: "text", text };
    console.log("📤 Kapso sending:", JSON.stringify(payload));

    const res = await fetch("https://api.kapso.ai/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.KAPSO_API_KEY}`,
      },
      body: JSON.stringify(payload),
    });

    const resText = await res.text();
    console.log("📤 Kapso send status:", res.status, "body:", resText);
  } catch (err) {
    console.error("❌ Kapso send error:", err);
  }
}
