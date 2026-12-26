# BriefReady Chrome Side-Panel Extension (Manifest V3)

Zero-build vanilla HTML/CSS/JS Chrome Side Panel that connects **WhatsApp Web**, **Gmail**, and **LinkedIn Messaging** directly to BriefReady and `My Briefs`.

## 4-Step Unpacked Install (15 seconds)

1. Open `chrome://extensions` in Google Chrome.
2. Turn on **Developer mode** (top-right toggle).
3. Click **Load unpacked**.
4. Select the `extension/` folder inside this repo (or extract `briefready-extension.zip` and select that folder).

Click the BriefReady toolbar icon to open the Side Panel.

## Supported Sites

- **WhatsApp Web** (`https://web.whatsapp.com/*`)
- **Gmail** (`https://mail.google.com/*` — open email threads)
- **LinkedIn Messaging** (`https://www.linkedin.com/*`)
- **Fallback mode:** Highlight text on any active tab and click **Read Active Chat**, or paste text directly inside the Side Panel.

## Privacy Guarantees

- **Strict permissions:** `sidePanel`, `activeTab`, `scripting`, `storage`. No `<all_urls>`.
- **Zero background scraping:** Content reader runs only when you click **Read Active Chat**, **Insert**, or enable opt-in **Live Watch (15s)** (which pauses automatically when you switch tabs or close the panel).
- **Zero auto-send:** Replies are inserted into the compose box (or copied as a fallback). You always review and click Send yourself.
- **No stored PINs:** Connecting `My Briefs` calls `POST /api/workspace/sync` and stores only your handle/connection state in `chrome.storage.local` — never your raw PIN.
- **Zero analytics or tracking.**

## 60-Second Test Flow (with or without WhatsApp Web)

1. Open the Side Panel from the Chrome toolbar.
2. *(Optional)* Click **Settings** to switch between `https://usebriefready.vercel.app` and `http://localhost:3000`, or connect your **My Briefs** handle + PIN.
3. In **Live Brief**, either open a chat and click **Read Active Chat**, or click **Load Sample** if WhatsApp Web isn't open.
4. Click **Analyze Request →** to inspect Readiness %, Confirmed/Unclear/Missing buckets, vague-word badges, and Suggested Questions (each with **Insert** + **Copy**).
5. Click **Create Agreed Brief** to generate saved `/b/[editId]` and `/c/[clientId]` links (automatically linked to `My Briefs` if connected).
6. Open **Scope Guard**, paste a follow-up ask, and click **Check Scope →** to get **Warm / Swap / Firm** replies ready to insert or copy.
