# Aftersales OS: design system and screens

Design canvas (all screens, interactive where marked): https://claude.ai/artifact/CYs2qasr3uR44KxYfF47vY

## Look
- Jashanmal is monochrome and premium (jashanmal.com: black and white, warm off-white, letterspaced uppercase wordmark). We keep that and reserve colour for **status, SLA timers and alerts**.
- Accent `#1F3A5F` stands in for the "Blue J" mark. **Confirm the exact Jashanmal blue** with the client and change `--brand-accent` only.
- Type: Jost (display, wordmark, token numbers), Inter (UI), IBM Plex Sans Arabic (RTL). Jashanmal's site uses Brandon Grotesque (licensed); Jost is the closest free match.
- Touch targets: 44px client, 52px staff. Tablets 1180x820 landscape, phones 390 wide.

## Files
| File | What |
|---|---|
| `src/styles/tokens.css` | All tokens as CSS variables. White-label = override `--brand-*` and fonts per tenant. |
| `src/styles/theme.css` | Tailwind v4 `@theme inline` mapping (`bg-ink`, `text-ink-3`, `bg-st-ready-bg`, `font-ui`, `font-brand`...). |
| `src/styles/components.css` | Component classes (`.btn`, `.card`, `.pill`, `.sla`, `.token`, `.otp`, `.scan`, `.tl`, `.appbar`...). Same classes as the canvas. |
| `src/components/ui/*` | Thin React wrappers over those classes. |

Import order in `globals.css`: tailwindcss, tokens, theme, components.

## RTL
- Components use logical properties only (`inline-start/end`, `border-block-end`), so `<html dir="rtl" lang="ar">` mirrors layouts.
- `[dir=rtl]` swaps fonts to IBM Plex Sans Arabic and removes letter-spacing (Arabic must not be tracked).
- Phone numbers, OTP boxes and keypads are forced `dir="ltr"`.
- In Tailwind use `ms-/me-/ps-/pe-/start-/end-`, never `ml-/mr-/left-/right-`.

## Components
| Component | Use |
|---|---|
| `Button`, `ButtonLink` | variants primary (black), accent, secondary, ghost, success, danger; sizes sm, md, lg (staff 52px), xl (kiosk) |
| `StatusPill` | `group` = one of the 7 client groups (from `statuses.ts`), or `tone` for semantic pills |
| `TokenBadge` | `TS001` (accent fill) vs `WI001` (outline); `size="xl"` on token page and queue |
| `SlaTimer`, `slaState()` | 75% = warn (amber), 100% = breach (red fill), per blueprint |
| `GroupProgress`, `Timeline` | 7-step client progress, job timeline |
| `Field`, `Input`, `PhoneInput`, `OtpInput`, `Segmented`, `Choice` | forms; OTP handles paste and backspace |
| `SignaturePad` | quote approval and check-in terms; returns PNG data URL |
| `ScanPrompt`, `NfcIcon` | NFC tap / QR scan / USB reader prompt |
| `StaffAppBar`, `PhoneTopBar`, `StickyFooter`, `Wordmark` | shells |
| `ChatBubble`, `WaMessage` | shared inbox, sent-messages panel |
| `Stat` | dashboard KPI tile |

## Screen to route map
| Canvas artboard | Route |
|---|---|
| Client 1 Book a slot, Home visit | `/book` |
| Client 2 Verify (WhatsApp OTP) | `/verify` |
| Client 3 Queue token QR | `/q/[token]` |
| Client 4 Live tracking | `/t/[token]` |
| Client 5 Quote partial approve + sign | `/quote/[token]` |
| Client 6 Payment (demo) | `/pay/[token]` |
| Client 7 Rating | `/feedback/[token]` |
| Kiosk | `/kiosk` |
| Queue display | `/display/queue` |
| Staff sign in | `/staff/login` |
| Advisor queue, check-in, triage + tag, collection | `/staff/advisor` (+ `/staff/jobs/[id]`) |
| Technician tap + my jobs, job by tap | `/staff/technician`, `/staff/jobs/[id]` |
| Supervisor board, decide / quote / QA | `/staff/supervisor`, `/staff/jobs/[id]` |
| Brand principal claims | `/staff/brand` |
| Shared inbox | `/staff/inbox` |
| Store manager dashboard | `/staff/manager` |
| WhatsApp chat | message templates M01-M24 (blueprint) |

## Demo data used in the designs
Sara Ahmed, TS001, JOB-1042, Delsey Chatelet Air 2.0 cabin trolley, wheel 120 AED + handle 80 AED, Delsey rejects "impact damage", Sara approves the wheel only. Advisor Omar, technician Yusuf, supervisor Rania (client-facing, so named to clients).

## Gotcha
`components.css` is unlayered, so its rules beat Tailwind utilities (which live in `@layer utilities`). To override a component class property, use an inline `style` or add a more specific class in components.css, not a Tailwind utility.

## Preview
`/ui` renders every component with demo data (no login needed).
