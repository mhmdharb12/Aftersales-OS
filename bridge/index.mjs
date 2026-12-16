// Beeper bridge: the demo's WhatsApp channel adapter.
//  outbox:  app  --GET /api/bridge/outbox-->  bridge  --Beeper Desktop API-->  WhatsApp
//  inbound: WhatsApp --> Beeper --messages.search--> bridge --POST /api/bridge/inbound--> shared inbox
// In production this whole process is replaced by the WhatsApp Business Cloud API; the app doesn't change.
import BeeperDesktop from "@beeper/desktop-api";
import { cardFromUrl } from "./card.mjs";
import { readFileSync, writeFileSync } from "node:fs";

const { APP_URL, BRIDGE_TOKEN, BEEPER_ACCOUNT_ID } = process.env;
const POLL_MS = Number(process.env.POLL_MS ?? 3000);
const STATE_FILE = new URL("./.state.json", import.meta.url);
if (!APP_URL || !BRIDGE_TOKEN) throw new Error("Set APP_URL and BRIDGE_TOKEN in bridge/.env");

const beeper = new BeeperDesktop(); // reads BEEPER_ACCESS_TOKEN / BEEPER_BASE_URL
const state = loadState();
const chatByPhone = new Map(Object.entries(state.chatByPhone ?? {}));
const phoneByChat = new Map([...chatByPhone].map(([p, c]) => [c, p]));

function loadState() {
  try { return JSON.parse(readFileSync(STATE_FILE, "utf8")); } catch { return {}; }
}
function saveState() {
  writeFileSync(STATE_FILE, JSON.stringify({ ...state, chatByPhone: Object.fromEntries(chatByPhone) }, null, 2));
}
async function app(path, init = {}) {
  const res = await fetch(`${APP_URL}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${BRIDGE_TOKEN}`, "content-type": "application/json", ...init.headers },
  });
  if (!res.ok) throw new Error(`${path} → ${res.status} ${await res.text()}`);
  return res.json();
}

async function whatsappAccount() {
  if (BEEPER_ACCOUNT_ID) return BEEPER_ACCOUNT_ID;
  const accounts = await beeper.accounts.list();
  const wa = accounts.find((a) => /whatsapp/i.test(`${a.network ?? ""} ${a.bridge?.type ?? ""}`) && a.status === "connected");
  if (!wa) throw new Error("No connected WhatsApp account in Beeper Desktop");
  console.log(`Using WhatsApp account ${wa.accountID} (${wa.user?.phoneNumber ?? wa.user?.fullName ?? "?"})`);
  return wa.accountID;
}

async function chatFor(accountID, phone) {
  if (chatByPhone.has(phone)) return chatByPhone.get(phone);
  // Starts a direct chat by phone number, or reuses the existing one.
  // OPEN QUESTION from the blueprint: whether WhatsApp-via-Beeper can start a chat with a number
  // that never messaged us. If this throws, have the client actor message the demo number first.
  const chat = await beeper.chats.start({ accountID, user: { phoneNumber: phone } });
  const id = chat.id ?? chat.chatID;
  chatByPhone.set(phone, id);
  phoneByChat.set(id, phone);
  saveState();
  return id;
}

async function phoneOfChat(chatID) {
  if (phoneByChat.has(chatID)) return phoneByChat.get(chatID);
  const chat = await beeper.chats.retrieve(chatID);
  const other = chat.participants?.items?.find((p) => !p.isSelf);
  const phone = other?.phoneNumber ?? null;
  if (phone) { phoneByChat.set(chatID, phone); chatByPhone.set(phone, chatID); saveState(); }
  return phone;
}

/** Downloads an image from the app (e.g. the token card) and uploads it to Beeper as an attachment. */
async function uploadImage(url) {
  // Token cards are drawn here from their text (full design); the site's simple PNG is the fallback.
  let png = null;
  try { png = await cardFromUrl(url); }
  catch (e) { console.error(`! designed card failed, using the simple one (${e?.message ?? e})`); }
  if (!png) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`image ${res.status} ${url}`);
    png = Buffer.from(await res.arrayBuffer());
  }
  const content = png.toString("base64");
  const up = await beeper.assets.uploadBase64({ content, fileName: "token.png", mimeType: "image/png" });
  if (!up.uploadID) throw new Error(`upload failed: ${up.error ?? "no uploadID"}`);
  return { uploadID: up.uploadID, type: "image", mimeType: "image/png", fileName: "token.png" };
}

async function drainOutbox(accountID) {
  const { messages } = await app("/api/bridge/outbox");
  if (!messages.length) return;
  const results = [];
  for (const m of messages) {
    try {
      const chatID = await chatFor(accountID, m.phone);
      // The image (token card) is a bonus: if it can't be fetched or uploaded, the text still goes out.
      let attachment;
      if (m.mediaUrl) {
        try { attachment = await uploadImage(m.mediaUrl); }
        catch (e) { console.error(`! ${m.phone}: sending without image (${e?.message ?? e})`); }
      }
      const sent = await beeper.messages.send(chatID, { text: m.body, ...(attachment ? { attachment } : {}) });
      results.push({ id: m.id, ok: true, externalId: sent.pendingMessageID });
      console.log(`→ ${new Date().toISOString().slice(11, 19)} ${m.phone}: ${m.body.slice(0, 60)}${attachment ? " [card]" : ""}`);
    } catch (e) {
      results.push({ id: m.id, ok: false, error: String(e?.message ?? e) });
      console.error(`✗ ${m.phone}:`, e?.message ?? e);
    }
  }
  await app("/api/bridge/ack", { method: "POST", body: JSON.stringify({ results }) });
}

async function pullInbound(accountID) {
  const since = state.inboundSince ?? new Date(Date.now() - 60_000).toISOString();
  const batch = [];
  let newest = since;
  for await (const msg of beeper.messages.search({ accountIDs: [accountID], sender: "others", chatType: "single", dateAfter: since })) {
    if (msg.isSender || !msg.text) continue;
    const phone = await phoneOfChat(msg.chatID);
    if (!phone) continue;
    batch.push({ phone, body: msg.text, externalId: msg.id, at: Date.parse(msg.timestamp) });
    if (msg.timestamp > newest) newest = msg.timestamp;
  }
  if (batch.length) {
    await app("/api/bridge/inbound", { method: "POST", body: JSON.stringify({ messages: batch }) });
    console.log(`← ${batch.length} inbound`);
  }
  state.inboundSince = newest;
  saveState();
}

const accountID = await whatsappAccount();
console.log(`Bridge running against ${APP_URL}, polling every ${POLL_MS} ms`);
for (;;) {
  try { await drainOutbox(accountID); } catch (e) { console.error("outbox:", e.message); }
  try { await pullInbound(accountID); } catch (e) { console.error("inbound:", e.message); }
  await new Promise((r) => setTimeout(r, POLL_MS));
}
