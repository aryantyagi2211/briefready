# BriefReady Side Panel (Chrome Extension)

Turn active **WhatsApp Web**, **Gmail**, or **LinkedIn Messaging** threads into quote-verified project briefs, scope checks, change orders, and Co-Pilot draft replies — directly beside your chat.

## How to Load Locally (Developer Mode)

1. Open `chrome://extensions` in Chrome (or Edge / Brave).
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select this `extension/` folder.
4. Click the **BriefReady** icon in your toolbar (pin it for quick access) to open the Side Panel.

## Supported Sites

- **WhatsApp Web** (`https://web.whatsapp.com/*`)
- **Gmail** (`https://mail.google.com/*` — open email threads)
- **LinkedIn Messaging** (`https://www.linkedin.com/*`)
- **Fallback mode:** Highlight text on any active tab and click **Read Active Tab**, or tap **Edit / Paste** inside the **Chat** tab.

## Privacy Guarantees

- **Strict permissions:** `sidePanel`, `activeTab`, `scripting`, `storage`. Zero broad wildcard host access.
- **Zero background scraping:** Content reader runs only when you click **Read Active Tab**, **Insert into Chat**, ask **Co-Pilot** on a supported tab, or enable opt-in **Live Watch** (which pauses automatically when you switch tabs or close the panel).
- **Zero auto-send:** Replies are inserted into the compose box (or copied as a fallback). Even in **Auto-Insert Draft** mode, a human always reviews and clicks Send.
- **No stored PINs:** Auto-syncs with your active `usebriefready.vercel.app` website session cookie (`credentials: 'include'`). The collapsed **Switch Account / PIN** fallback in **Workspace Sync** never stores raw PINs in `chrome.storage.local`.
- **Zero analytics or tracking.**

## Views

1. **Chat:** Opt-in site reader (`WhatsApp Web` / `Gmail` / `LinkedIn`), **Live Watch**, saved chat quick-switcher chips, thread preview with vague-term and extra-ask highlights, **Analyze Chat →**, **Load Existing Brief**, and **Voice Note ↗**.
2. **Report:** Readiness score, **Confirmed**, **Unclear / Vague**, and **Missing** cards, plus **Shareable Client Link** actions (**Copy Link**, **Open Full Brief ↗**, **Send Follow-up to Chat**).
3. **Scope:** **Scope Guard Alert**, inline **Change-Order Composer** with live GST total, and **Pending & Approved** list.
4. **Co-Pilot:** **Ask First** / **Auto-Insert Draft** toggle, fresh active-tab context reads, bulleted answers, EN/Hinglish draft reply box, and equal **Insert into Chat** / **Copy** buttons.
5. **Workspace Sync** *(header Sync icon)*: Auto-sync status for `usebriefready.vercel.app`, **Sync Now**, collapsed **Switch Account / PIN** fallback, and scrollable **My Briefs** list.
