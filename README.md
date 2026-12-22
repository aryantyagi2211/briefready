# BriefReady

**Team Z — CodeWarriors India 2026, Round 2: The Build**

Turn a messy English or Hinglish client chat into a quote-verified, protected project scope — no login required.

- **Live App:** https://usebriefready.vercel.app
- **Public Repo:** https://github.com/aryantyagi2211/briefready
- **Core rule:** “AI suggests, code decides.” PII is masked before AI calls; unverified quotes automatically move to **Unclear**.

## 60-Second Judge Quick Test (No Login Needed)

1. Open https://usebriefready.vercel.app in an Incognito window.
2. Click a sample request, or paste your own English or Hinglish client chat. Click **Analyze Request →**.
3. Check the **Confirmed**, **Unclear**, and **Missing** (“To be confirmed”) buckets and the **Scope Readiness** score.
4. Open **See What the AI Saw**. Check that phone numbers and emails were masked, for example as `[PHONE_1]` and `[EMAIL_1]`, before the AI request.
5. Click **Create Client Link**. Open the `/c/...` link in another tab, submit answers, then return to `/b/...` to see the brief and readiness update.
6. Open **3. Scope Guard**, paste a “small change” request, and review its quote-checked verdict and **Warm / Swap / Firm** reply drafts.

## Full Feature Testing Checklist (Step-by-Step)

### Brief Analyzer & Editing

1. Analyze a sample or your own request.
2. Add, edit, move, and delete items in the **Confirmed**, **Unclear**, and **Missing** buckets.
3. Check vague-word flags, the deliverables checklist, and the **Not Included** list.
4. Click a quote to see its source span in the original request.

### Trust Inspector

1. Open **See What the AI Saw**.
2. Check the masked request, PII counts, and dropped or downgraded quotes.

### Client Answer Link (`/c/[clientId]`)

1. Open the link on a phone; no login is needed. Check the option buttons and **Not sure yet** button.
2. Submit a clear answer and a vague answer such as “soon”; confirm project details. Check that the clear answer is promoted and the vague answer is flagged.
3. Resubmit a previous answer as blank. Check that its item reopens in **Unclear**.

### Saved / Agreed Brief (`/b/[editId]`)

1. On desktop, check the **Original Request → Share & Export → Saved Brief** left rail. It sticks when the full rail fits the viewport; long content scrolls naturally without an inner scrollbar.
2. With the tab visible and no unsaved edits, check automatic status refresh every 8 seconds before confirmation and every 15 seconds after confirmation.
3. Try **Save as PDF** and check the print view. Try **Copy Client Questions (WhatsApp)**, **Copy Full Brief (Markdown)**, **Download .md**, and **Export .json**.
4. On `/`, try **Import JSON**. On the saved brief, try **Delete Saved Data**.

### Paste-Back Reply Merger

1. Open **2. Paste Client Reply** and paste a messy WhatsApp reply.
2. Run the merge and check the mapped updates and merge summary.

### Scope Guard

1. Open **3. Scope Guard** and paste a message with more than one change request.
2. Check that asks are split, unsupported citations are downgraded to **Unclear**, and **Warm / Swap / Firm** replies are available.

### Optional My Briefs Cross-Device Sync

1. Open **My Briefs** and connect with a handle and PIN.
2. Sign in with the same handle and PIN in another browser. Confirm that `Aryan` and `aryan` are separate workspaces.
3. Refresh the brief list, then sign out.

## Tech Stack, Architecture & Security (Compact Table)

| Area | Implementation |
| --- | --- |
| App | Next.js 16 App Router, TypeScript, Tailwind CSS, deployed on Vercel |
| AI and validation | Google Gemini `gemini-3.5-flash-lite` via `@google/genai` on `v1beta`; Zod validates structured output |
| Storage | Upstash Redis REST with 180-day TTL; local development can use an in-memory fallback |
| Links and sync | Separate random 128-bit edit and client IDs; optional case-sensitive workspace handles; salted scrypt PIN hashes; `HttpOnly`, `SameSite=Lax` cookies, `Secure` in production |
| Privacy | Emails, phone numbers, and UPI IDs are masked before AI calls; unverified quotes cannot remain **Confirmed** |

**API routes (13 total):**

| Method | Route |
| --- | --- |
| `POST` | `/api/analyze` |
| `POST` | `/api/merge-reply` |
| `POST` | `/api/scope-guard` |
| `POST` | `/api/sessions` |
| `GET` | `/api/sessions/[editId]` |
| `POST` | `/api/sessions/[editId]/update` |
| `POST` | `/api/sessions/[editId]/delete` |
| `GET` | `/api/client/[clientId]` |
| `POST` | `/api/client/[clientId]/answer` |
| `POST` | `/api/workspace/sync` |
| `GET` | `/api/workspace/briefs` |
| `POST` | `/api/workspace/link` |
| `POST` | `/api/workspace/signout` |

## Local Setup & Automated Checks

Copy `.env.example` to `.env.local`. Set `GEMINI_API_KEY` to use the primary AI provider.

Environment variable names:

`GEMINI_API_KEY`, `GEMINI_MODEL`, `OPENAI_API_KEY`, `OPENAI_MODEL`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`

Install and run locally:

```bash
npm install
npm run dev
```

Run all five test suites:

```bash
npx tsx src/lib/__tests__/verify.ts
npx tsx src/lib/__tests__/api-pipeline.ts
npx tsx src/lib/__tests__/session-store.ts
npx tsx src/lib/__tests__/power-upgrades.ts
npx tsx src/lib/__tests__/workspace-sync.ts
```

These suites contain **40 checks total**: 11 + 6 + 8 + 5 + 10. All five suites passed during this README update.

Typecheck, lint, and build:

```bash
npx tsc --noEmit
npm run lint
npm run build
```

## Known Limitations (Honest & Brief)

- The rate limiter is in-memory and per instance: 12 requests per 60 seconds per IP. It is not coordinated across server instances.
- Simultaneous multi-device writes to a workspace brief list are not atomic and can race.
- Some browser sessions may show a harmless warning about a preloaded WOFF2 font that was not used. It does not affect rendering.

## What's Next (Round 3 Commitments)

1. Live Chrome side-panel extension for WhatsApp Web, Gmail, and LinkedIn, synced to My Briefs via a Workspace Key.
2. English and Hinglish voice-note audio intake with timestamped quotes.
3. Change-order effort and price estimates in INR and USD, a 20-request evaluation benchmark, and atomic Redis rate limiting and sync.

## Disclaimer

BriefReady creates a working project record, not legal advice.
