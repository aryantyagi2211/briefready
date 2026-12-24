# BriefReady

**Team Z — CodeWarriors India 2026, Round 2: The Build**

BriefReady turns messy English or Hinglish client conversations into clear, quote-verified, editable project briefs.

- **Live application:** [usebriefready.vercel.app](https://usebriefready.vercel.app)
- **Source code:** [github.com/aryantyagi2211/briefready](https://github.com/aryantyagi2211/briefready)
- **Project PDF:** [View the BriefReady PDF](https://drive.google.com/file/d/1xniUUg0gc_5FFFwbZVWDCbQgwPsz7B3_/view?usp=sharing)

## Overview

BriefReady acts as a protective layer between a client request and project delivery.

- Paste a WhatsApp, email, or chat conversation.
- BriefReady extracts likely requirements and separates confirmed details from missing or unclear information.
- Every confirmed detail is checked against the original text.
- PII is masked before the request is sent to an AI provider.
- The final brief can be edited, shared, exported, or used to check later scope changes.

## Problem

Freelancers and small delivery teams often receive informal requests such as:

- “Build a website for my cafe, maybe with booking.”
- “Website kar do with AI chatbot and payment, jaldi chalega.”
- “Add a few small changes. It should be quick.”

These requests usually contain vague terms, mixed languages, assumptions, and missing acceptance criteria. This creates:

- Scope misunderstandings
- Missed deliverables
- Incorrect quotes
- Disputes about whether a request is included
- Time wasted during manual brief preparation

## Solution

BriefReady creates a structured working brief in a few steps:

1. **Analyze:** Extract requirements from English or Hinglish input.
2. **Verify:** Compare AI-generated items with exact text from the original request.
3. **Protect:** Mask PII and keep unsupported statements out of the confirmed section.
4. **Clarify:** Organize requirements into confirmed, unclear, and missing items.
5. **Collaborate:** Create a client answer link so missing details can be confirmed.
6. **Control scope:** Merge follow-up replies and check whether new requests are in scope.

## Who It Is For

- Freelancers and independent developers
- Small agencies and studios
- Students and hackathon teams
- Project managers handling client requests
- Anyone who needs to convert informal conversations into a project checklist

## Key Features

- **Quote-verified brief generation**
- **English and Hinglish request support**
- **Confirmed, unclear, and missing requirement buckets**
- **PII masking for email addresses, phone numbers, and UPI IDs**
- **Source text and quote inspection**
- **Editable deliverables and exclusions**
- **Client question links with no login required**
- **Saved brief and readiness pages**
- **Paste-back reply merging**
- **Scope Guard with Warm, Swap, and Firm replies**
- **Markdown, JSON, PDF, and WhatsApp export options**
- **Optional cross-device workspace sync**

## Judge Demo Walkthrough (6–7 Minutes)

The core analysis works without an account. My Briefs is optional and is only needed for the cross-device sync portion of this demo.

| Step | Time | What to verify |
| --- | --- | --- |
| Intake and core analysis | 1 min | No-login access, brief buckets, quote highlighting, and PII masking |
| Edit, copy, and refresh | 1 min | Inline edits, WhatsApp question copy, and draft persistence |
| Client link and auto-sync | 2 min | Client answers update the saved brief and readiness status |
| Blank resubmission | 30 sec | Clearing an answer reopens the item for clarification |
| Cross-device sync | 30 sec | The synced brief is available in another browser |
| Reply merge, Scope Guard, and PDF | 1 min | Reply updates, verified scope verdicts, and clean print output |
| Cleanup | 30 sec | Saved session, recent entry, and client link are removed |

### 1. Intake and Core Analysis (1 minute)

- [ ] Open [BriefReady](https://usebriefready.vercel.app); confirm it opens without a login wall.
- [ ] Under **Try a sample request**, select **Messy Hinglish WhatsApp request** (the Jaipur bakery example).
- [ ] Select **Analyze Request →**.
- [ ] Review the **Confirmed**, **Unclear**, and **Missing** buckets, plus **Deliverables**, **Not Included**, and **Client Questions**.
- [ ] Select a quote chip and confirm the exact source text is highlighted in **Original Request**.
- [ ] Open **See What the AI Saw** and confirm the sample phone and email are masked as tokens such as `[PHONE_1]` and `[EMAIL_1]`.

### 2. Edit, Copy, and Refresh (1 minute)

- [ ] Edit one item label inline.
- [ ] Select **Copy Client Questions (WhatsApp)** and confirm the button displays **Copied!**.
- [ ] Press **F5** to refresh; confirm the in-progress brief is restored.

### 3. Client Link and Live Auto-Sync (2 minutes)

- [ ] Open **My Briefs** and connect using the judge demo workspace credentials shared privately by Team Z.
- [ ] Close the drawer and select **Create Client Link**; BriefReady opens the saved brief at `/b/...`.
- [ ] On the saved brief, select **Save to My Briefs** so it is available in the synced workspace.
- [ ] Copy the **Shareable Client Answer Link** (`/c/...`) and open it on a phone or a second browser.
- [ ] On the client page, answer one question clearly, answer another with **“soon”**, select **Not sure yet** for one, then select **Confirm project details**.
- [ ] Keep the laptop's `/b/...` page visible. Wait up to about 15 seconds without refreshing; confirm the page shows **Confirmed by client**, the readiness score updates, the clear answer is confirmed, and the vague answer is flagged for clarification.

> **Judge workspace:** Ask Team Z for the demo PIN separately. A shared PIN is intentionally not published in this public repository.

### 4. Blank Resubmission (30 seconds)

- [ ] On the client page, clear the answer that was previously clear and select **Save Answers**.
- [ ] On the saved brief page, wait for the status refresh (up to 15 seconds); confirm that item returns to **Unclear**.

### 5. Cross-Device Sync (30 seconds)

- [ ] In another browser, open **My Briefs** and sign in to the same judge demo workspace.
- [ ] Confirm the saved brief appears with its client-confirmed status.
- [ ] In a fresh tab, try the same handle with an incorrect PIN and confirm the message **“Incorrect handle or PIN.”**

### 6. Paste-Back, Scope Guard, and PDF (1 minute)

- [ ] Open **2. Paste Client Reply**, select **Use sample Hinglish reply**, then select **Merge Client Reply →**. Review the updated brief and merge summary.
- [ ] Open **3. Scope Guard**, select **Use sample scope-change message**, then select **Check Against Scope →**. Review the verdict, quote verification, and **Warm**, **Swap**, and **Firm** reply cards and copy buttons.
- [ ] On the saved brief, select **Save as PDF** and confirm the print preview is clean and omits interactive buttons and decorative tape.

### 7. Cleanup (30 seconds)

- [ ] On the saved brief, select **Delete Saved Data**, then **Confirm Delete Forever**.
- [ ] Confirm the brief is removed from **My Briefs** and this browser's recent briefs.
- [ ] Reopen the old `/c/...` link and confirm it reports **Brief link not found**.

## How It Works

```text
Client Chat or Request
        |
        v
PII Masking
        |
        v
AI Request to Gemini
        |
        v
Structured JSON Validation
        |
        v
Quote Verification Against Source Text
        |
        v
Confirmed / Unclear / Missing Brief
        |
        v
Edit, Share, Export, or Scope-Check
```

### Core Rules

- **AI suggests; code decides.**
- PII is masked before an AI provider receives the text.
- AI output must be valid JSON that matches the application schema.
- A quote is only confirmed when it can be verified against the original request.
- Unverified or vague statements remain **Unclear** or move to **Missing**.

## Tech Stack

| Area | Technology |
| --- | --- |
| Frontend | Next.js 16 App Router, React 19, TypeScript |
| Styling | Tailwind CSS 4 |
| AI | Google Gemini through `@google/genai` |
| Validation | Zod |
| Storage | Upstash Redis REST or an in-memory local fallback |
| Deployment | Vercel |
| Icons | Lucide React |
| Testing | Standalone TypeScript test suites using `tsx` |

## Architecture

- The Next.js UI collects and edits the project brief.
- API routes handle AI analysis, reply merging, scope checks, saved sessions, client answers, and workspace sync.
- AI results are validated with Zod before they reach the UI.
- Quote verification compares extracted claims with source text.
- PII masking runs before the text is sent to an AI provider.
- Session links use separate random edit and client identifiers.
- Optional workspace accounts use case-sensitive handles and salted PIN hashes.

### API Routes

| Method | Route | Purpose |
| --- | --- | --- |
| `POST` | `/api/analyze` | Analyze a client request |
| `POST` | `/api/merge-reply` | Merge a pasted client reply |
| `POST` | `/api/scope-guard` | Split and verify change requests |
| `POST` | `/api/sessions` | Create a saved session |
| `GET` | `/api/sessions/[editId]` | Get a saved session |
| `POST` | `/api/sessions/[editId]/update` | Update a saved session |
| `POST` | `/api/sessions/[editId]/delete` | Delete a saved session |
| `GET` | `/api/client/[clientId]` | Load client questions |
| `POST` | `/api/client/[clientId]/answer` | Submit a client answer |
| `POST` | `/api/workspace/sync` | Sign in or synchronize a workspace |
| `GET` | `/api/workspace/briefs` | List workspace briefs |
| `POST` | `/api/workspace/link` | Link a brief to a workspace |
| `POST` | `/api/workspace/signout` | Sign out of a workspace |

## Project Structure

```text
src/
  app/
    page.tsx                 Main BriefReady workspace
    b/[editId]/page.tsx      Saved/agreed brief view
    c/[clientId]/page.tsx    Public client answer view
    api/                     Server routes for analysis and storage
  components/               Review, export, scope, and workspace UI
  hooks/
    useBriefWorkspace.ts     Main client-side workspace state
  lib/
    llm.ts                   AI provider integration
    maskPII.ts               PII masking
    pipeline.ts              Brief analysis pipeline
    schema.ts                Zod schemas and brief types
    verifyQuotes.ts          Quote verification
    scopeGuard.ts            Change-request analysis
    mergeReply.ts            Reply merging
    readiness.ts             Brief readiness calculation
    sessionStore.ts          Redis/local session storage
    workspaceAuth.ts         Workspace PIN and cookie handling
    __tests__/               Automated TypeScript test suites
public/                     Static images and assets
```

## Local Setup

### Prerequisites

- Node.js 20 or newer
- npm
- A Google Gemini API key

### 1. Clone the repository

```bash
git clone https://github.com/aryantyagi2211/briefready.git
cd briefready
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Copy the example environment file:

```bash
cp .env.example .env.local
```

On Windows Command Prompt, use:

```bat
copy .env.example .env.local
```

Configure the available variables:

| Variable | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | Yes for Gemini | Primary AI provider key |
| `GEMINI_MODEL` | No | Gemini model name |
| `OPENAI_API_KEY` | No | Optional OpenAI-compatible fallback |
| `OPENAI_MODEL` | No | Optional fallback model name |
| `UPSTASH_REDIS_REST_URL` | No | Persistent Redis storage URL |
| `UPSTASH_REDIS_REST_TOKEN` | No | Persistent Redis storage token |

Without Upstash credentials, BriefReady uses an in-memory fallback suitable only for local development.

### 4. Start the app

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## How to Use BriefReady

### 1. Analyze a request

- Enter the client conversation in the text box.
- Select the closest work type if needed.
- Select **Analyze Request**.
- Review the confirmed, unclear, and missing items.

### 2. Edit the brief

- Add or delete requirements.
- Move items between buckets.
- Correct the deliverables and exclusions.
- Add questions for details the client should confirm.

### 3. Inspect trust details

- Open **See What the AI Saw**.
- Confirm that PII is masked before AI processing.
- Check whether any extracted quote was downgraded or rejected.
- Follow a quote back to its original source text.

### 4. Share with a client

- Select **Create Client Link**.
- Send the generated `/c/...` link to the client.
- The client can answer questions without creating an account.
- Open the related `/b/...` link to see updates in the saved brief.

### 5. Merge a follow-up reply

- Open **Paste Client Reply**.
- Paste a messy WhatsApp or email reply.
- Review the proposed updates before accepting them.

### 6. Check scope changes

- Open **Scope Guard**.
- Paste one or more requested changes.
- Review quote-backed asks and unsupported assumptions.
- Use the generated **Warm**, **Swap**, or **Firm** response drafts.

### 7. Export the result

Use the export tools to:

- Copy client questions for WhatsApp
- Copy the complete brief in Markdown
- Download a `.md` file
- Export a `.json` file
- Save a print-friendly PDF

## Optional Workspace Sync

My Briefs can store a brief list with a handle and PIN:

1. Open **My Briefs**.
2. Enter a workspace handle and PIN.
3. Connect or sign in.
4. Open the same workspace from another browser using the same handle and PIN.

Handles are case-sensitive. For example, `Aryan` and `aryan` are separate workspaces.

## Testing

Run the five standalone test suites:

```bash
npx tsx src/lib/__tests__/verify.ts
npx tsx src/lib/__tests__/api-pipeline.ts
npx tsx src/lib/__tests__/session-store.ts
npx tsx src/lib/__tests__/power-upgrades.ts
npx tsx src/lib/__tests__/workspace-sync.ts
```

Run code quality and production checks:

```bash
npx tsc --noEmit
npm run lint
npm run build
```

## Privacy and Security

- Email addresses, phone numbers, and UPI IDs are masked before AI calls.
- Quote verification prevents unsupported AI statements from remaining confirmed.
- Edit and client links use separate random identifiers.
- Workspace PINs are salted and hashed.
- Workspace cookies use `HttpOnly`, `SameSite=Lax`, and `Secure` in production.
- Session data uses an in-memory fallback locally or Redis in deployed environments.

## Known Limitations

- The local rate limiter is maintained per app instance and is not shared across instances.
- Simultaneous workspace updates from multiple devices can race.
- Redis persistence is optional; local fallback data is not durable.
- BriefReady assists with project scope but does not provide legal advice.

## Future Improvements

- Browser side-panel support for WhatsApp Web, Gmail, and LinkedIn
- English and Hinglish voice-note intake
- Timestamped quotes from audio transcripts
- Change-order effort and price estimates in INR and USD
- Atomic Redis rate limiting and workspace synchronization
- Larger benchmark and evaluation dataset

## Disclaimer

BriefReady creates a working project record, not a legal contract or final quote.
