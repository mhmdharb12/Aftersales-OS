# Beeper bridge (demo WhatsApp channel)

Runs on the always-on office computer that has Beeper Desktop signed in to the agency's WhatsApp number.

1. Beeper Desktop → Settings → Developers: enable the Desktop API and create an access token.
2. `cp .env.example .env` and fill in `APP_URL`, `BRIDGE_TOKEN` (same as the Worker secret) and `BEEPER_ACCESS_TOKEN`.
3. Windows, run it for good (starts at sign-in, restarts itself, logs to `bridge.log`):
   `powershell -ExecutionPolicy Bypass -File .\install-windows.ps1`. Run the same command again after updating `index.mjs`; add `-Uninstall` to remove it.
   Any OS, by hand: `npm install && npm start` (Node 20.6+).

It polls the app's outbox every few seconds, sends each message through Beeper, acknowledges it, and forwards client replies to the shared inbox. Text (bold via **…**), links and the queue token card image (Beeper can't send WhatsApp buttons).

**To test first:** whether Beeper can start a chat with a number that has never messaged the demo number (`chats.start`). If it can't, each client actor sends "Hi" to the demo number before the demo.
