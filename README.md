# BriefReady

**Team Z — CodeWarriors India 2026 Round 2**

A zero-login web app that turns vague English or Hinglish client project requests into a **quote-verified, editable, copyable project brief** — built on the core architectural principle: **“LLM proposes → code decides.”**

## The Problem

Freelancers and small studios routinely lose time, margin, and trust to three gaps before a project even starts:

- **Clarity gap:** Clients send vague messages (*“simple sa modern website jaldi chahiye”*) without pages, features, deadlines, or owners.
- **Agreement gap:** Important decisions sit scattered across WhatsApp chats, calls, and emails with no shared written record.
- **Scope gap:** Unstated exclusions (revisions, domain/hosting, GST, third-party assets) turn into unpaid extra work.

BriefReady closes all three in under a minute — without requiring logins or accounts.

---

## Zero-Login Live Workflow

1. **Paste a vague EN/Hinglish request** (or click a built-in sample) and submit to `POST /api/analyze`.
2. **Review the code-verified brief:** Items are sorted into **Confirmed**, **Unclear**, and **Missing** (`"To be confirmed"`), with exact quote verification, EN/Hinglish vague-term highlighting, a Deliverables Checklist, a default Not Included list, and prioritised client questions. The readiness strip scores confirmed scope and flags open P1 blockers; the trust drawer shows what was masked and the quote audit.
3. **Resolve replies and scope changes:** Paste an EN/Hinglish client reply to merge answers into the live brief with quote verification, or check a mid-project request against the brief with verified citations and Warm / Swap / Firm responses.
4. **Edit, copy, and export:** Edit any field inline, move items between buckets, click original-request quote chips to highlight their source span, copy ready-to-send **WhatsApp questions** or full **Markdown**, and export/import `.md` or `.json`.
5. **Share a No-Login Client Answer Link (`/c/[clientId]`):** Clients tap preset options, type short replies, or pick **`Not sure yet`**, then click **`Confirm project details`**.
6. **Track the Saved / Agreed Brief (`/b/[editId]`):** Client answers reprocess the saved brief on the server, and the edit page refreshes its status automatically. The dual-link view shows source tags (`Original request`, `Client answer`, `Freelancer edit`, `Checklist rule`), timestamps, edits, one-click **`Save as PDF`**, and **`Delete Saved Data`**.
7. **Optionally sync your briefs across devices:** Use **My Briefs** to connect an email/username and a PIN. BriefReady stores only a salted scrypt PIN hash and an HTTP-only 180-day token in the existing Upstash Redis store. No account is needed to analyze requests, create links, or use the client pages; unsigned-in users can reopen recent briefs from the current browser.

---

## Architecture: “LLM proposes → code decides”

Every AI proposal passes through deterministic TypeScript checks and strict Zod schemas before anything reaches the user:

1. **`maskPII` (`src/lib/maskPII.ts`):** Masks emails, UPI IDs (including phone-prefixed VPAs like `9876543210@ybl`), and Indian/international phone numbers into indexed tokens (`[EMAIL_1]`, `[UPI_1]`, `[PHONE_1]`) **before** any text leaves the server.
2. **LLM Proposal (`src/lib/llm.ts`):** Sends only masked text wrapped inside prompt-injection-resistant `<client_request>...</client_request>` delimiters. Enforces a strict Zod v4 JSON schema (`LLMProposalSchema`) at low temperature (`0.1`) with a single retry on malformed output.
3. **Local `unmaskPII`:** Restores original values locally after the LLM responds.
4. **`verifyQuotes` (`src/lib/verifyQuotes.ts`):** Matches every proposed quote against the original un-normalized request (exact case-insensitive, then normalized whitespace/curly-quotes/dashes mapped back to exact offsets). Any hallucinated `confirmed` quote is automatically downgraded to `unclear` and counted in `droppedQuoteCount`.
5. **`detectVagueTerms` (`src/lib/detectVagueTerms.ts`):** Curated EN + Hinglish vague-term dictionary with word-boundary guards and non-overlapping span sorting.
6. **`applyWorkTypeChecklist` (`src/lib/checklists.ts`):** Deterministically enforces required categories, deduplicated default exclusions, and linked P1–P3 client questions per work type (`website_app`, `design`, `content`, `general`).
7. **Deterministic Formatters (`src/lib/formatter.ts`):** Pure functions generating WhatsApp question lists and structured Markdown briefs with zero AI calls.

---

## Responsible Design & Security

- **PII Masking Before AI:** Emails, phone numbers, and UPI IDs are masked locally prior to calling the LLM and restored only after response validation.
- **Dual 128-bit Tokens:** Each saved brief gets distinct 32-char hex `editId` and `clientId` tokens (`crypto.randomBytes(16)`). The public client endpoint (`GET /api/client/[clientId]`) strictly omits `editId`, so clients can never access edit or delete privileges.
- **`POST`-Only Mutations:** All state-changing endpoints use `POST` (never `GET`) so link-preview bots cannot mutate or delete data.
- **Optional Cross-Device Sync:** Workspace handles are normalized and stored as SHA-256 keys; PINs are salted with a random 16-byte salt and hashed with scrypt. Sync tokens are random 128-bit values in HTTP-only cookies, with no OAuth or additional database.
- **Rate Limiting & Input Validation:** In-memory sliding-window IP rate limiter (**12 req / 60s** per IP), strict Zod body validation, and regex validation on all session IDs.
- **Data Minimization & DPDP Principles:** 180-day TTL on stored sessions and one-click immediate deletion of both edit and client keys. BriefReady creates a **working project record, not a legal contract**.
- **AI Disclosure:** Primary extraction uses Google Gemini API (`gemini-3.5-flash-lite` via `@google/genai`) with an optional OpenAI-compatible fallback (`gpt-4o-mini` via native `fetch`). AI coding tools were used to assist in scaffolding, testing, and refining this project.

---

## Environment Variables

Copy `.env.example` to `.env.local` for local development (or set these in Vercel Project Settings):

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | **Yes** | — | Google Gemini API key for `POST /api/analyze` |
| `GEMINI_MODEL` | No | `gemini-3.5-flash-lite` | Gemini model identifier |
| `OPENAI_API_KEY` | No | — | Optional OpenAI-compatible fallback API key |
| `OPENAI_MODEL` | No | `gpt-4o-mini` | Optional fallback model identifier |
| `UPSTASH_REDIS_REST_URL` | Recommended* | — | Upstash Redis REST URL for persistent 180-day sessions |
| `UPSTASH_REDIS_REST_TOKEN` | Recommended* | — | Upstash Redis REST token |

> **\*Vercel note:** Without `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`, BriefReady falls back to a `globalThis`-cached in-memory `Map` for local development. **Upstash Redis is strongly recommended on Vercel** so Client Answer Links and Saved Briefs persist across serverless instances and cold starts.

---

## Local Setup & Verification

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env.local
# Add your GEMINI_API_KEY to .env.local

# 3. Run the development server
npm run dev
```

### Verification Commands

```bash
# Deterministic core module checks (PII masking, quote verification, vague terms, checklists, formatters)
npx tsx src/lib/__tests__/verify.ts

# End-to-end backend pipeline & rate-limit checks (mock LLM)
npx tsx src/lib/__tests__/api-pipeline.ts

# Dual-token session store, client answer promotion, and delete checks
npx tsx src/lib/__tests__/session-store.ts

# Optional workspace sync, PIN verification, and live answer reprocessing
npx tsx src/lib/__tests__/workspace-sync.ts

# Readiness, masked-input audit, reply merge, and scope guard checks
npx tsx src/lib/__tests__/power-upgrades.ts

# TypeScript strict check, lint, and production build
npx tsc --noEmit
npm run lint
npm run build
```

---

## Round 3 Roadmap

1. **Opt-In Chrome Side-Panel Extension:** User-triggered capture on WhatsApp Web, Gmail, or LinkedIn that feeds selected messages directly into BriefReady and Scope Guard — zero background scraping or silent spying.
