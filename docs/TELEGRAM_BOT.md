# New Life Bible School — Telegram Bot & Mini App Guide (`@NewLifeBibleSchoolBot`)

The NLBS Digital Library integrates a full interactive Telegram Bot (`@NewLifeBibleSchoolBot`) alongside the existing Telegram Mini App and web application.

---

## 1. Architecture & Security Guarantees

- **Stateless Vercel Serverless Webhook:** Incoming Telegram updates hit [`src/app/api/telegram/webhook/route.ts`](../src/app/api/telegram/webhook/route.ts), verified in constant time against `TELEGRAM_WEBHOOK_SECRET` via the `X-Telegram-Bot-Api-Secret-Token` HTTP header.
- **Server-Side Mini App Auth (`initData`):** Students opening the Mini App are verified via HMAC-SHA256 in [`src/lib/telegram/init-data.ts`](../src/lib/telegram/init-data.ts) and [`src/app/api/auth/telegram/route.ts`](../src/app/api/auth/telegram/route.ts), linking `profiles.telegram_user_id`.
- **Zero Fabricated Student Data:** Profile, Bible courses, assignments, bookmarks, and reading progress only display real database rows for verified, linked, non-suspended accounts. Unlinked Telegram users receive a direct Mini App sign-in button.
- **Private PDF Protection:** PDFs are never sent into Telegram chat or exposed via public Storage URLs. Tapping a book opens `/read/[slug]` or `/books/[slug]` inside the authenticated Mini App.
- **Serverless Session Persistence:** Language preference (`km` / `en`) and interactive search state (`pending_action = 'search'`) persist in `public.telegram_bot_sessions` (`supabase/migrations/20261208000000_telegram_bot.sql`), with RLS restricting access exclusively to `service_role`.

---

## 2. Features & Controls

### Welcome & Main Menu (Inline Keyboard with Native Colors)
- Bilingual greeting (`Welcome to New Life Bible School! 🎓` / `សូមស្វាគមន៍មកកាន់សាលាព្រះគម្ពីរជីវិតថ្មី!`)
- Native Telegram Bot API button colors (`style: 'primary'` blue, `style: 'success'` green, `style: 'danger'` red — gracefully stripped on retry if a server/client rejects `style`):
  - `📚 Digital Library | បណ្ណាល័យ` — Paginated catalog & 14 bilingual categories
  - `📖 Online Bible | ព្រះគម្ពីរ` — Old Testament (39 books) & New Testament (27 books), YouVersion excerpts, Khmer Bible (`គខប`) links, & `/bible` Mini App
  - `🎓 Bible Courses | វគ្គសិក្សា` — Enrolled/assigned courses & classes
  - `📝 My Assignments | កិច្ចការសិក្សា` — Course required & optional books (`course_books`)
  - `🔖 Bookmarks & Progress | ការអាន` — Saved bookmarks & per-book reading percentages
  - `📢 School Announcements | សេចក្តីជូនដំណឹង` — Published school announcements
  - `🔍 Search | ស្វែងរក` + `🌐 Open Mini App`

### Persistent Reply Keyboard (2-Column Quick Bar)
- Row 1: `📚 Library` | `👤 My Profile` (KM: `📚 បណ្ណាល័យ` | `👤 ប្រវត្តិរូប`)
- Row 2: `🎓 My Courses` | `💬 Support` (KM: `🎓 វគ្គសិក្សា` | `💬 ជំនួយ`)
- Row 3: `🌐 ភាសា / ENG` | `🏠 Main Menu` (KM: `🌐 ភាសា / ENG` | `🏠 ម៉ឺនុយដើម`)

### Slash Commands
- `/start [payload]` (`library`, `bible`, `bible_old`, `bible_new`, `book_<slug>`, `search`, `courses`, `assignments`, `profile`, `bookmarks`, `progress`, `announcements`, `support`)
- `/library`, `/search <keyword>`, `/bible [book] [chapter]` (e.g. `/bible 1PE 2`), `/courses`, `/assignments`, `/bookmarks`, `/progress`, `/profile`, `/announcements`, `/support`, `/language`, `/help`, `/menu`

---

## 3. Environment Variables (Server-Side Only)

Configure these in **Vercel → Project → Settings → Environment Variables** (never prefix with `NEXT_PUBLIC_`):

| Variable | Description |
| :--- | :--- |
| `TELEGRAM_BOT_TOKEN` | HTTP API token from `@BotFather` for `@NewLifeBibleSchoolBot`. |
| `TELEGRAM_WEBHOOK_SECRET` | Random 16–256 char string (`A-Za-z0-9_-`). Generate locally with `node scripts/setup-telegram-bot.mjs --generate-secret`. |
| `TELEGRAM_BOT_USERNAME` | `NewLifeBibleSchoolBot` (without `@`). |
| `APP_ORIGIN` | Exact HTTPS origin, e.g. `https://newlifebibleschool.vercel.app`. |

---

## 4. Deployment & Webhook Registration Steps

1. **Apply Database Migration** (when ready for production):
   Apply [`supabase/migrations/20261208000000_telegram_bot.sql`](../supabase/migrations/20261208000000_telegram_bot.sql) to Supabase so `public.telegram_bot_sessions` exists.
2. **Add `TELEGRAM_WEBHOOK_SECRET` & `TELEGRAM_BOT_USERNAME` to Vercel** (alongside existing `TELEGRAM_BOT_TOKEN` and `APP_ORIGIN`).
3. **Deploy to Vercel Production** so `/api/telegram/webhook` is live.
4. **Preview Bot Configuration (Dry Run):**
   ```powershell
   npm run telegram:setup -- --dry-run
   ```
5. **Register Live Webhook, Commands & Mini App Menu Button:**
   - **Option A — Using local env file:**
     ```powershell
     node --env-file=tmp/.env.cloud scripts/setup-telegram-bot.mjs --apply
     ```
   - **Option B — Using Vercel server-side credentials (`POST /api/telegram/setup`):**
     When `TELEGRAM_BOT_TOKEN` and `TELEGRAM_WEBHOOK_SECRET` are stored only in Vercel, call `POST https://<APP_ORIGIN>/api/telegram/setup` authenticated either with `X-Telegram-Bot-Api-Secret-Token: <TELEGRAM_WEBHOOK_SECRET>` or as a signed-in admin session (`trusted` same-origin).
6. **Verify Webhook Status:**
   ```powershell
   node --env-file=tmp/.env.cloud scripts/setup-telegram-bot.mjs --status
   ```
