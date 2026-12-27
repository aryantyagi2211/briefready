# BriefReady

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Team Z — CodeWarriors India 2026 · Final Round 3 Submission**

BriefReady turns messy English and Hinglish client conversations (text or short voice notes) into clear, quote-verified, editable project briefs—with one-click Scope Guard checks, INR/USD change-order approval links, and a zero-build Chrome Side-Panel Extension.

- **Live App:** [usebriefready.vercel.app](https://usebriefready.vercel.app)
- **Public Repo:** [github.com/aryantyagi2211/briefready](https://github.com/aryantyagi2211/briefready)
- **Chrome Extension (zip):** [usebriefready.vercel.app/briefready-extension.zip](https://usebriefready.vercel.app/briefready-extension.zip) (also in [`public/briefready-extension.zip`](public/briefready-extension.zip))

---

## 60-Second Judge Quick Test (No Login Required)

1. Open [usebriefready.vercel.app](https://usebriefready.vercel.app) — zero login wall.
2. Under **Try a sample request**, click **Messy Hinglish WhatsApp request**, then click **Analyze Request →**.
3. Click any **Verified** quote pill to highlight the exact source span, and inspect **See What the AI Saw** to confirm phone/email/UPI tokens are masked before AI calls.
4. Click **Create Client Link** to open `/b/[editId]` (owner view) and share `/c/[clientId]` (zero-login client answer view).
5. Open the **3. Scope Guard** tab, click **Use sample scope-change message** → **Check Against Scope →**, then click **Create Change Order** on an `out_of_scope` item to generate a deterministic INR/USD `/co/[token]` approval link.
6. *(Optional)* Switch to **Voice Note** on the home intake card to upload or record a short voice note, or download the **Chrome Extension** from the footer to test WhatsApp Web / Gmail / LinkedIn side-panel capture.

---

## Complete Feature List

### Core BriefReady Features (Round 2)
- **Quote-verified brief extraction** from English and Hinglish client messages (`Confirmed`, `Unclear`, `Missing`).
- **Deterministic PII masking** before AI calls (emails, phone numbers, UPI IDs) with local round-trip restoration.
- **EN + Hinglish vague-term detection** (`simple sa`, `achha`, `dekh lenge`, `baad mein`, `baad me`, `jaldi`, `sasta`, `modern`, `ASAP`, etc.).
- **Work-type checklists** (`website_app`, `design`, `content`, `general`) for deliverables, default exclusions, and prioritized client questions.
- **Zero-login client answer links (`/c/[clientId]`)** synced to owner briefs (`/b/[editId]`), including blank resubmission reopening and readiness scoring.
- **Paste-Back Reply Auto-Merge** for messy WhatsApp/email follow-up replies with deterministic quote verification.
- **Scope Guard** with `in_scope` / `out_of_scope` / `unclear` verdicts, brief citations, and ready-to-send **Warm / Swap / Firm** replies.
- **Optional `My Briefs` cross-device sync** using case-sensitive handles (`Aryan` ≠ `aryan`), salted `scrypt` PIN hashing, and `HttpOnly; SameSite=Lax; Secure` cookies.
- **Export options:** WhatsApp question list, Markdown (`.md`), JSON (`.json`), and print-friendly PDF.

### Round 3 Improvements
1. **Chrome Side-Panel Extension (`extension/`):** Zero-build Manifest V3 vanilla HTML/CSS/JS side panel for **WhatsApp Web**, **Gmail**, and **LinkedIn Messaging** with on-demand **Read Active Chat**, opt-in **Live Watch (15s)**, extra-ask cue detection, **My Briefs** sync badge (never stores raw PIN locally), one-click **Create Agreed Brief**, and a **Co-Pilot Tab** powered by `POST /api/assistant` (quick chips, human-in-the-loop **Insert** + **Copy** — never auto-sends).
2. **EN/Hinglish Voice Note (`/api/transcribe`) — 2 Modes (Upload Audio + Live Call):** Upload saved voice notes/call recordings (`.mp3`, `.wav`, `.m4a`, `.ogg`, `.webm`, `.mp4`, max **8 MB / 3 min**) or use **Live Call** with either **Microphone (Speakerphone)** (`en-IN`/`hi-IN` Web Speech API, live Top 3 "Ask Next" questions) or **Any Call Tab Audio** (Meet, Zoom, Teams, WhatsApp Web — mixes tab audio + mic into local proof recording with download, discards video immediately, never stores raw audio on server). Supports optional speaker labels, immediate PII masking, and clickable **`▶ 0:14`** seek pills in `BriefBuckets`.
3. **Change-Order Effort/Price Estimator (`/co/[token]`):** Create itemized change orders from Scope Guard `out_of_scope`/`unclear` asks with deterministic **INR (₹) / USD ($)** + tax/GST arithmetic, delivery shift (`+N days`), WhatsApp share text, separate 128-bit `approvalToken`, public zero-login **Approve / Decline** page (with **Save as PDF** and strictly omitting `editId`, `ownerHandleHash`, and raw PII), live **Change-Order Impact Strip** + status list on `/b/[editId]`, and cascade delete when the parent brief is deleted.

---

## Architecture, Security & API Routes

**Core principle:** *AI proposes; deterministic code verifies and decides.*

```text
Text / Voice Note / Chrome Side Panel
        │
        ▼
maskPII() (emails, phones, UPI IDs)
        │
        ▼
Gemini Structured JSON (v1beta, Zod-validated)
        │
        ▼
verifyQuote() + detectVagueTerms() + Checklist Rules
        │
        ▼
Brief (/b/[editId]) · Client (/c/[clientId]) · Change Order (/co/[token])
```

- **Tech stack:** Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS 4, Zod 4, `@google/genai`, Upstash Redis REST (with in-memory dev fallback), Manifest V3 Chrome Extension (vanilla HTML/CSS/JS).
- **API routes (`19` route handlers under `src/app/api/`):**

| Method | Route | Purpose |
| --- | --- | --- |
| `POST` | `/api/analyze` | Analyze an EN/Hinglish client request (PII masked + quote verified) |
| `POST` | `/api/assistant` | Extension Co-Pilot chat (PII masked, grounded answers + optional reply) |
| `POST` | `/api/merge-reply` | Merge a pasted follow-up reply into an existing brief |
| `POST` | `/api/scope-guard` | Compare a new client ask against the agreed brief |
| `POST` | `/api/transcribe` | Transcribe short voice notes (max 8 MB, MIME-checked, PII-masked) |
| `POST` | `/api/change-orders` | Create a change order attached to a saved brief (`editId`) |
| `GET` | `/api/change-orders/[token]` | Public zero-login read for client approval (omits `editId` & `ownerHandleHash`) |
| `POST` | `/api/change-orders/[token]/respond` | Client approves or declines a change order with optional note |
| `POST` | `/api/sessions` | Create a saved brief session (`editId` + `clientId`) |
| `GET` | `/api/sessions/[editId]` | Fetch a saved owner brief session |
| `GET` | `/api/sessions/[editId]/change-orders` | List change orders linked to an owner brief |
| `POST` | `/api/sessions/[editId]/update` | Save edits to an owner brief |
| `POST` | `/api/sessions/[editId]/delete` | Delete a brief session and cascade-delete linked change orders |
| `GET` | `/api/client/[clientId]` | Public read-only client brief & questions (PII masked, omits `editId`) |
| `POST` | `/api/client/[clientId]/answer` | Submit client answers and optional confirmation |
| `POST` | `/api/workspace/sync` | Create/sign in to an optional `My Briefs` workspace |
| `GET` | `/api/workspace/briefs` | List briefs linked to the signed-in workspace |
| `POST` | `/api/workspace/link` | Idempotently link a saved `editId` to the workspace |
| `POST` | `/api/workspace/signout` | Revoke the workspace cookie token |

---

## Round 3 Reliability Upgrades

- **Atomic distributed rate limiting (`src/lib/rateLimit.ts`):** Uses Upstash Redis REST `INCR` + `EXPIRE` on first hit (hashed IP bucket + window, `12 req / 60s` default) with a 2s timeout and graceful fallback to the local in-memory limiter if Redis is unset or unreachable.
- **Atomic `My Briefs` workspace set sync (`src/lib/sessionStore.ts`):** Replaced read-modify-write `editIds` JSON edits with atomic Upstash Redis Set commands (`SADD`, `SREM`, `SMEMBERS`) plus in-memory `Set` fallback and one-time legacy migration.
- **25s Gemini request timeout (`src/lib/llm.ts`):** Raised `REQUEST_TIMEOUT_MS` from `15000` to `25000` to prevent cold-start first-try failures while preserving retry and strict Zod validation.
- **Bounded JSON body validation (`src/lib/http.ts`):** `/api/analyze` (`128 KB`), `/api/merge-reply` (`256 KB`), `/api/scope-guard` (`256 KB`), and `/api/change-orders*` return clean HTTP `400` JSON errors on empty, malformed, or oversized bodies.
- **Verified-only Paste-Back matcher (`src/lib/mergeReply.ts`):** Falls back to `questionItemMatcher` when `itemId`/`relatedItemId` misses **only** if `verifiedQuote.verified` is `true`, preventing fabricated quotes from overwriting open items.

---

## Benchmark Results

From [`docs/BENCHMARK_RESULTS.md`](docs/BENCHMARK_RESULTS.md) (fixture: `src/lib/__tests__/fixtures/benchmark-en-hinglish.json`, v1.0.0 — generated `2026-12-26T18:57:26.889Z`):

### Offline Deterministic Benchmark (No API Key Required)

| Metric | Result |
| --- | --- |
| Dataset size | 20 requests + 20 follow-ups |
| PII masking recall | 27/27 (100.0%) |
| Raw PII leaks | 0 |
| PII round-trip exact match | 20/20 |
| Quote verifier precision | 100.0% (40 TP, 0 FP) |
| Quote verifier recall | 100.0% (40 TP, 0 FN) |
| Fake quotes rejected | 40/40 |
| Vague-term recall (EN/Hinglish requests) | 42/42 (100.0%) |
| Follow-up vagueness classification | 15/15 |
| Change-order arithmetic & privacy | PASS |

### Live Gemini Benchmark (`--live`)

Not executed in this run. To run it against live Gemini with `GEMINI_API_KEY` set in `.env.local`:

```bash
npx tsx scripts/run-benchmark.ts --live
```

---

## Local Setup & Verification

### 1. Clone & install

```bash
git clone https://github.com/aryantyagi2211/briefready.git
cd briefready
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

| Variable | Required | Default / Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | Yes (for AI routes) | Primary Google Gemini API key |
| `GEMINI_MODEL` | No | `gemini-3.5-flash-lite` |
| `OPENAI_API_KEY` | No | Optional OpenAI-compatible fallback key |
| `OPENAI_MODEL` | No | `gpt-4o-mini` |
| `UPSTASH_REDIS_REST_URL` | No | Upstash Redis REST URL (180-day TTL; in-memory fallback locally) |
| `UPSTASH_REDIS_REST_TOKEN` | No | Upstash Redis REST token |

### 3. Run dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### 4. Run all verification checks (8 test suites · 65 checks)

```bash
npx tsx src/lib/__tests__/verify.ts
npx tsx src/lib/__tests__/api-pipeline.ts
npx tsx src/lib/__tests__/session-store.ts
npx tsx src/lib/__tests__/power-upgrades.ts
npx tsx src/lib/__tests__/workspace-sync.ts
npx tsx src/lib/__tests__/change-orders.ts
npx tsx src/lib/__tests__/voice-note.ts
npx tsx src/lib/__tests__/extension-manifest.ts
npx tsx scripts/run-benchmark.ts
node --check extension/background.js
node --check extension/content-reader.js
node --check extension/sidepanel.js
npx tsc --noEmit
npm run lint
npm run build
```

---

## Chrome Extension Install Guide

1. Open `chrome://extensions` in Google Chrome.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked**.
4. Select the `extension/` folder (or download and extract [`public/briefready-extension.zip`](public/briefready-extension.zip)).

See [`extension/README.md`](extension/README.md) for supported sites, privacy notes, and the 60-second test flow.

---

## Product Roadmap & Honest Limitations

- **Offline vs. live benchmark:** The committed benchmark report measures deterministic components offline (`scripts/run-benchmark.ts`). Live Gemini latency and end-to-end extraction accuracy are opt-in via `--live` so no API numbers are fabricated.
- **Voice-note playback scope:** Raw audio is kept strictly local in the browser via an object URL (never persisted to Redis/disk), so timestamp seek pills (`▶ 0:14`) work during the active browser session only.
- **Chrome extension scope:** Permissions are restricted to `sidePanel`, `activeTab`, `scripting`, and `storage` with explicit host permissions (no `<all_urls>`), reading only the active tab on user action or opt-in 15s Live Watch.
- **Roadmap:** Expand live `--live` benchmark coverage, add optional encrypted audio snippet storage with explicit opt-in, and support multi-currency change-order presets.

---

## Team & Disclaimer

- **Team Z — CodeWarriors India 2026**
- Built solo by **Aryan Tyagi** ([github.com/aryantyagi2211](https://github.com/aryantyagi2211)).
- Released under the [MIT License](LICENSE).

> **Disclaimer:** BriefReady creates a working project record, not a legal contract or formal tax/legal advice. Every unknown is marked “To be confirmed”.
