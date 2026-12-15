import Anthropic from "@anthropic-ai/sdk";
import { getHistory, appendHistory } from "./conversation-store";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const SYSTEM_PROMPT =
  process.env.AGENT_SYSTEM_PROMPT ??
  "אתה עוזר אישי חכם בוואטסאפ. ענה בצורה קצרה וברורה.";

export async function runAgent(
  senderPhone: string,
  incomingText: string
): Promise<string> {
  const history = getHistory(senderPhone);

  const messages: Anthropic.MessageParam[] = [
    ...history.map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    })),
    { role: "user", content: incomingText },
  ];

  const response = await client.messages.create({
    model: "claude-sonnet-4-5",
    max_tokens: 1024,
    system: SYSTEM_PROMPT,
    messages,
  });

  const replyText =
    response.content[0]?.type === "text" ? response.content[0].text : "";

  appendHistory(senderPhone, incomingText, replyText);

  if (replyText && process.env.KAPSO_API_KEY) {
    await sendKapsoMessage(senderPhone, replyText);
  }

  return replyText;
}

async function sendKapsoMessage(to: string, text: string): Promise<void> {
  try {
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
