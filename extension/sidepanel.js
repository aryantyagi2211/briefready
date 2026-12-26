'use strict';

const DEFAULT_API_BASE = 'https://usebriefready.vercel.app';
const SAMPLE_CHAT = [
  'Bhai ek simple sa modern website chahiye hamari bakery ke liye.',
  'WhatsApp order button aur menu page lagana hai. Jaldi chahiye!',
  'Budget baad mein dekh lenge, email bakery.demo@example.com.',
].join('\n');

const EXTRA_ASK_CUES = [
  'also add',
  'one more',
  'extra',
  'free mein',
  'ek aur',
  'change this too',
  'add kar do',
];

const state = {
  apiBaseUrl: DEFAULT_API_BASE,
  workspaceHandle: '',
  workspaceConnected: false,
  currentBrief: null,
  currentScopeResult: null,
  detectedExtraAskMessage: '',
  copilotMessages: [],
  liveWatchTimer: null,
  liveWatchTabId: null,
  busy: {
    analyze: false,
    scope: false,
    session: false,
    ws: false,
    copilot: false,
  },
};

const $ = (id) => document.getElementById(id);

function normalizeApiBase(raw) {
  const cleaned = String(raw || '').trim().replace(/\/+$/, '');
  if (!cleaned) return DEFAULT_API_BASE;
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
  } catch {
    // fall back below
  }
  return DEFAULT_API_BASE;
}

let toastTimer = null;
function showToast(msg) {
  const el = $('global-toast');
  el.textContent = msg;
  el.hidden = false;
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    el.hidden = true;
  }, 2600);
}

function showError(msg) {
  const el = $('global-error');
  if (!msg) {
    el.hidden = true;
    el.textContent = '';
    return;
  }
  el.textContent = msg;
  el.hidden = false;
}

function switchTab(tabName) {
  const map = {
    intake: ['tab-intake', 'panel-intake'],
    report: ['tab-report', 'panel-report'],
    scope: ['tab-scope', 'panel-scope'],
    copilot: ['tab-copilot', 'panel-copilot'],
  };
  for (const [key, [tabId, panelId]] of Object.entries(map)) {
    const active = key === tabName;
    $(tabId).classList.toggle('active', active);
    $(tabId).setAttribute('aria-selected', String(active));
    $(panelId).hidden = !active;
  }
  if (tabName === 'copilot') {
    updateCopilotContextHint();
  }
}

async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      showToast('Copied to clipboard!');
      return true;
    }
  } catch {
    // fall back to execCommand
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    if (ok) showToast('Copied to clipboard!');
    return ok;
  } catch {
    showError('Could not copy automatically. Please select and copy manually.');
    return false;
  }
}

async function getActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs && tabs[0] ? tabs[0] : null;
}

async function ensureReaderInjected(tabId) {
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ['content-reader.js'],
  });
}

async function readFromActiveTab(targetInputId) {
  showError('');
  try {
    const tab = await getActiveTab();
    if (!tab || typeof tab.id !== 'number') {
      showError('No active tab found. Paste client text directly below.');
      return;
    }
    if (
      tab.url &&
      (tab.url.startsWith('chrome://') ||
        tab.url.startsWith('edge://') ||
        tab.url.startsWith('chrome-extension://'))
    ) {
      showError('Chrome system pages cannot be read. Open WhatsApp Web, Gmail, LinkedIn, or paste text below.');
      return;
    }

    await ensureReaderInjected(tab.id);
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () =>
        window.__briefReadyReader
          ? window.__briefReadyReader.readActiveChat()
          : { ok: false, error: 'Reader unavailable on this page.' },
    });

    const payload = results && results[0] ? results[0].result : null;
    if (!payload || !payload.ok) {
      showError(
        payload?.error ||
          'Could not read messages on this tab. Highlight the text or paste it manually.'
      );
      return;
    }

    const input = $(targetInputId);
    input.value = payload.text;
    updateChatCount();
    if (targetInputId === 'chat-input') {
      updateExtraAskBanner(payload.text);
    }
    $('source-meta').textContent = `Read from ${payload.source} (${payload.text.length.toLocaleString()} chars).`;
    showToast(`Read text from ${payload.source}.`);
  } catch {
    showError(
      'Unable to read this tab (restricted site or permission not granted). Paste the message manually.'
    );
  }
}

async function insertIntoActiveChat(text) {
  showError('');
  try {
    const tab = await getActiveTab();
    if (!tab || typeof tab.id !== 'number') {
      await copyText(text);
      return;
    }
    await ensureReaderInjected(tab.id);
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (reply) =>
        window.__briefReadyReader
          ? window.__briefReadyReader.insertReply(reply)
          : { ok: false, error: 'Reader unavailable.' },
      args: [text],
    });
    const res = results && results[0] ? results[0].result : null;
    if (res && res.ok) {
      showToast('Inserted into reply box — review and press Send.');
      return;
    }
    const copied = await copyText(text);
    if (copied) {
      showToast('No compose box found — copied instead!');
    }
  } catch {
    await copyText(text);
    showToast('Could not insert on this tab — copied instead!');
  }
}

function updateChatCount() {
  const len = $('chat-input').value.length;
  $('chat-count').textContent = `${len.toLocaleString()} / 8,000`;
  updateCopilotContextHint();
}

function stopLiveWatch() {
  if (state.liveWatchTimer) {
    window.clearInterval(state.liveWatchTimer);
    state.liveWatchTimer = null;
  }
  state.liveWatchTabId = null;
  $('live-watch-toggle').checked = false;
}

async function toggleLiveWatch(checked) {
  if (!checked) {
    stopLiveWatch();
    return;
  }
  const tab = await getActiveTab().catch(() => null);
  if (!tab || typeof tab.id !== 'number') {
    stopLiveWatch();
    showError('No active tab to watch.');
    return;
  }
  state.liveWatchTabId = tab.id;
  await readFromActiveTab('chat-input');
  state.liveWatchTimer = window.setInterval(async () => {
    const active = await getActiveTab().catch(() => null);
    if (!active || active.id !== state.liveWatchTabId) {
      stopLiveWatch();
      showToast('Live Watch paused (active tab changed).');
      return;
    }
    await readFromActiveTab('chat-input');
  }, 15_000);
}

function saveSettings() {
  state.apiBaseUrl = normalizeApiBase($('api-base-url').value);
  $('api-base-url').value = state.apiBaseUrl;
  // NEVER store raw PIN in chrome.storage.local
  chrome.storage.local.set({
    apiBaseUrl: state.apiBaseUrl,
    workspaceHandle: state.workspaceHandle,
    workspaceConnected: state.workspaceConnected,
  });
}

function detectExtraAskCue(text) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  const candidates = lines.length > 0 ? [lines[lines.length - 1], ...lines.slice(-4).reverse()] : [];
  const lowerAll = String(text || '').toLowerCase();

  for (const line of candidates) {
    const lowerLine = line.toLowerCase();
    const matched = EXTRA_ASK_CUES.find((cue) => lowerLine.includes(cue));
    if (matched) {
      return { cue: matched, message: line };
    }
  }

  const fallbackCue = EXTRA_ASK_CUES.find((cue) => lowerAll.includes(cue));
  if (fallbackCue) {
    return { cue: fallbackCue, message: lines[lines.length - 1] || String(text || '').trim() };
  }
  return null;
}

function updateExtraAskBanner(text) {
  const banner = $('extra-ask-banner');
  const match = detectExtraAskCue(text);
  if (!match) {
    state.detectedExtraAskMessage = '';
    banner.hidden = true;
    return;
  }
  state.detectedExtraAskMessage = match.message;
  $('extra-ask-preview').textContent = `“${match.message.slice(0, 140)}” (matched “${match.cue}”)`;
  banner.hidden = false;
}

function renderWorkspaceStatus() {
  const badge = $('ws-status');
  const headerBadge = $('header-sync-badge');
  const headerText = $('header-sync-text');
  const signoutBtn = $('ws-signout-btn');
  if (state.workspaceConnected && state.workspaceHandle) {
    const handleLabel = state.workspaceHandle.startsWith('@')
      ? state.workspaceHandle
      : `@${state.workspaceHandle}`;
    badge.textContent = `Connected: ${state.workspaceHandle}`;
    badge.className = 'badge badge-green';
    headerText.textContent = `Synced: ${handleLabel}`;
    headerBadge.hidden = false;
    signoutBtn.hidden = false;
  } else {
    badge.textContent = 'Not connected';
    badge.className = 'badge badge-muted';
    headerBadge.hidden = true;
    signoutBtn.hidden = true;
  }
}

async function connectWorkspace() {
  if (state.busy.ws) return;
  const handle = $('ws-handle').value.trim();
  const pin = $('ws-pin').value;
  if (handle.length < 3 || pin.length < 4) {
    $('ws-msg').textContent = 'Enter a handle (3+ chars) and PIN (4–24 chars).';
    return;
  }

  state.apiBaseUrl = normalizeApiBase($('api-base-url').value);
  state.busy.ws = true;
  $('ws-connect-btn').disabled = true;
  $('ws-msg').textContent = 'Connecting...';
  try {
    const res = await fetch(`${state.apiBaseUrl}/api/workspace/sync`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ handle, pin, mode: 'auto' }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      $('ws-msg').textContent = body.error || 'Could not connect workspace.';
      return;
    }
    state.workspaceHandle = body.handle || handle;
    state.workspaceConnected = true;
    $('ws-pin').value = '';
    saveSettings();
    renderWorkspaceStatus();
    $('ws-msg').textContent = `Connected to ${state.workspaceHandle} (PIN not saved locally).`;
  } catch {
    $('ws-msg').textContent = 'Network error connecting to BriefReady API.';
  } finally {
    state.busy.ws = false;
    $('ws-connect-btn').disabled = false;
  }
}

async function disconnectWorkspace() {
  state.apiBaseUrl = normalizeApiBase($('api-base-url').value);
  try {
    await fetch(`${state.apiBaseUrl}/api/workspace/signout`, {
      method: 'POST',
      credentials: 'include',
    });
  } catch {
    // ignore network errors on signout
  }
  state.workspaceConnected = false;
  state.workspaceHandle = '';
  saveSettings();
  renderWorkspaceStatus();
  $('ws-msg').textContent = 'Disconnected.';
}

function computeSimpleReadiness(brief) {
  const confirmed = (brief.confirmed || []).length;
  const unclear = (brief.unclear || []).length;
  const missing = (brief.missing || []).length;
  const total = confirmed + unclear + missing;
  if (total === 0) return { score: 0, summary: 'No items extracted.' };
  const score = Math.round((confirmed / total) * 100);
  const summary = `${confirmed} confirmed · ${unclear} unclear · ${missing} missing`;
  return { score, summary };
}

function createActionRow(text) {
  const row = document.createElement('div');
  row.className = 'btn-row';

  const insertBtn = document.createElement('button');
  insertBtn.type = 'button';
  insertBtn.className = 'btn btn-primary btn-sm';
  insertBtn.textContent = 'Insert';
  insertBtn.addEventListener('click', () => {
    void insertIntoActiveChat(text);
  });

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'btn btn-secondary btn-sm';
  copyBtn.textContent = 'Copy';
  copyBtn.addEventListener('click', () => {
    void copyText(text);
  });

  row.append(insertBtn, copyBtn);
  return row;
}

function renderBucketList(listId, countId, items) {
  const list = $(listId);
  list.textContent = '';
  $(countId).textContent = String(items.length);

  if (items.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'hint';
    empty.textContent = 'None.';
    list.appendChild(empty);
    return;
  }

  for (const item of items) {
    const li = document.createElement('li');
    li.className = 'item';

    const label = document.createElement('strong');
    label.textContent = item.label || '';
    li.appendChild(label);

    if (item.note) {
      const note = document.createElement('span');
      note.className = 'hint';
      note.textContent = item.note;
      li.appendChild(note);
    }

    if (item.quote && item.quote.text) {
      const q = document.createElement('span');
      q.className = item.quote.verified
        ? 'item-quote'
        : 'item-quote item-quote-unverified';
      q.textContent = `${item.quote.verified ? 'Verified' : 'Unverified'}: “${item.quote.text}”`;
      li.appendChild(q);
    }

    list.appendChild(li);
  }
}

function renderReport(brief) {
  $('report-empty').hidden = true;
  $('report-content').hidden = false;
  $('session-links').hidden = true;
  $('scope-prereq').textContent = 'Comparing new client asks against your analyzed brief.';

  const readiness = computeSimpleReadiness(brief);
  $('readiness-pct').textContent = `${readiness.score}%`;
  $('readiness-bar').style.width = `${readiness.score}%`;
  $('readiness-summary').textContent = readiness.summary;

  const vagueTerms = brief.vagueTerms || [];
  const vagueCard = $('vague-card');
  const vagueList = $('vague-list');
  vagueList.textContent = '';
  if (vagueTerms.length > 0) {
    vagueCard.hidden = false;
    for (const v of vagueTerms) {
      const chip = document.createElement('span');
      chip.className = 'chip chip-amber';
      chip.textContent = v.term;
      chip.title = v.prompt || '';
      vagueList.appendChild(chip);
    }
  } else {
    vagueCard.hidden = true;
  }

  renderBucketList('list-confirmed', 'count-confirmed', brief.confirmed || []);
  renderBucketList('list-unclear', 'count-unclear', brief.unclear || []);
  renderBucketList('list-missing', 'count-missing', brief.missing || []);

  const qList = $('list-questions');
  qList.textContent = '';
  const questions = (brief.questions || []).slice().sort((a, b) => a.priority - b.priority);
  if (questions.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'hint';
    empty.textContent = 'No open questions.';
    qList.appendChild(empty);
  } else {
    for (const q of questions) {
      const li = document.createElement('li');
      li.className = 'item';
      const txt = document.createElement('span');
      txt.textContent = `${q.priority === 1 ? '[Key] ' : ''}${q.question}`;
      li.appendChild(txt);
      li.appendChild(createActionRow(q.question));
      qList.appendChild(li);
    }
  }
}

async function analyzeRequest() {
  if (state.busy.analyze) return;
  showError('');
  const requestText = $('chat-input').value.trim();
  if (requestText.length < 5) {
    showError('Enter or read at least 5 characters of client text first.');
    return;
  }

  state.apiBaseUrl = normalizeApiBase($('api-base-url').value);
  state.busy.analyze = true;
  $('analyze-btn').disabled = true;
  $('analyze-btn').textContent = 'Analyzing...';

  try {
    const res = await fetch(`${state.apiBaseUrl}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestText, workType: 'auto' }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      showError(body.error || 'Could not analyze request. Check API URL and server status.');
      return;
    }
    state.currentBrief = body;
    renderReport(body);
    switchTab('report');
  } catch {
    showError('Network error reaching BriefReady API. Check Settings → API Base URL.');
  } finally {
    state.busy.analyze = false;
    $('analyze-btn').disabled = false;
    $('analyze-btn').textContent = 'Analyze Request →';
  }
}

function buildLinkRow(label, url) {
  const wrap = document.createElement('div');
  wrap.className = 'field';
  const lbl = document.createElement('label');
  lbl.textContent = label;
  const row = document.createElement('div');
  row.className = 'link-row';

  const input = document.createElement('input');
  input.type = 'text';
  input.readOnly = true;
  input.value = url;

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'btn btn-secondary btn-sm';
  copyBtn.textContent = 'Copy';
  copyBtn.addEventListener('click', () => {
    void copyText(url);
  });

  const openBtn = document.createElement('button');
  openBtn.type = 'button';
  openBtn.className = 'btn btn-primary btn-sm';
  openBtn.textContent = 'Open';
  openBtn.addEventListener('click', () => {
    chrome.tabs.create({ url });
  });

  row.append(input, copyBtn, openBtn);
  wrap.append(lbl, row);
  return wrap;
}

async function createAgreedBrief() {
  if (!state.currentBrief || state.busy.session) return;
  showError('');
  state.apiBaseUrl = normalizeApiBase($('api-base-url').value);
  state.busy.session = true;
  $('create-brief-btn').disabled = true;
  $('create-brief-btn').textContent = 'Saving brief...';

  try {
    const res = await fetch(`${state.apiBaseUrl}/api/sessions`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ brief: state.currentBrief }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.editId || !body.clientId) {
      showError(body.error || 'Could not save agreed brief.');
      return;
    }

    if (state.workspaceConnected) {
      fetch(`${state.apiBaseUrl}/api/workspace/link`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ editId: body.editId }),
      }).catch(() => {
        // Non-fatal if workspace cookie expired
      });
    }

    const box = $('session-links');
    box.textContent = '';
    box.appendChild(
      buildLinkRow('Owner Edit Link', `${state.apiBaseUrl}${body.editPath}`)
    );
    box.appendChild(
      buildLinkRow('Client Approval Link', `${state.apiBaseUrl}${body.clientPath}`)
    );
    box.hidden = false;
    showToast('Agreed brief saved!');
  } catch {
    showError('Network error while saving agreed brief.');
  } finally {
    state.busy.session = false;
    $('create-brief-btn').disabled = false;
    $('create-brief-btn').textContent = 'Create Agreed Brief';
  }
}

async function checkScope() {
  if (state.busy.scope) return;
  showError('');
  if (!state.currentBrief) {
    showError('Analyze a brief in Live Brief first so Scope Guard can compare against it.');
    return;
  }
  const clientMessage = $('scope-input').value.trim();
  if (clientMessage.length < 2) {
    showError('Enter or read the latest client message to check scope.');
    return;
  }

  state.apiBaseUrl = normalizeApiBase($('api-base-url').value);
  state.busy.scope = true;
  $('scope-check-btn').disabled = true;
  $('scope-check-btn').textContent = 'Checking...';

  try {
    const res = await fetch(`${state.apiBaseUrl}/api/scope-guard`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ brief: state.currentBrief, clientMessage }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      showError(body.error || 'Could not run Scope Guard.');
      return;
    }

    const banner = $('scope-verdict-banner');
    const verdictMap = {
      in_scope: ['IN SCOPE', 'badge-green'],
      out_of_scope: ['OUT OF SCOPE', 'badge-rose'],
      unclear: ['UNCLEAR', 'badge-amber'],
    };
    const [label, cls] = verdictMap[body.overallVerdict] || ['UNCLEAR', 'badge-amber'];
    banner.textContent = label;
    banner.className = `badge-banner ${cls}`;

    const asksEl = $('scope-asks');
    asksEl.textContent = '';
    for (const ask of body.asks || []) {
      const card = document.createElement('div');
      card.className = 'card';
      const title = document.createElement('strong');
      title.textContent = ask.ask || '';
      const reason = document.createElement('p');
      reason.className = 'hint';
      reason.textContent = ask.reason || '';
      card.append(title, reason);
      asksEl.appendChild(card);
    }

    const repliesEl = $('scope-replies');
    repliesEl.textContent = '';
    for (const [key, title, clsName] of [
      ['warm', 'Warm reply', 'reply-warm'],
      ['swap', 'Swap reply', 'reply-swap'],
      ['firm', 'Firm reply', 'reply-firm'],
    ]) {
      const text = body.replies && body.replies[key] ? body.replies[key] : '';
      if (!text) continue;
      const card = document.createElement('div');
      card.className = `reply-card ${clsName}`;
      const h = document.createElement('strong');
      h.textContent = title;
      const p = document.createElement('span');
      p.textContent = text;
      card.append(h, p, createActionRow(text));
      repliesEl.appendChild(card);
    }

    $('scope-results').hidden = false;
  } catch {
    showError('Network error running Scope Guard.');
  } finally {
    state.busy.scope = false;
    $('scope-check-btn').disabled = false;
    $('scope-check-btn').textContent = 'Check Scope →';
  }
}

function buildBriefSummaryText(brief) {
  if (!brief) return '';
  const sections = [];
  const pushList = (title, items, picker) => {
    if (!Array.isArray(items) || items.length === 0) return;
    sections.push(`${title}:\n${items.map((x) => `- ${picker(x)}`).join('\n')}`);
  };
  pushList('Confirmed', brief.confirmed, (i) => i.label || '');
  pushList('Unclear', brief.unclear, (i) => i.label || '');
  pushList('Missing', brief.missing, (i) => i.label || '');
  pushList('Deliverables', brief.deliverables, (d) => d.text || '');
  pushList('Not Included', brief.notIncluded, (e) => e.text || '');
  pushList('Open Questions', brief.questions, (q) => q.question || '');
  return sections.join('\n\n').slice(0, 4000);
}

function updateCopilotContextHint() {
  const chatLen = $('chat-input').value.trim().length;
  const hasBrief = Boolean(state.currentBrief);
  const parts = [];
  parts.push(
    chatLen > 0
      ? `Chat loaded (${chatLen.toLocaleString()} chars)`
      : 'No chat loaded yet'
  );
  if (hasBrief) parts.push('+ analyzed brief summary');
  $('copilot-context').textContent = `${parts.join(' ')} · PII masked before AI. Never sends automatically.`;
}

function renderCopilotThread() {
  const thread = $('copilot-thread');
  thread.textContent = '';
  $('copilot-clear-btn').hidden = state.copilotMessages.length === 0;

  for (const msg of state.copilotMessages) {
    const bubble = document.createElement('article');
    if (msg.role === 'user') {
      bubble.className = 'copilot-msg copilot-msg-user';
      const lbl = document.createElement('span');
      lbl.className = 'copilot-label';
      lbl.textContent = 'You';
      const body = document.createElement('span');
      body.textContent = msg.text;
      bubble.append(lbl, body);
    } else {
      bubble.className = 'copilot-msg copilot-msg-assistant';
      const header = document.createElement('div');
      header.className = 'row-between';
      const lbl = document.createElement('span');
      lbl.className = 'copilot-label';
      lbl.textContent = 'Co-Pilot';
      header.appendChild(lbl);

      if (msg.tone && msg.tone !== 'none') {
        const toneBadge = document.createElement('span');
        toneBadge.className =
          msg.tone === 'firm'
            ? 'badge badge-rose'
            : msg.tone === 'neutral'
              ? 'badge badge-muted'
              : 'badge badge-green';
        toneBadge.textContent = msg.tone;
        header.appendChild(toneBadge);
      }

      const body = document.createElement('span');
      body.textContent = msg.answer;
      bubble.append(header, body);

      if (msg.suggestedReply) {
        const card = document.createElement('div');
        card.className =
          msg.tone === 'firm'
            ? 'copilot-reply-card copilot-reply-card-firm'
            : msg.tone === 'neutral'
              ? 'copilot-reply-card copilot-reply-card-neutral'
              : 'copilot-reply-card';

        const cardLbl = document.createElement('span');
        cardLbl.className = 'copilot-label';
        cardLbl.textContent = 'Reply for Client';

        const replyText = document.createElement('span');
        replyText.textContent = msg.suggestedReply;

        const row = document.createElement('div');
        row.className = 'btn-row';

        const insertBtn = document.createElement('button');
        insertBtn.type = 'button';
        insertBtn.className = 'btn btn-primary btn-sm';
        insertBtn.textContent = 'Insert into Chat';
        insertBtn.addEventListener('click', () => {
          void insertIntoActiveChat(msg.suggestedReply);
        });

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'btn btn-secondary btn-sm';
        copyBtn.textContent = 'Copy';
        copyBtn.addEventListener('click', () => {
          void copyText(msg.suggestedReply);
        });

        row.append(insertBtn, copyBtn);
        card.append(cardLbl, replyText, row);
        bubble.appendChild(card);
      }
    }

    thread.appendChild(bubble);
  }
}

async function askCopilot(presetQuestion) {
  if (state.busy.copilot) return;
  showError('');

  const input = $('copilot-input');
  const question = String(presetQuestion !== undefined ? presetQuestion : input.value).trim();
  if (!question) {
    showError('Enter a question for Co-Pilot first.');
    return;
  }

  const chatText = $('chat-input').value.trim();
  const briefSummary = buildBriefSummaryText(state.currentBrief);
  if (!chatText && !briefSummary) {
    showError('Load or paste a client chat first before asking Co-Pilot.');
    return;
  }
  const workType = (state.currentBrief && state.currentBrief.workType) || 'auto';

  state.apiBaseUrl = normalizeApiBase($('api-base-url').value);
  state.busy.copilot = true;
  $('copilot-ask-btn').disabled = true;
  $('copilot-ask-btn').textContent = 'Thinking…';
  document.querySelectorAll('.copilot-chip').forEach((btn) => {
    btn.disabled = true;
  });

  state.copilotMessages.push({ role: 'user', text: question });
  if (presetQuestion === undefined) {
    input.value = '';
  }
  renderCopilotThread();

  try {
    const res = await fetch(`${state.apiBaseUrl}/api/assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chatText,
        question,
        briefSummary: briefSummary || undefined,
        workType,
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      showError(body.error || 'Co-Pilot could not answer right now.');
      state.copilotMessages.pop();
      renderCopilotThread();
      return;
    }

    state.copilotMessages.push({
      role: 'assistant',
      answer: String(body.answer || 'Not mentioned in chat.'),
      suggestedReply: String(body.suggestedReply || '').trim(),
      tone: String(body.tone || 'none'),
    });
    renderCopilotThread();
  } catch {
    showError('Network error reaching BriefReady Co-Pilot. Check Settings → API Base URL.');
    state.copilotMessages.pop();
    renderCopilotThread();
  } finally {
    state.busy.copilot = false;
    $('copilot-ask-btn').disabled = false;
    $('copilot-ask-btn').textContent = 'Ask →';
    document.querySelectorAll('.copilot-chip').forEach((btn) => {
      btn.disabled = false;
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  chrome.storage.local.get(
    ['apiBaseUrl', 'workspaceHandle', 'workspaceConnected'],
    (stored) => {
      state.apiBaseUrl = normalizeApiBase(stored.apiBaseUrl || DEFAULT_API_BASE);
      state.workspaceHandle = String(stored.workspaceHandle || '');
      state.workspaceConnected = Boolean(stored.workspaceConnected);
      $('api-base-url').value = state.apiBaseUrl;
      $('ws-handle').value = state.workspaceHandle;
      renderWorkspaceStatus();
    }
  );

  $('settings-toggle').addEventListener('click', () => {
    const panel = $('settings-panel');
    const nextHidden = !panel.hidden;
    panel.hidden = nextHidden;
    $('settings-toggle').setAttribute('aria-expanded', String(!nextHidden));
  });

  $('api-base-url').addEventListener('change', saveSettings);
  $('preset-prod').addEventListener('click', () => {
    $('api-base-url').value = DEFAULT_API_BASE;
    saveSettings();
    showToast('Switched to Production URL.');
  });
  $('preset-local').addEventListener('click', () => {
    $('api-base-url').value = 'http://localhost:3000';
    saveSettings();
    showToast('Switched to http://localhost:3000.');
  });

  $('ws-connect-btn').addEventListener('click', () => {
    void connectWorkspace();
  });
  $('ws-signout-btn').addEventListener('click', () => {
    void disconnectWorkspace();
  });

  $('tab-intake').addEventListener('click', () => switchTab('intake'));
  $('tab-report').addEventListener('click', () => switchTab('report'));
  $('tab-scope').addEventListener('click', () => switchTab('scope'));
  $('tab-copilot').addEventListener('click', () => switchTab('copilot'));

  $('copilot-ask-btn').addEventListener('click', () => {
    void askCopilot();
  });
  $('copilot-input').addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && !ev.shiftKey) {
      ev.preventDefault();
      void askCopilot();
    }
  });
  $('copilot-clear-btn').addEventListener('click', () => {
    state.copilotMessages = [];
    renderCopilotThread();
  });
  document.querySelectorAll('.copilot-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = btn.getAttribute('data-question') || '';
      if (q) void askCopilot(q);
    });
  });

  $('read-chat-btn').addEventListener('click', () => {
    void readFromActiveTab('chat-input');
  });
  $('load-sample-btn').addEventListener('click', () => {
    $('chat-input').value = SAMPLE_CHAT;
    updateChatCount();
    updateExtraAskBanner(SAMPLE_CHAT);
    $('source-meta').textContent = 'Loaded built-in EN/Hinglish sample chat.';
  });
  $('extra-ask-dismiss').addEventListener('click', () => {
    $('extra-ask-banner').hidden = true;
  });
  $('extra-ask-check-btn').addEventListener('click', () => {
    if (state.detectedExtraAskMessage) {
      $('scope-input').value = state.detectedExtraAskMessage;
    }
    $('extra-ask-banner').hidden = true;
    switchTab('scope');
  });
  $('live-watch-toggle').addEventListener('change', (ev) => {
    void toggleLiveWatch(ev.target.checked);
  });
  $('chat-input').addEventListener('input', updateChatCount);
  $('analyze-btn').addEventListener('click', () => {
    void analyzeRequest();
  });
  $('create-brief-btn').addEventListener('click', () => {
    void createAgreedBrief();
  });
  $('scope-read-btn').addEventListener('click', () => {
    void readFromActiveTab('scope-input');
  });
  $('scope-check-btn').addEventListener('click', () => {
    void checkScope();
  });

  window.addEventListener('unload', stopLiveWatch);
});
