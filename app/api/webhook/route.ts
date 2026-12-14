/**
 * webhook/route.ts — שער הכניסה של הסוכן
 *
 * מקבל הודעות וואטסאפ מ-Kapso בשני פורמטים:
 * 1. פורמט Kapso  — header: X-Webhook-Event: whatsapp.message.received
 * 2. פורמט Meta   — body: { object, entry: [...] }
 */

import { NextRequest, NextResponse } from "next/server";
import { runAgent } from "@/lib/agent";

// GET — אימות ה-webhook
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const mode      = searchParams.get("hub.mode");
  const token     = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  if (mode === "subscribe" && token === process.env.WEBHOOK_VERIFY_TOKEN) {
    return new NextResponse(challenge, { status: 200 });
  }
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

// POST — קבלת הודעה נכנסת
export async function POST(req: NextRequest) {
  let body: unknown;

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const eventType = req.headers.get("x-webhook-event") ?? "unknown";
  console.log("📨 Webhook received, event:", eventType);
  console.log("📦 Body:", JSON.stringify(body, null, 2));

  handleMessage(eventType, body).catch(console.error);

  return NextResponse.json({ status: "ok" }, { status: 200 });
}

async function handleMessage(eventType: string, body: unknown) {
  // פורמט Kapso event
  if (eventType === "whatsapp.message.received") {
    const msg = body as KapsoEventPayload;
    const senderPhone = msg.from ?? msg.contact?.phone ?? "";
    const text = msg.text ?? msg.message?.text ?? "";

    if (!senderPhone || !text) {
      console.log("⚠️ Kapso: חסר מספר או טקסט", msg);
      return;
    }

    console.log(`📲 הודעה מ-${senderPhone}: ${text}`);
    await runAgent(senderPhone, text);
    return;
  }

  // פורמט Meta
  const metaBody = body as MetaPayload;
  if (metaBody?.entry) {
    for (const entry of metaBody.entry ?? []) {
      for (const change of entry.changes ?? []) {
        for (const msg of change.value?.messages ?? []) {
          if (msg.type !== "text" || !msg.text?.body) continue;
          console.log(`📲 הודעה מ-${msg.from}: ${msg.text.body}`);
          await runAgent(msg.from, msg.text.body);
        }
      }
    }
    return;
  }

  console.log("❓ פורמט לא מוכר:", eventType, body);
}

// פורמט Kapso
interface KapsoEventPayload {
  id?: string;
  from?: string;
  type?: string;
  text?: string;
  timestamp?: string;
  contact?: { name?: string; phone?: string };
  message?: { text?: string; type?: string };
}

// פורמט Meta
interface MetaPayload {
  object?: string;
  entry?: Array<{
    id?: string;
    changes?: Array<{
      value?: {
        messages?: Array<{
          from: string;
          id: string;
          timestamp: string;
          type: string;
          text?: { body: string };
        }>;
      };
    }>;
  }>;
}
