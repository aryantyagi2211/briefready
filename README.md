# BriefReady

**Team Z — CodeWarriors India 2026 · Final Round 3 Submission**

Paste a messy English or Hinglish client chat. See what is agreed, unclear, or missing. Send your client one link to confirm—and turn extra asks into priced, GST-ready Change Orders.

**Quick Links:** [Live App](https://usebriefready.vercel.app) · [Website Guide](https://usebriefready.vercel.app/guide) · [Extension Guide](https://usebriefready.vercel.app/guide/extension) · [Download Extension (.zip)](https://usebriefready.vercel.app/briefready-extension.zip) · [Health Check](https://usebriefready.vercel.app/health) · [Benchmark Report](docs/BENCHMARK_RESULTS.md)

---

## 60-Second Quick Test (No Login Required)

1. Open [https://usebriefready.vercel.app](https://usebriefready.vercel.app) — zero login wall.
2. Under **Try a sample request**, click **Messy Hinglish WhatsApp request**, then click **Analyze Request →**.
3. Click any **Verified** quote pill to highlight the exact source text, and inspect **See What the AI Saw** to check contact-data masking.
4. Click **Create Client Link** to open the owner view (`/b/[editId]`) and share the zero-login client view (`/c/[clientId]`).
5. Open **3. Scope Guard**, click **Use sample scope-change message → Check Against Scope →**, then click **Create Change Order** on an extra ask to generate a shareable INR/USD approval link (`/co/[token]`).
6. *(Optional)* Switch to **Voice Note** on the home page to upload or record a short clip, or follow the [Extension Guide](https://usebriefready.vercel.app/guide/extension) to test the Chrome side panel on WhatsApp Web, Gmail, or LinkedIn.

---

## What Is Included

### Core Product
- **Brief extraction** from English and Hinglish chats into `Confirmed`, `Unclear`, and `Missing` items with exact source quotes.
- **EN & Hinglish vague-term detection** (`simple sa`, `achha`, `dekh lenge`, `baad mein`, `baad me`, `jaldi`, `sasta`, `modern`, `ASAP`, `if possible`, `agar ho sake`, `ho sake to`, `maybe`, `possibly`).
- **Work-type checklists** (`website_app`, `design`, `content`, `general`) for deliverables, default exclusions, and prioritized client questions.
- **Zero-login client links** (`/c/[clientId]`) synced to owner briefs (`/b/[editId]`), including readiness scoring and blank-reply reopening.
- **Paste-Back Reply Auto-Merge** for messy follow-up messages with quote verification.
- **Scope Guard** verdicts (`in_scope`, `out_of_scope`, `unclear`) with brief citations and Warm / Swap / Firm reply options.
- **Optional `My Briefs` sync** across devices using case-sensitive handles (`Aryan` ≠ `aryan`), salted `scrypt` PIN hashing, and `HttpOnly; SameSite=Lax; Secure` cookies.
- **Exports:** WhatsApp question list, Markdown (`.md`), JSON (`.json`), and print-friendly PDF.

### Round 3 Upgrades
1. **Chrome Side-Panel Extension (`extension/`):** A Manifest V3 panel that works without a separate build step on WhatsApp Web, Gmail, and LinkedIn Messaging. It has **4 tabs + a separate Sync view**:
   - **Chat:** Opt-in **Read Active Tab** snapshot or **Live Watch** (15s), `Client:` / `You:` labels with 1-click **Swap Client/You**, and dismissible `×` status banners.
   - **Report:** Readiness %, mint-highlighted `Confirmed` cards, amber `Unclear` flags, pink `Missing` items, and 1-click Client Link sharing.
   - **Scope:** Extra-ask alerts, live INR/USD + GST Change-Order composer, and Pending & Approved list.
   - **Co-Pilot:** `Ask First | Auto-Insert Draft` toggle, EN/Hinglish reply drafts, and `Insert into Chat` + `Copy` buttons (never auto-sends).
   - **Workspace Sync view:** Separate view linked to your website login with a scrollable `My Briefs` list (never stores your raw PIN locally).
2. **EN/Hinglish Voice Note & Live Call (`/api/transcribe`):**
   - **Upload Audio:** `.mp3`, `.wav`, `.m4a`, `.ogg`, `.webm`, `.mp4` (max 8 MB / 3 min) with speaker labels and clickable `▶ 0:14` timestamps.
   - **Live Call:** **Microphone (Speakerphone)** (`en-IN`/`hi-IN` Web Speech API with live Top 3 *Ask Next* prompts) or **Any Call Tab Audio** (Meet, Zoom, Teams, WhatsApp Web with headphones) plus a local `.webm` backup download (video discarded immediately).
3. **Change-Order Estimator (`/co/[token]`):** INR (`₹`) / USD (`$`) + GST % math, delivery shift (`+N days`), WhatsApp share text, separate 128-bit `approvalToken`, public zero-login Approve / Decline page with **Save as PDF**, live Impact Strip on `/b/[editId]`, and cascade delete when the parent brief is deleted.

---

## How It Works & Privacy

**Core principle:** AI proposes; deterministic code verifies and decides.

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

- **Masking scope:** Only phone numbers, emails, and UPI IDs are masked—not names or addresses. Written chats are masked *before* AI analysis and stripped from public links.
- **Audio handling:** BriefReady does not persist uploaded raw audio on its servers. Uploaded audio reaches Gemini unmasked for transcription first, then gets masked before saving or sharing; timestamp seek pills (`▶ 0:14`) work during the active browser session only. Review Google's applicable data-processing and retention policies separately.
- **Extension permissions:** Restricted to `sidePanel`, `activeTab`, `scripting`, and `storage` (no `<all_urls>`). Host access is limited to WhatsApp Web, Gmail, LinkedIn, BriefReady (`usebriefready.vercel.app`), and `localhost:3000` for local development. Zero inline scripts, zero `innerHTML` injection, and zero raw PIN storage.

---

## Tech Stack & Reliability

- **Stack:** Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS 4, Zod 4, `@google/genai`, Upstash Redis REST (with in-memory dev fallback), Manifest V3 Chrome Extension (plain HTML/CSS/JS).
- **Build & pages:** 22/22 static pages build cleanly, plus 19 API route handlers under `src/app/api/`.
- **Reliability safeguards:** Distributed rate limiting (`12 req / 60s` per hashed IP with in-memory fallback), 25s Gemini request timeout (reduces cold-start timeouts), clean HTTP `400` rejection on empty/malformed/oversized JSON bodies, and verified-only fallback matching when merging pasted client replies.

<details>
<summary><strong>View all 19 API routes</strong></summary>

| Method | Route | Purpose |
| --- | --- | --- |
| `POST` | `/api/analyze` | Analyze an EN/Hinglish client request (masked + quote-verified) |
| `POST` | `/api/assistant` | Extension Co-Pilot chat (masked, grounded answers + optional reply) |
| `POST` | `/api/merge-reply` | Merge a pasted follow-up reply into an existing brief |
| `POST` | `/api/scope-guard` | Compare a new client ask against the agreed brief |
| `POST` | `/api/transcribe` | Transcribe short voice notes (max 8 MB, MIME-checked, masked) |
| `POST` | `/api/change-orders` | Create a change order attached to a saved brief (`editId`) |
| `GET` | `/api/change-orders/[token]` | Public zero-login read for client approval (omits `editId` & `ownerHandleHash`) |
| `POST` | `/api/change-orders/[token]/respond` | Client approves or declines a change order with optional note |
| `POST` | `/api/sessions` | Create a saved brief session (`editId` + `clientId`) |
| `GET` | `/api/sessions/[editId]` | Fetch a saved owner brief session |
| `GET` | `/api/sessions/[editId]/change-orders` | List change orders linked to an owner brief |
| `POST` | `/api/sessions/[editId]/update` | Save edits to an owner brief |
| `POST` | `/api/sessions/[editId]/delete` | Delete a brief session and its linked change orders |
| `GET` | `/api/client/[clientId]` | Public read-only client brief & questions (masked, omits `editId`) |
| `POST` | `/api/client/[clientId]/answer` | Submit client answers and optional confirmation |
| `POST` | `/api/workspace/sync` | Create or sign in to an optional `My Briefs` workspace |
| `GET` | `/api/workspace/briefs` | List briefs linked to the signed-in workspace |
| `POST` | `/api/workspace/link` | Link a saved `editId` to the workspace |
| `POST` | `/api/workspace/signout` | Revoke the workspace cookie token |

</details>

---

## Test & Benchmark Results

From [docs/BENCHMARK_RESULTS.md](docs/BENCHMARK_RESULTS.md) (fixture: `src/lib/__tests__/fixtures/benchmark-en-hinglish.json`, `v1.0.0`):

| Metric | Result |
| --- | --- |
| Dataset size | 20 requests + 20 follow-ups |
| PII masking recall | 27/27 (100.0%) |
| Raw PII leaks | 0 |
| PII round-trip exact match | 20/20 |
| Quote verifier precision | 100.0% (40 TP, 0 FP) |
| Quote verifier recall | 100.0% (40 TP, 0 FN) |
| Fake quotes rejected | 40/40 |
| Vague-term recall (EN/Hinglish) | 42/42 (100.0%) |
| Follow-up vagueness classification | 15/15 |
| Change-order arithmetic & privacy | PASS |

*These benchmarks test deterministic components using a fixed offline dataset (`npx tsx scripts/run-benchmark.ts`). They do not measure live Gemini accuracy or production API performance. To run the optional live harness locally with your own key, use `npx tsx scripts/run-benchmark.ts --live`.*

---

## Local Setup & Verification

### 1. Clone & Install
```bash
git clone https://github.com/aryantyagi2211/briefready.git
cd briefready
npm install
```

### 2. Configure Environment Variables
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

### 3. Run Locally
```bash
npm run dev
```
Open http://localhost:3000 in your browser.

### 4. Run All Checks (8 Test Suites · 66 Checks)
```bash
npx tsx src/lib/__tests__/verify.ts             # 12/12
npx tsx src/lib/__tests__/api-pipeline.ts       # 11/11
npx tsx src/lib/__tests__/session-store.ts      # 10/10
npx tsx src/lib/__tests__/power-upgrades.ts     # 5/5
npx tsx src/lib/__tests__/workspace-sync.ts     # 12/12
npx tsx src/lib/__tests__/change-orders.ts      # 4/4
npx tsx src/lib/__tests__/voice-note.ts         # 8/8
npx tsx src/lib/__tests__/extension-manifest.ts # 4/4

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

Follow the visual step-by-step guide at [https://usebriefready.vercel.app/guide/extension](https://usebriefready.vercel.app/guide/extension), or install manually:

1. Download and extract [https://usebriefready.vercel.app/briefready-extension.zip](https://usebriefready.vercel.app/briefready-extension.zip) (or use the `extension/` folder in this repo).
2. Open `chrome://extensions` in Google Chrome and enable **Developer mode**.
3. Click **Load unpacked** and select the extracted folder.
4. Pin **BriefReady** and open WhatsApp Web, Gmail, or LinkedIn.

See [extension/README.md](extension/README.md) for permissions and usage notes.

---

## Good to Know Today & Roadmap

**Good to Know Today:**
- **Regular SIM calls:** Browsers cannot directly capture telecom audio, so use speakerphone **Live Call** or upload the recording afterward.
- **Extension install:** Shared as a verified unpacked `.zip` today; public Chrome Web Store listing arrives in Phase 1.

**Roadmap:**
- **Phase 1 (Jan–Feb 2027) — Store Launch & PDFs:** Publish on the Chrome Web Store for 1-click install, add direct branded brief PDF downloads, and expand automated browser checks.
- **Phase 2 (Mar–Apr 2027) — Optional AI Reply Assistant:** An opt-in assistant (*off by default*) that reads the open client chat you are viewing, checks incoming questions against your agreed scope and pricing rules, and helps reply to routine questions based on your rules — it will never auto-reply on discounts or delivery dates.
- **Phase 3 (May–Jul 2027) — Payments & Teams:** Attach UPI / Razorpay & Stripe deposit links to approved briefs and Change Orders, add shared agency workspaces, sync with Zoho Books / Tally / Notion / Linear, and support Marathi, Tamil, Telugu & Bengali.

---

## Team & Disclaimer

- **Team Z** — CodeWarriors India 2026
- Built solo by **Aryan Tyagi** ([@aryantyagi2211](https://github.com/aryantyagi2211))
- Released under the [MIT License](LICENSE).

*Disclaimer: BriefReady creates a working project record, not a legal contract or formal tax/legal advice. Every unknown is marked “To be confirmed”.*
