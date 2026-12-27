'use strict';

// Hardcoded production API base URL (no localhost/API switcher in UI).
const API_BASE = 'https://usebriefready.vercel.app';
const MAX_SAVED_CHATS = 15;
const SVG_NS = 'http://www.w3.org/2000/svg';

const SAMPLE_CHAT = [
  'Client: Bhaiya ek simple sa modern website banana hai Jaipur Bakery ke liye. Menu aur cake gallery dikhani hai.',
  'You: Got it! Will orders come on WhatsApp or online checkout?',
  'Client: WhatsApp pe order aaye, aur soon chahiye. Also add online payment gateway if possible.',
].join('\n');

const VAGUE_TERM_PATTERNS = [
  'simple sa',
  'simple',
  'modern',
  'clean',
  'professional',
  'premium',
  'soon',
  'asap',
  'jaldi',
  'baad mein',
  'baad me',
  'dekh lenge',
  'maybe',
  'etc',
  'something like',
  'minimal',
  'small change',
  'quick tweak',
  'urgent',
  'flexible',
];

const EXTRA_ASK_CUES = [
  'also add',
  'one more',
  'extra',
  'free mein',
  'ek aur',
  'change this too',
  'add kar do',
  'payment gateway',
  'live tracking',
  'delivery tracking',
];

const HINGLISH_CUES = [
  'bhai',
  'bhaiya',
  'aap',
  'aapke',
  'karenge',
  'karein',
  'kar dein',
  'chahiye',
  'pehle',
  'baad',
  'bata',
  'bhej',
  'saath',
  'mein',
  'hain',
  'hai',
  'nahi',
  'jaldi',
  'cheezein',
];

const state = {
  activeTab: 'chat',
  lastMainTab: 'chat',
  inSyncView: false,
  workspaceHandle: '',
  workspaceConnected: false,
  workspaceBriefs: [],
  currentChatKey: 'default',
  currentSiteLabel: 'Paste or Open Chat',
  currentSiteSupported: false,
  savedChats: {},
  currentBrief: null,
  currentEditId: null,
  currentClientId: null,
  currentScopeResult: null,
  changeOrders: [],
  detectedExtraAskMessage: '',
  copilotMode: 'ask',
  copilotMessages: [],
  liveWatchTimer: null,
  liveWatchTabId: null,
  lastWatchHash: '',
  lastWatchLineCount: 0,
  busy: {
    analyze: false,
    scope: false,
    session: false,
    ws: false,
    briefs: false,
    copilot: false,
    co: false,
  },
};

const $ = (id) => document.getElementById(id);

function createSvgIcon(paths, className) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  if (className) svg.setAttribute('class', className);
  for (const def of paths) {
    const el = document.createElementNS(SVG_NS, def.tag || 'path');
    for (const [k, v] of Object.entries(def.attrs)) {
      el.setAttribute(k, v);
    }
    svg.appendChild(el);
  }
  return svg;
}

const SPARKLE_ICON_PATHS = [
  {
    tag: 'path',
    attrs: {
      d: 'm12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z',
    },
  },
];

const REPLY_ICON_PATHS = [
  { tag: 'polyline', attrs: { points: '9 17 4 12 9 7' } },
  { tag: 'path', attrs: { d: 'M20 18v-2a4 4 0 0 0-4-4H4' } },
];

const COPY_ICON_PATHS = [
  { tag: 'rect', attrs: { width: '14', height: '14', x: '8', y: '8', rx: '2', ry: '2' } },
  { tag: 'path', attrs: { d: 'M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2' } },
];

const PLAY_ICON_PATHS = [
  { tag: 'polygon', attrs: { points: '6 3 20 12 6 21 6 3' } },
];

const PAUSE_ICON_PATHS = [
  { tag: 'rect', attrs: { x: '6', y: '4', width: '4', height: '16', rx: '1' } },
  { tag: 'rect', attrs: { x: '14', y: '4', width: '4', height: '16', rx: '1' } },
];

function hashText(text) {
  let hash = 5381;
  const s = String(text || '');
  for (let i = 0; i < s.length; i += 1) {
    hash = ((hash << 5) + hash) ^ s.charCodeAt(i);
  }
  return (hash >>> 0).toString(16);
}

function countNonEmptyLines(text) {
  return String(text || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean).length;
}

function detectSupportedSite(urlStr) {
  if (!urlStr) return { supported: false, source: 'manual', label: 'Paste or Open Chat' };
  try {
    const u = new URL(urlStr);
    if (u.hostname === 'web.whatsapp.com') {
      return { supported: true, source: 'whatsapp', label: 'WhatsApp Web' };
    }
    if (u.hostname === 'mail.google.com') {
      return { supported: true, source: 'gmail', label: 'Gmail' };
    }
    if (u.hostname === 'www.linkedin.com' || u.hostname.endsWith('.linkedin.com')) {
      return { supported: true, source: 'linkedin', label: 'LinkedIn' };
    }
  } catch {
    // ignore malformed URL
  }
  return { supported: false, source: 'manual', label: 'Paste or Open Chat' };
}

function getChatKeyFromUrl(urlStr) {
  if (!urlStr) return 'default';
  try {
    const u = new URL(urlStr);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return 'default';
    if (u.hostname === 'mail.google.com') {
      return `${u.hostname}${(u.hash || '').slice(0, 64)}`;
    }
    if (u.hostname === 'web.whatsapp.com') {
      return u.hostname;
    }
    return `${u.hostname}${u.pathname}`.slice(0, 120);
  } catch {
    return 'default';
  }
}

function deriveChatLabel(key, entry) {
  if (entry && entry.label) return entry.label;
  if (key === 'default') return 'Draft Chat';
  if (key.startsWith('web.whatsapp.com')) return 'WhatsApp Chat';
  if (key.startsWith('mail.google.com')) return 'Gmail Thread';
  if (key.includes('linkedin.com')) return 'LinkedIn Chat';
  const text = entry && entry.chatText ? entry.chatText.trim() : '';
  if (text) {
    return text.split(/\r?\n/, 1)[0].replace(/^(client|you)(\s*\([^)]+\))?:\s*/i, '').slice(0, 22) || 'Saved Chat';
  }
  return key.slice(0, 18);
}

function deriveBriefTitle(brief) {
  if (!brief || !brief.originalRequest) return 'Active Brief';
  const firstLine = String(brief.originalRequest).trim().split(/\r?\n/, 1)[0] || '';
  const cleaned = firstLine.replace(/^(client|you)(\s*\([^)]+\))?:\s*/i, '').trim();
  return cleaned.length > 26 ? `${cleaned.slice(0, 26)}…` : cleaned || 'Active Brief';
}

function formatRelativeTime(isoStr) {
  if (!isoStr) return 'Recently';
  const ts = Date.parse(isoStr);
  if (!Number.isFinite(ts)) return 'Recently';
  const diffSec = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Updated just now';
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `Updated ${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `Updated ${diffHr}h ago`;
  const diffDays = Math.round(diffHr / 24);
  if (diffDays === 1) return 'Updated yesterday';
  return `Updated ${diffDays}d ago`;
}

function isHinglishText(text) {
  const lower = String(text || '').toLowerCase();
  let hits = 0;
  for (const cue of HINGLISH_CUES) {
    if (lower.includes(cue)) hits += 1;
    if (hits >= 2) return true;
  }
  return false;
}

function formatMoney(amount, currency) {
  const safe = Number.isFinite(amount) ? amount : 0;
  const hasDecimals = Math.abs(safe - Math.round(safe)) > 0.001;
  const locale = currency === 'USD' ? 'en-US' : 'en-IN';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: currency === 'USD' ? 'USD' : 'INR',
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(safe);
}

let toastTimer = null;
function showToast(msg) {
  const el = $('global-toast');
  const txt = $('global-toast-text');
  txt.textContent = msg;
  el.hidden = false;
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    el.hidden = true;
  }, 2800);
}

function showError(msg) {
  const el = $('global-error');
  const txt = $('global-error-text');
  if (!msg) {
    el.hidden = true;
    txt.textContent = '';
    return;
  }
  txt.textContent = msg;
  el.hidden = false;
}

function showSessionExpired(show) {
  $('session-expired-banner').hidden = !show;
}

/* ========================= NAVIGATION ========================= */
function switchTab(tabName) {
  const map = {
    chat: ['tab-chat', 'panel-chat'],
    report: ['tab-report', 'panel-report'],
    scope: ['tab-scope', 'panel-scope'],
    copilot: ['tab-copilot', 'panel-copilot'],
  };
  if (!map[tabName]) return;

  // Auto-clear transient read/validation errors when switching tabs
  if (state.activeTab !== tabName) {
    showError('');
  }

  state.inSyncView = false;
  state.activeTab = tabName;
  state.lastMainTab = tabName;

  $('main-header').hidden = false;
  $('main-tabs').hidden = false;
  $('sync-header').hidden = true;
  $('panel-sync').hidden = true;

  for (const [key, [tabId, panelId]] of Object.entries(map)) {
    const active = key === tabName;
    $(tabId).classList.toggle('active', active);
    $(tabId).setAttribute('aria-selected', String(active));
    $(panelId).hidden = !active;
  }

  if (tabName === 'copilot') {
    renderCopilotStream();
  }
  if (tabName === 'scope') {
    updateChangeOrderTotal();
  }
}

function openSyncView() {
  state.inSyncView = true;
  $('main-header').hidden = true;
  $('main-tabs').hidden = true;
  $('panel-chat').hidden = true;
  $('panel-report').hidden = true;
  $('panel-scope').hidden = true;
  $('panel-copilot').hidden = true;

  $('sync-header').hidden = false;
  $('panel-sync').hidden = false;
  void fetchWorkspaceBriefs({ silentOnSignedOut: true });
}

function closeSyncView() {
  switchTab(state.lastMainTab || 'chat');
}

/* ========================= CLIPBOARD & ACTIVE TAB ========================= */
async function copyText(text, successMsg) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      showToast(successMsg || 'Copied to clipboard!');
      return true;
    }
  } catch {
    // fallback below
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
    if (ok) showToast(successMsg || 'Copied to clipboard!');
    return ok;
  } catch {
    showError('Could not copy automatically. Please copy manually.');
    return false;
  }
}

async function getActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs && tabs[0] ? tabs[0] : null;
}

async function refreshSiteIndicator() {
  const tab = await getActiveTab().catch(() => null);
  const info = detectSupportedSite(tab && tab.url ? tab.url : '');
  state.currentSiteLabel = info.label;
  state.currentSiteSupported = info.supported;

  const pill = $('site-pill');
  const txt = $('site-pill-text');
  txt.textContent = info.label;
  pill.className = info.supported
    ? 'status-pill status-pill-green'
    : 'status-pill status-pill-muted';
  return tab;
}

async function ensureReaderInjected(tabId) {
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ['content-reader.js'],
  });
}

async function readFromActiveTab(targetInputId, options = {}) {
  const { silent = false, isLiveTick = false } = options;
  if (!silent && !isLiveTick) showError('');

  try {
    const tab = await refreshSiteIndicator();
    if (!tab || typeof tab.id !== 'number') {
      if (!silent && !isLiveTick) {
        showError('No active tab found. Tap Edit / Paste to enter chat text.');
      }
      return { ok: false, text: '' };
    }

    if (
      tab.url &&
      (tab.url.startsWith('chrome://') ||
        tab.url.startsWith('edge://') ||
        tab.url.startsWith('chrome-extension://'))
    ) {
      if (!silent && !isLiveTick) {
        showError('Browser system pages cannot be read. Open WhatsApp Web, Gmail, or LinkedIn.');
      }
      return { ok: false, text: '' };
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
      if (!silent && !isLiveTick) {
        showError(
          (payload && payload.error) ||
            'Could not read messages on this tab. Highlight the text or paste it manually.'
        );
      }
      return { ok: false, text: '' };
    }

    const siteInfo = detectSupportedSite(payload.url || tab.url);
    if (siteInfo.supported) {
      state.currentSiteLabel = siteInfo.label;
      state.currentSiteSupported = true;
      $('site-pill-text').textContent = siteInfo.label;
      $('site-pill').className = 'status-pill status-pill-green';
    }

    if (targetInputId === 'chat-input') {
      state.currentChatKey = getChatKeyFromUrl(payload.url || tab.url);
    }

    const input = $(targetInputId);
    input.value = payload.text;
    updateChatCount();

    if (targetInputId === 'chat-input') {
      renderThreadPreview(payload.text);
      updateExtraAskBanner(payload.text);
      updateLiveDiff(payload.text, isLiveTick);
      saveCurrentChatDraft();
      renderSavedChatsRow();
    }

    if (!silent && !isLiveTick) {
      showToast(`Read active messages from ${siteInfo.supported ? siteInfo.label : payload.source}.`);
    }
    return { ok: true, text: payload.text, source: payload.source };
  } catch {
    if (!silent && !isLiveTick) {
      showError('Unable to read this tab. Open WhatsApp Web, Gmail, or LinkedIn — or paste manually.');
    }
    return { ok: false, text: '' };
  }
}

async function insertIntoActiveChat(text, options = {}) {
  const { fallbackCopy = true, toastPrefix = '' } = options;
  showError('');
  try {
    const tab = await getActiveTab();
    if (!tab || typeof tab.id !== 'number') {
      if (fallbackCopy) await copyText(text, 'Copied! Paste it into your client chat.');
      return false;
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
      showToast(
        toastPrefix
          ? `${toastPrefix} — review and press Send.`
          : 'Inserted into reply box — review and press Send.'
      );
      return true;
    }
    if (fallbackCopy) {
      await copyText(text, 'No reply box detected — copied to clipboard!');
    }
    return false;
  } catch {
    if (fallbackCopy) {
      await copyText(text, 'Could not insert on this tab — copied to clipboard!');
    }
    return false;
  }
}

/* ========================= STORAGE (NO RAW PIN!) ========================= */
function persistWorkspaceMeta() {
  // Never store raw credentials or PINs in chrome.storage.local
  chrome.storage.local.set({
    workspaceHandle: state.workspaceHandle,
    workspaceConnected: state.workspaceConnected,
    copilotMode: state.copilotMode,
  });
}

function persistSavedChats() {
  const entries = Object.entries(state.savedChats).sort(
    (a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0)
  );
  const trimmed = {};
  for (const [k, v] of entries.slice(0, MAX_SAVED_CHATS)) {
    trimmed[k] = v;
  }
  state.savedChats = trimmed;
  // Saved chats never contain workspace credentials
  chrome.storage.local.set({
    savedChats: state.savedChats,
  });
}

function saveCurrentChatDraft() {
  const key = state.currentChatKey || 'default';
  const chatText = $('chat-input').value;
  if (!chatText && !state.currentBrief && !state.currentEditId) return;

  const existing = state.savedChats[key] || {};
  state.savedChats[key] = {
    label: existing.label || deriveChatLabel(key, { chatText }),
    chatText: chatText.slice(0, 8000),
    brief: state.currentBrief || null,
    editId: state.currentEditId || null,
    clientId: state.currentClientId || null,
    updatedAt: Date.now(),
  };
  persistSavedChats();
}

function restoreChatForKey(key) {
  state.currentChatKey = key || 'default';
  const entry = state.savedChats[state.currentChatKey];
  if (!entry) {
    renderThreadPreview('');
    renderSavedChatsRow();
    return;
  }

  $('chat-input').value = entry.chatText || '';
  updateChatCount();
  renderThreadPreview(entry.chatText || '');
  updateExtraAskBanner(entry.chatText || '');

  if (entry.brief) {
    state.currentBrief = entry.brief;
    state.currentEditId = entry.editId || null;
    state.currentClientId = entry.clientId || null;
    renderReport(entry.brief);
    updateReportLinkUI();
    if (state.currentEditId) {
      void fetchChangeOrders(state.currentEditId);
    }
  }
  renderSavedChatsRow();
}

function startNewChatDraft() {
  saveCurrentChatDraft();
  state.currentChatKey = `draft-${Date.now()}`;
  state.currentBrief = null;
  state.currentEditId = null;
  state.currentClientId = null;
  state.currentScopeResult = null;
  state.changeOrders = [];
  state.copilotMessages = [];
  state.detectedExtraAskMessage = '';

  $('chat-input').value = '';
  $('scope-input').value = '';
  updateChatCount();
  renderThreadPreview('');
  $('extra-ask-banner').hidden = true;
  $('report-empty').hidden = false;
  $('report-content').hidden = true;
  $('co-created-box').hidden = true;
  $('raw-editor-wrap').hidden = false;
  $('toggle-raw-edit-btn').setAttribute('aria-expanded', 'true');
  renderChangeOrdersList();
  renderCopilotStream();
  renderSavedChatsRow();
  $('chat-input').focus();
}

function renderSavedChatsRow() {
  const row = $('saved-chats-row');
  row.textContent = '';

  const entries = Object.entries(state.savedChats).sort(
    (a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0)
  );

  for (const [key, entry] of entries.slice(0, 8)) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = key === state.currentChatKey ? 'chat-chip active' : 'chat-chip';
    chip.textContent = deriveChatLabel(key, entry);
    chip.title = deriveChatLabel(key, entry);
    chip.addEventListener('click', () => {
      saveCurrentChatDraft();
      restoreChatForKey(key);
      showToast(`Loaded "${deriveChatLabel(key, entry)}"`);
    });
    row.appendChild(chip);
  }

  const newBtn = document.createElement('button');
  newBtn.type = 'button';
  newBtn.className = 'chat-chip chat-chip-new';
  newBtn.textContent = '+ New';
  newBtn.addEventListener('click', startNewChatDraft);
  row.appendChild(newBtn);
}

function clearCurrentChat() {
  const key = state.currentChatKey || 'default';
  delete state.savedChats[key];
  persistSavedChats();

  $('chat-input').value = '';
  $('scope-input').value = '';
  updateChatCount();
  renderThreadPreview('');
  state.currentBrief = null;
  state.currentEditId = null;
  state.currentClientId = null;
  state.currentScopeResult = null;
  state.changeOrders = [];
  state.copilotMessages = [];
  state.lastWatchHash = '';
  state.lastWatchLineCount = 0;

  $('extra-ask-banner').hidden = true;
  $('chat-vague-pill').hidden = true;
  $('chat-extra-pill').hidden = true;
  $('report-empty').hidden = false;
  $('report-content').hidden = true;
  $('co-created-box').hidden = true;
  renderChangeOrdersList();
  renderCopilotStream();
  renderSavedChatsRow();
  showToast('Saved chat cleared.');
}

/* ========================= LIVE WATCH ========================= */
function updateWatchButtonUI(isWatching) {
  const watchBtn = $('live-watch-toggle');
  const readBtn = $('pause-read-btn');
  const readBtnIcon = $('pause-read-icon');
  const readBtnLabel = $('pause-read-label');
  const microHint = $('reader-micro-hint');

  watchBtn.setAttribute('aria-pressed', String(isWatching));
  watchBtn.title = isWatching
    ? 'Live Watch ON: Auto-checks this open chat for new asks'
    : 'Live Watch: Auto-checks this open chat for new asks';
  readBtn.title = isWatching
    ? 'Pause Live Watch auto-checking'
    : 'Read Active Tab: One-time snapshot of this chat';
  readBtnIcon.textContent = '';
  const paths = isWatching ? PAUSE_ICON_PATHS : PLAY_ICON_PATHS;
  for (const def of paths) {
    const el = document.createElementNS(SVG_NS, def.tag);
    for (const [k, v] of Object.entries(def.attrs)) {
      el.setAttribute(k, v);
    }
    readBtnIcon.appendChild(el);
  }
  readBtnLabel.textContent = isWatching ? 'Pause' : 'Read Active Tab';
  microHint.textContent = isWatching
    ? 'Live Watch active: auto-checks this open chat for new asks'
    : 'Read Active Tab: one-time snapshot · Live Watch: auto-checks this open chat for new asks';
}

function updateLiveDiff(text, isLiveTick) {
  const nextHash = hashText(text);
  const nextLines = countNonEmptyLines(text);
  if (!isLiveTick || !state.lastWatchHash) {
    state.lastWatchHash = nextHash;
    state.lastWatchLineCount = nextLines;
    return;
  }
  if (nextHash !== state.lastWatchHash) {
    const diff = nextLines - state.lastWatchLineCount;
    state.lastWatchHash = nextHash;
    state.lastWatchLineCount = nextLines;
    if (diff > 0) {
      showToast(`Live Watch: +${diff} new line${diff === 1 ? '' : 's'} detected`);
    }
  }
}

function stopLiveWatch() {
  if (state.liveWatchTimer) {
    window.clearInterval(state.liveWatchTimer);
    state.liveWatchTimer = null;
  }
  state.liveWatchTabId = null;
  updateWatchButtonUI(false);
}

async function startLiveWatch() {
  const tab = await refreshSiteIndicator();
  if (!tab || typeof tab.id !== 'number') {
    showError('No active tab to watch.');
    return;
  }
  state.liveWatchTabId = tab.id;
  state.lastWatchHash = '';
  updateWatchButtonUI(true);
  await readFromActiveTab('chat-input', { isLiveTick: true, silent: true });

  state.liveWatchTimer = window.setInterval(async () => {
    const active = await getActiveTab().catch(() => null);
    if (!active || active.id !== state.liveWatchTabId) {
      stopLiveWatch();
      showToast('Live Watch paused (active tab changed).');
      return;
    }
    await readFromActiveTab('chat-input', { isLiveTick: true, silent: true });
  }, 15_000);
}

function toggleLiveWatch() {
  if (state.liveWatchTimer) {
    stopLiveWatch();
    showToast('Live Watch paused.');
  } else {
    void startLiveWatch();
  }
}

/* ========================= THREAD PREVIEW PARSER ========================= */
function findHighlightMatches(text) {
  const lower = text.toLowerCase();
  const spans = [];

  for (const cue of EXTRA_ASK_CUES) {
    let idx = lower.indexOf(cue);
    while (idx !== -1) {
      spans.push({ start: idx, end: idx + cue.length, type: 'extra', term: cue });
      idx = lower.indexOf(cue, idx + cue.length);
    }
  }

  for (const term of VAGUE_TERM_PATTERNS) {
    let idx = lower.indexOf(term);
    while (idx !== -1) {
      const before = idx === 0 ? ' ' : lower[idx - 1];
      const after = idx + term.length >= lower.length ? ' ' : lower[idx + term.length];
      if (!/[a-z0-9]/.test(before) && !/[a-z0-9]/.test(after)) {
        spans.push({ start: idx, end: idx + term.length, type: 'vague', term });
      }
      idx = lower.indexOf(term, idx + term.length);
    }
  }

  // Sort by start offset, prefer longer/extra spans
  spans.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
  const merged = [];
  let cursor = 0;
  for (const s of spans) {
    if (s.start < cursor) continue;
    merged.push(s);
    cursor = s.end;
  }
  return merged;
}

function appendHighlightedText(container, text) {
  const spans = findHighlightMatches(text);
  let pos = 0;
  for (const s of spans) {
    if (s.start > pos) {
      container.appendChild(document.createTextNode(text.slice(pos, s.start)));
    }
    const mark = document.createElement('mark');
    mark.className = s.type === 'extra' ? 'mark-extra' : 'mark-vague';
    mark.textContent = text.slice(s.start, s.end);
    container.appendChild(mark);
    pos = s.end;
  }
  if (pos < text.length) {
    container.appendChild(document.createTextNode(text.slice(pos)));
  }
}

function isSelfSenderLabel(rawLabel) {
  const cleaned = String(rawLabel || '').trim().toLowerCase();
  if (!cleaned) return false;
  if (cleaned === 'you' || cleaned === 'me') return true;
  const wsName = String(state.workspaceHandle || '').replace(/^@/, '').trim().toLowerCase();
  if (wsName && wsName.length >= 2 && (cleaned === wsName || cleaned.includes(`(${wsName})`))) {
    return true;
  }
  return false;
}

function swapClientYouRoles() {
  const input = $('chat-input');
  const raw = input.value;
  if (!raw.trim()) return;

  const swapped = raw
    .split(/\r?\n/)
    .map((line) => {
      const m = line.match(/^(You|Client(?:\s*\([^)]+\))?|[^:]{1,32}):\s*(.*)$/i);
      if (!m) return line;
      const speaker = m[1].trim();
      const rest = m[2];
      if (isSelfSenderLabel(speaker)) {
        return `Client: ${rest}`;
      }
      return `You: ${rest}`;
    })
    .join('\n');

  input.value = swapped;
  updateChatCount();
  renderThreadPreview(swapped);
  updateExtraAskBanner(swapped);
  saveCurrentChatDraft();
  showToast('Swapped Client / You labels.');
}

function renderThreadPreview(rawText) {
  const box = $('thread-preview');
  box.textContent = '';
  const text = String(rawText || '').trim();
  const swapBtn = $('swap-roles-btn');

  if (!text) {
    const empty = document.createElement('p');
    empty.className = 'empty-hint';
    empty.textContent =
      'Click Read Active Tab on WhatsApp Web, Gmail, or LinkedIn — or tap Edit / Paste to enter client messages.';
    box.appendChild(empty);
    $('chat-vague-pill').hidden = true;
    $('chat-extra-pill').hidden = true;
    swapBtn.hidden = true;
    return;
  }

  swapBtn.hidden = false;
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const vagueTermsFound = new Set();
  let extraFound = false;

  for (const line of lines) {
    const matches = findHighlightMatches(line);
    for (const m of matches) {
      if (m.type === 'vague') vagueTermsFound.add(m.term);
      if (m.type === 'extra') extraFound = true;
    }

    const p = document.createElement('p');
    p.className = 'thread-line';
    const speakerMatch = line.match(/^(You|Client(?:\s*\([^)]+\))?|[^:]{1,32}):\s*(.*)$/i);
    if (speakerMatch) {
      const label = document.createElement('span');
      const isYou = isSelfSenderLabel(speakerMatch[1]);
      label.className = isYou ? 'speaker-you' : 'speaker-client';
      label.textContent = isYou ? 'You:' : 'Client:';
      p.appendChild(label);
      appendHighlightedText(p, speakerMatch[2]);
    } else {
      appendHighlightedText(p, line);
    }
    box.appendChild(p);
  }

  const vaguePill = $('chat-vague-pill');
  if (vagueTermsFound.size > 0) {
    vaguePill.textContent = `${vagueTermsFound.size} vague term${vagueTermsFound.size === 1 ? '' : 's'}`;
    vaguePill.hidden = false;
  } else {
    vaguePill.hidden = true;
  }
  $('chat-extra-pill').hidden = !extraFound;
}

function updateChatCount() {
  const len = $('chat-input').value.length;
  $('chat-count').textContent = `${len.toLocaleString()} / 8,000`;
}

function detectExtraAskCue(text) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const candidates =
    lines.length > 0 ? [lines[lines.length - 1], ...lines.slice(-4).reverse()] : [];
  const lowerAll = String(text || '').toLowerCase();

  for (const line of candidates) {
    const lowerLine = line.toLowerCase();
    const matched = EXTRA_ASK_CUES.find((cue) => lowerLine.includes(cue));
    if (matched) return { cue: matched, message: line };
  }
  const fallback = EXTRA_ASK_CUES.find((cue) => lowerAll.includes(cue));
  if (fallback) {
    return { cue: fallback, message: lines[lines.length - 1] || String(text || '').trim() };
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
  $('extra-ask-preview').textContent = `“${match.message.slice(0, 140)}”`;
  banner.hidden = false;
}

/* ========================= WORKSPACE SYNC (VIEW 5) ========================= */
function renderWorkspaceUI() {
  const headerPill = $('header-status-pill');
  const headerText = $('header-status-text');
  const syncPill = $('sync-status-pill');
  const syncText = $('sync-status-text');
  const signoutBtn = $('ws-signout-btn');
  const countLabel = $('sync-count-label');

  const count = state.workspaceBriefs.length;
  countLabel.textContent = `${count} brief${count === 1 ? '' : 's'} synced`;

  if (state.workspaceConnected && state.workspaceHandle) {
    const displayHandle = state.workspaceHandle.startsWith('@')
      ? state.workspaceHandle
      : `@${state.workspaceHandle}`;
    headerPill.className = 'status-pill status-pill-green';
    headerText.textContent = displayHandle;
    syncPill.className = 'status-pill status-pill-green';
    syncText.textContent = `Connected as ${displayHandle}`;
    signoutBtn.hidden = false;
  } else {
    headerPill.className = 'status-pill status-pill-muted';
    headerText.textContent = 'Not synced';
    syncPill.className = 'status-pill status-pill-muted';
    syncText.textContent = 'Not synced';
    signoutBtn.hidden = true;
  }

  renderMyBriefsList();
}

function renderMyBriefsList() {
  const container = $('my-briefs-list');
  container.textContent = '';

  if (state.workspaceBriefs.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'paper-card empty-card';
    const p = document.createElement('p');
    p.className = 'muted-sm';
    p.textContent = state.workspaceConnected
      ? 'No saved briefs in your workspace yet. Analyze a chat and save its link to see it here.'
      : 'Sign in on usebriefready.vercel.app and tap Sync Now — or use Switch Account / PIN above.';
    empty.appendChild(p);
    container.appendChild(empty);
    return;
  }

  for (const item of state.workspaceBriefs) {
    const row = document.createElement('div');
    row.className = 'paper-card brief-row';

    const meta = document.createElement('div');
    meta.className = 'brief-meta';

    const titleLine = document.createElement('div');
    titleLine.className = 'brief-title-line';

    const title = document.createElement('span');
    title.className = 'brief-title';
    title.textContent = item.title || 'Untitled brief';

    const score = typeof item.readinessScore === 'number' ? item.readinessScore : 0;
    const scoreBadge = document.createElement('span');
    scoreBadge.className =
      score >= 75
        ? 'badge badge-green'
        : score >= 50
          ? 'badge badge-amber'
          : 'badge badge-rose';
    scoreBadge.textContent = `${score}%`;

    titleLine.append(title, scoreBadge);

    const updated = document.createElement('p');
    updated.className = 'muted-xs';
    updated.textContent = formatRelativeTime(item.updatedAt);

    meta.append(titleLine, updated);

    const loadBtn = document.createElement('button');
    loadBtn.type = 'button';
    loadBtn.className =
      item.editId === state.currentEditId ? 'btn btn-soft-cobalt btn-sm' : 'btn btn-outline btn-sm';
    loadBtn.textContent = item.editId === state.currentEditId ? 'Loaded' : 'Load';
    loadBtn.addEventListener('click', () => {
      void loadExistingBriefByEditId(item.editId);
    });

    row.append(meta, loadBtn);
    container.appendChild(row);
  }
}

async function fetchWorkspaceBriefs(options = {}) {
  const { silentOnSignedOut = false, userTriggered = false } = options;
  if (state.busy.briefs) return;

  state.busy.briefs = true;
  $('sync-now-btn').disabled = true;
  $('sync-now-label').textContent = 'Syncing…';
  $('sync-inline-msg').hidden = true;

  try {
    const res = await fetch(`${API_BASE}/api/workspace/briefs`, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    });

    if (res.status === 401) {
      state.workspaceConnected = false;
      state.workspaceHandle = '';
      state.workspaceBriefs = [];
      persistWorkspaceMeta();
      renderWorkspaceUI();
      showSessionExpired(true);
      if (userTriggered) {
        $('sync-inline-msg').textContent =
          'No active session found. Sign in on usebriefready.vercel.app or use Switch Account / PIN.';
        $('sync-inline-msg').hidden = false;
      }
      return;
    }

    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (userTriggered) {
        $('sync-inline-msg').textContent = body.error || 'Could not sync briefs right now.';
        $('sync-inline-msg').hidden = false;
      }
      return;
    }

    if (body.signedIn === false) {
      const wasConnected = state.workspaceConnected;
      state.workspaceConnected = false;
      state.workspaceHandle = '';
      state.workspaceBriefs = [];
      persistWorkspaceMeta();
      renderWorkspaceUI();
      if (wasConnected || !silentOnSignedOut) {
        showSessionExpired(true);
      }
      if (userTriggered) {
        $('sync-inline-msg').textContent =
          'Not signed in on usebriefready.vercel.app yet. Sign in there or use Switch Account / PIN below.';
        $('sync-inline-msg').hidden = false;
      }
      return;
    }

    showSessionExpired(false);
    state.workspaceConnected = true;
    state.workspaceHandle = String(body.handle || state.workspaceHandle || '');
    state.workspaceBriefs = Array.isArray(body.briefs) ? body.briefs : [];
    persistWorkspaceMeta();
    renderWorkspaceUI();
    $('briefs-updated-label').textContent = `Synced ${new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    })}`;
    if (userTriggered) {
      showToast(`Synced ${state.workspaceBriefs.length} brief${state.workspaceBriefs.length === 1 ? '' : 's'}!`);
    }
  } catch {
    if (userTriggered) {
      $('sync-inline-msg').textContent = 'Network error reaching BriefReady.';
      $('sync-inline-msg').hidden = false;
    }
  } finally {
    state.busy.briefs = false;
    $('sync-now-btn').disabled = false;
    $('sync-now-label').textContent = 'Sync Now';
  }
}

async function connectWorkspaceWithPin() {
  if (state.busy.ws) return;
  const handle = $('ws-handle').value.trim();
  const pinInput = $('ws-pin');
  const pinValue = pinInput.value;

  if (handle.length < 3 || pinValue.length < 4) {
    $('ws-msg').textContent = 'Enter a handle (3+ chars) and PIN (4–24 chars).';
    return;
  }

  state.busy.ws = true;
  $('ws-connect-btn').disabled = true;
  $('ws-msg').textContent = 'Connecting…';

  try {
    const res = await fetch(`${API_BASE}/api/workspace/sync`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ handle, pin: pinValue, mode: 'auto' }),
    });
    const body = await res.json().catch(() => ({}));
    if (res.status === 401) {
      showSessionExpired(true);
      $('ws-msg').textContent = body.error || 'Incorrect handle or PIN.';
      return;
    }
    if (!res.ok) {
      $('ws-msg').textContent = body.error || 'Could not connect account.';
      return;
    }

    state.workspaceHandle = String(body.handle || handle);
    state.workspaceConnected = true;
    state.workspaceBriefs = Array.isArray(body.briefs) ? body.briefs : [];
    pinInput.value = '';
    showSessionExpired(false);
    persistWorkspaceMeta();
    renderWorkspaceUI();
    $('ws-msg').textContent = `Connected as @${state.workspaceHandle.replace(/^@/, '')} (PIN never stored locally).`;
    showToast('Workspace connected!');
  } catch {
    $('ws-msg').textContent = 'Network error connecting to BriefReady.';
  } finally {
    state.busy.ws = false;
    $('ws-connect-btn').disabled = false;
  }
}

async function disconnectWorkspace() {
  try {
    await fetch(`${API_BASE}/api/workspace/signout`, {
      method: 'POST',
      credentials: 'include',
    });
  } catch {
    // ignore signout network errors
  }
  state.workspaceConnected = false;
  state.workspaceHandle = '';
  state.workspaceBriefs = [];
  persistWorkspaceMeta();
  renderWorkspaceUI();
  showSessionExpired(false);
  $('ws-msg').textContent = 'Signed out.';
  showToast('Signed out of workspace.');
}

async function loadExistingBriefByEditId(editId) {
  if (!editId) return;
  showError('');

  try {
    const res = await fetch(`${API_BASE}/api/sessions/${editId}`, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    });
    if (res.status === 401) {
      showSessionExpired(true);
      return;
    }
    const session = await res.json().catch(() => ({}));
    if (!res.ok || !session.brief) {
      showError(session.error || 'Could not load that brief.');
      return;
    }

    state.currentBrief = session.brief;
    state.currentEditId = session.editId || editId;
    state.currentClientId = session.clientId || null;

    if (session.brief.originalRequest) {
      $('chat-input').value = session.brief.originalRequest;
      updateChatCount();
      renderThreadPreview(session.brief.originalRequest);
      updateExtraAskBanner(session.brief.originalRequest);
    }

    renderReport(session.brief);
    updateReportLinkUI();
    saveCurrentChatDraft();
    renderSavedChatsRow();
    void fetchChangeOrders(state.currentEditId);
    showToast('Loaded brief!');
    switchTab('report');
  } catch {
    showError('Network error loading saved brief.');
  }
}

/* ========================= TAB 2: REPORT ========================= */
function computeReadiness(brief) {
  const confirmed = (brief.confirmed || []).length;
  const unclear = (brief.unclear || []).length;
  const missing = (brief.missing || []).length;
  const total = confirmed + unclear + missing;
  if (total === 0) return { score: 0, summary: 'No details extracted yet.' };
  const score = Math.round((confirmed / total) * 100);
  const openCount = missing + unclear;
  const summary =
    openCount === 0
      ? 'All key details confirmed and ready to quote.'
      : `${missing} missing · ${unclear} unclear before quoting`;
  return { score, summary };
}

function renderReport(brief) {
  $('report-empty').hidden = true;
  $('report-content').hidden = false;

  const readiness = computeReadiness(brief);
  $('readiness-pct').textContent = `${readiness.score}% Ready`;
  $('readiness-title').textContent = deriveBriefTitle(brief);
  $('readiness-summary').textContent = readiness.summary;

  const bar = $('readiness-bar');
  bar.style.width = `${Math.max(4, readiness.score)}%`;
  bar.style.background =
    readiness.score >= 75
      ? '#059669'
      : readiness.score >= 45
        ? '#2463eb'
        : '#d97706';

  // Confirmed
  const confirmed = brief.confirmed || [];
  $('badge-confirmed').textContent = `Confirmed (${confirmed.length})`;
  const confList = $('list-confirmed');
  confList.className = 'bucket-list confirmed-list';
  confList.textContent = '';
  if (confirmed.length === 0) {
    const li = document.createElement('li');
    li.className = 'muted-xs';
    li.textContent = 'No confirmed items yet.';
    confList.appendChild(li);
  } else {
    for (const item of confirmed) {
      const li = document.createElement('li');
      li.className = 'confirmed-subcard';

      const titleRow = document.createElement('div');
      titleRow.className = 'confirmed-title-row';

      const check = document.createElement('span');
      check.className = 'confirmed-check';
      check.setAttribute('aria-hidden', 'true');
      check.appendChild(
        createSvgIcon([{ tag: 'path', attrs: { d: 'M5 12.5 9.5 17 19 7' } }])
      );

      const title = document.createElement('span');
      title.className = 'confirmed-title';
      title.textContent = item.label || '';

      titleRow.append(check, title);
      li.appendChild(titleRow);

      if (item.quote && item.quote.text) {
        const q = document.createElement('p');
        q.className = item.quote.verified
          ? 'confirmed-quote'
          : 'confirmed-quote confirmed-quote-unverified';
        q.textContent = `“${item.quote.text}”`;
        li.appendChild(q);
      }
      confList.appendChild(li);
    }
  }

  // Unclear / Vague
  const unclear = brief.unclear || [];
  const vagueTerms = brief.vagueTerms || [];
  $('badge-unclear').textContent = `Unclear / Vague (${unclear.length + vagueTerms.length})`;
  const unclearChips = $('chips-unclear');
  unclearChips.textContent = '';
  for (const v of vagueTerms) {
    const tag = document.createElement('span');
    tag.className = 'tag-amber';
    tag.textContent = `“${v.term}”`;
    if (v.prompt) tag.title = v.prompt;
    unclearChips.appendChild(tag);
  }
  const unclearList = $('list-unclear');
  unclearList.textContent = '';
  for (const item of unclear) {
    const tag = document.createElement('span');
    tag.className = 'tag-amber';
    tag.textContent = item.label || '';
    unclearChips.appendChild(tag);
  }
  if (unclear.length === 0 && vagueTerms.length === 0) {
    const li = document.createElement('li');
    li.className = 'muted-xs';
    li.textContent = 'Nothing vague flagged.';
    unclearList.appendChild(li);
  }

  // Missing
  const missing = brief.missing || [];
  $('badge-missing').textContent = `Missing (${missing.length})`;
  const missingChips = $('chips-missing');
  missingChips.textContent = '';
  const missingList = $('list-missing');
  missingList.textContent = '';
  if (missing.length === 0) {
    const li = document.createElement('li');
    li.className = 'muted-xs';
    li.textContent = 'Nothing missing!';
    missingList.appendChild(li);
  } else {
    for (const item of missing) {
      const tag = document.createElement('span');
      tag.className = 'tag-rose';
      tag.textContent = item.label || '';
      missingChips.appendChild(tag);
    }
  }

  updateReportLinkUI();
}

function updateReportLinkUI() {
  const slug = $('report-link-slug');
  if (state.currentClientId) {
    slug.textContent = `/c/${state.currentClientId.slice(0, 8)}…`;
  } else if (state.currentEditId) {
    slug.textContent = `/b/${state.currentEditId.slice(0, 8)}…`;
  } else {
    slug.textContent = 'Auto-saves on click';
  }
}

async function ensureBriefSaved() {
  if (state.currentEditId && state.currentClientId) {
    return { editId: state.currentEditId, clientId: state.currentClientId };
  }
  if (!state.currentBrief || state.busy.session) return null;

  state.busy.session = true;
  try {
    const res = await fetch(`${API_BASE}/api/sessions`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ brief: state.currentBrief }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.editId || !body.clientId) {
      showError(body.error || 'Could not save brief link right now.');
      return null;
    }

    state.currentEditId = body.editId;
    state.currentClientId = body.clientId;
    saveCurrentChatDraft();
    updateReportLinkUI();

    if (state.workspaceConnected) {
      fetch(`${API_BASE}/api/workspace/link`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ editId: body.editId }),
      })
        .then((linkRes) => {
          if (linkRes.status === 401) showSessionExpired(true);
          else if (linkRes.ok) void fetchWorkspaceBriefs({ silentOnSignedOut: true });
        })
        .catch(() => {
          // non-fatal
        });
    }

    void fetchChangeOrders(state.currentEditId);
    return { editId: state.currentEditId, clientId: state.currentClientId };
  } catch {
    showError('Network error saving brief link.');
    return null;
  } finally {
    state.busy.session = false;
  }
}

async function analyzeRequest() {
  if (state.busy.analyze) return;
  showError('');
  const requestText = $('chat-input').value.trim();
  if (requestText.length < 5) {
    showError('Read or paste at least 5 characters of client messages first.');
    return;
  }

  state.busy.analyze = true;
  const btn = $('analyze-btn');
  btn.disabled = true;
  btn.textContent = 'Analyzing…';

  try {
    const res = await fetch(`${API_BASE}/api/analyze`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestText, workType: 'auto' }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      showError(body.error || 'Could not analyze chat right now.');
      return;
    }

    state.currentBrief = body;
    state.currentEditId = null;
    state.currentClientId = null;
    state.changeOrders = [];
    renderReport(body);
    renderChangeOrdersList();
    saveCurrentChatDraft();
    renderSavedChatsRow();
    switchTab('report');
    showToast('Brief analyzed!');
  } catch {
    showError('Network error reaching BriefReady API.');
  } finally {
    state.busy.analyze = false;
    btn.disabled = false;
    btn.textContent = 'Analyze Chat →';
  }
}

function buildFollowupMessage() {
  if (!state.currentBrief) return '';
  const questions = (state.currentBrief.questions || [])
    .slice()
    .sort((a, b) => a.priority - b.priority)
    .map((q) => q.question)
    .filter(Boolean);
  const missing = (state.currentBrief.missing || []).map((i) => i.label).filter(Boolean);
  const unclear = (state.currentBrief.unclear || []).map((i) => i.label).filter(Boolean);
  const isHinglish = isHinglishText($('chat-input').value);

  const items = questions.length > 0 ? questions.slice(0, 6) : [...missing, ...unclear].slice(0, 6);
  const linkPart = state.currentClientId
    ? `\n\nYou can also answer quickly here: ${API_BASE}/c/${state.currentClientId}`
    : '';

  if (items.length === 0) {
    return isHinglish
      ? `Hi! Scope summary ready hai. Please ek baar confirm kar dein taaki hum start kar sakein.${linkPart}`
      : `Hi! The project scope looks clear. Please confirm so we can kick off.${linkPart}`;
  }

  const numbered = items.map((line, i) => `(${i + 1}) ${line}`).join(' ');
  return isHinglish
    ? `Hi! Quote finalize karne se pehle please yeh quick details confirm kar dein: ${numbered}${linkPart}`
    : `Hi! Before I finalize the quote, could you quickly confirm: ${numbered}${linkPart}`;
}

/* ========================= TAB 3: SCOPE & CHANGE ORDERS ========================= */
function updateChangeOrderTotal() {
  const currency = $('co-currency').value === 'USD' ? 'USD' : 'INR';
  const fee = Math.max(0, Number($('co-fee').value) || 0);
  const gstPct = Math.max(0, Math.min(100, Number($('co-gst').value) || 0));
  const gstAmt = Math.round(fee * (gstPct / 100));
  const total = Math.round(fee + gstAmt);

  $('co-fee-label').textContent = currency === 'USD' ? 'Extra Fee ($)' : 'Extra Fee (₹)';
  $('co-total-display').textContent =
    gstPct > 0
      ? `Total: ${formatMoney(total, currency)} (+${formatMoney(gstAmt, currency)} GST)`
      : `Total: ${formatMoney(total, currency)}`;
}

async function checkScope() {
  if (state.busy.scope) return;
  showError('');

  if (!state.currentBrief) {
    showError('Analyze or load a brief first so Scope Guard can compare against it.');
    return;
  }

  const clientMessage = $('scope-input').value.trim();
  if (clientMessage.length < 2) {
    showError('Enter or read a client follow-up message to check scope.');
    return;
  }

  state.busy.scope = true;
  const btn = $('scope-check-btn');
  btn.disabled = true;
  btn.textContent = 'Checking…';

  try {
    const res = await fetch(`${API_BASE}/api/scope-guard`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ brief: state.currentBrief, clientMessage }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      showError(body.error || 'Could not run Scope Guard.');
      return;
    }

    state.currentScopeResult = body;
    const verdictPill = $('scope-verdict-pill');
    const verdictMap = {
      in_scope: ['In Scope', 'badge badge-green'],
      out_of_scope: ['Out of Scope', 'badge badge-rose'],
      unclear: ['Unclear', 'badge badge-amber'],
    };
    const [label, cls] = verdictMap[body.overallVerdict] || ['Unclear', 'badge badge-amber'];
    verdictPill.textContent = label;
    verdictPill.className = cls;

    const firstAsk = (body.asks || []).find((a) => a.verdict === 'out_of_scope') || (body.asks || [])[0];
    const quoteEl = $('scope-quote-preview');
    quoteEl.textContent = `Client asked: “${firstAsk && firstAsk.ask ? firstAsk.ask : clientMessage.slice(0, 140)}”`;
    quoteEl.hidden = false;

    $('scope-reason-text').textContent =
      firstAsk && firstAsk.reason
        ? firstAsk.reason
        : 'Checked against your active project brief.';

    if (firstAsk && firstAsk.ask) {
      $('co-desc').value = firstAsk.ask.slice(0, 140);
    }

    const repliesBox = $('scope-replies');
    repliesBox.textContent = '';
    let hasReplies = false;
    for (const [key, title, clsName] of [
      ['warm', 'Warm Reply', 'reply-warm'],
      ['swap', 'Swap Option', 'reply-swap'],
      ['firm', 'Firm Reply', 'reply-firm'],
    ]) {
      const text = body.replies && body.replies[key] ? body.replies[key] : '';
      if (!text) continue;
      hasReplies = true;

      const card = document.createElement('div');
      card.className = `reply-snippet ${clsName}`;
      const strong = document.createElement('strong');
      strong.textContent = title;
      const bodyTxt = document.createElement('span');
      bodyTxt.textContent = text;

      const actions = document.createElement('div');
      actions.className = 'grid-2';
      const ins = document.createElement('button');
      ins.type = 'button';
      ins.className = 'mini-btn mini-btn-cobalt';
      ins.textContent = 'Insert Reply';
      ins.addEventListener('click', () => {
        void insertIntoActiveChat(text);
      });
      const cpy = document.createElement('button');
      cpy.type = 'button';
      cpy.className = 'mini-btn';
      cpy.textContent = 'Copy';
      cpy.addEventListener('click', () => {
        void copyText(text);
      });
      actions.append(ins, cpy);
      card.append(strong, bodyTxt, actions);
      repliesBox.appendChild(card);
    }
    repliesBox.hidden = !hasReplies;
  } catch {
    showError('Network error running Scope Guard.');
  } finally {
    state.busy.scope = false;
    btn.disabled = false;
    btn.textContent = 'Check Scope →';
  }
}

async function fetchChangeOrders(editId) {
  if (!editId) return;
  $('co-refresh-btn').hidden = false;
  try {
    const res = await fetch(`${API_BASE}/api/sessions/${editId}/change-orders`, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    });
    if (!res.ok) return;
    const body = await res.json().catch(() => ({}));
    state.changeOrders = Array.isArray(body.changeOrders) ? body.changeOrders : [];
    renderChangeOrdersList();
  } catch {
    // non-fatal
  }
}

function renderChangeOrdersList() {
  const list = $('co-list');
  list.textContent = '';

  if (state.changeOrders.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty-hint';
    empty.textContent = 'No change orders yet for this brief.';
    list.appendChild(empty);
    return;
  }

  for (const order of state.changeOrders) {
    const row = document.createElement('div');
    row.className = 'co-row';

    const meta = document.createElement('div');
    meta.className = 'co-meta';

    const title = document.createElement('p');
    title.className = 'co-title';
    title.textContent = order.title || 'Change Order';

    const statusLine = document.createElement('div');
    statusLine.className = 'pill-group';

    const pill = document.createElement('span');
    pill.className =
      order.status === 'approved'
        ? 'badge badge-green'
        : order.status === 'declined'
          ? 'badge badge-rose'
          : 'badge badge-amber';
    pill.textContent =
      order.status === 'approved'
        ? 'Approved'
        : order.status === 'declined'
          ? 'Declined'
          : 'Pending';

    const amount = document.createElement('span');
    amount.className = 'mono-xs';
    amount.textContent = formatMoney(order.total || 0, order.currency || 'INR');
    statusLine.append(pill, amount);

    meta.append(title, statusLine);

    const approvalUrl = `${API_BASE}/co/${order.approvalToken}`;
    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    if (order.status === 'approved') {
      actionBtn.className = 'mini-btn mini-btn-cobalt';
      actionBtn.textContent = 'Insert Reply';
      actionBtn.addEventListener('click', () => {
        const msg = `Thanks for approving "${order.title}" (${formatMoney(order.total || 0, order.currency || 'INR')}). Proceeding with it now!`;
        void insertIntoActiveChat(msg);
      });
    } else {
      actionBtn.className = 'mini-btn';
      actionBtn.textContent = 'Copy Link';
      actionBtn.addEventListener('click', () => {
        void copyText(approvalUrl, 'Change-order link copied!');
      });
    }

    row.append(meta, actionBtn);
    list.appendChild(row);
  }
}

async function createChangeOrder() {
  if (state.busy.co) return;
  showError('');

  const title = $('co-desc').value.trim();
  const currency = $('co-currency').value === 'USD' ? 'USD' : 'INR';
  const fee = Math.max(0, Number($('co-fee').value) || 0);
  const taxPercent = Math.max(0, Math.min(100, Number($('co-gst').value) || 0));
  const deliveryShiftDays = Math.max(0, Math.round(Number($('co-days').value) || 0));

  if (!title) {
    showError('Enter a change-order description first.');
    return;
  }

  if (!state.currentBrief && !state.currentEditId) {
    showError('Analyze or load a brief first before creating a change order link.');
    return;
  }

  state.busy.co = true;
  const btn = $('co-create-btn');
  btn.disabled = true;
  btn.textContent = 'Creating…';

  try {
    const saved = await ensureBriefSaved();
    if (!saved) return;

    const firstOut = state.currentScopeResult
      ? (state.currentScopeResult.asks || []).find((a) => a.verdict === 'out_of_scope') ||
        (state.currentScopeResult.asks || [])[0]
      : null;

    const res = await fetch(`${API_BASE}/api/change-orders`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        editId: saved.editId,
        title,
        sourceVerdictText: (firstOut && firstOut.reason) || 'Outside agreed brief.',
        sourceQuote: (firstOut && firstOut.askQuote && firstOut.askQuote.text) || null,
        scopeStatus: 'out_of_scope',
        currency,
        lineItems: [{ label: title.slice(0, 120), hours: 1, hourlyRate: fee }],
        taxPercent,
        deliveryShiftDays,
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.approvalPath) {
      showError(body.error || 'Could not create Change Order link.');
      return;
    }

    const approvalUrl = `${API_BASE}${body.approvalPath}`;
    const box = $('co-created-box');
    box.textContent = '';

    const label = document.createElement('span');
    label.className = 'card-heading';
    label.textContent = 'Change-Order Approval Link Ready';
    const actions = document.createElement('div');
    actions.className = 'grid-2';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn btn-outline btn-sm';
    copyBtn.textContent = 'Copy Link';
    copyBtn.addEventListener('click', () => {
      void copyText(approvalUrl, 'Change-order link copied!');
    });

    const insertBtn = document.createElement('button');
    insertBtn.type = 'button';
    insertBtn.className = 'btn btn-cobalt btn-sm';
    insertBtn.textContent = 'Insert Reply';
    insertBtn.addEventListener('click', () => {
      const totalAmt = Math.round(fee + fee * (taxPercent / 100));
      const msg = `Hi! For "${title}" (${formatMoney(totalAmt, currency)}, +${deliveryShiftDays}d), please approve here: ${approvalUrl}`;
      void insertIntoActiveChat(msg);
    });

    actions.append(copyBtn, insertBtn);
    box.append(label, actions);
    box.hidden = false;
    showToast('Change Order link created!');
    void fetchChangeOrders(saved.editId);
  } catch {
    showError('Network error creating Change Order.');
  } finally {
    state.busy.co = false;
    btn.disabled = false;
    btn.textContent = 'Create Change Order Link';
  }
}

/* ========================= TAB 4: CO-PILOT ========================= */
function renderCopilotMode() {
  const isAsk = state.copilotMode === 'ask';
  $('mode-ask').classList.toggle('active', isAsk);
  $('mode-ask').setAttribute('aria-pressed', String(isAsk));
  $('mode-auto').classList.toggle('active', !isAsk);
  $('mode-auto').setAttribute('aria-pressed', String(!isAsk));
}

function parseAnswerBullets(answerText) {
  const raw = String(answerText || '').trim();
  if (!raw) return ['Not mentioned in chat.'];

  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.replace(/^[-•*]\s*/, '').replace(/^\d+[.)]\s*/, '').trim())
    .filter(Boolean);

  if (lines.length > 1) return lines;

  // Split concise single-paragraph answers on sentence boundaries when helpful
  const sentences = raw.split(/(?<=[.!?])\s+(?=[A-Z0-9])/);
  return sentences.length > 1 ? sentences : [raw];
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

function formatDraftReplyText(rawText) {
  let out = String(rawText || '').replace(/\r\n/g, '\n').trim();
  if (!out) return '';
  if (/\(\s*1\s*\)\s+/.test(out) && /\(\s*2\s*\)\s+/.test(out)) {
    out = out.replace(/:\s*\(\s*1\s*\)\s+/, ':\n\n1. ');
    out = out.replace(/\s*\(\s*(\d+)\s*\)\s+/g, (_match, num, offset) =>
      offset === 0 ? `${num}. ` : `\n${num}. `
    );
  } else if (/\s+1\.\s+/.test(out) && /\s+2\.\s+/.test(out) && !out.includes('\n1. ')) {
    out = out.replace(/:\s+1\.\s+/, ':\n\n1. ');
    out = out.replace(/\s+(\d+)\.\s+/g, (_match, num) => `\n${num}. `);
  }
  return out.replace(/\n{3,}/g, '\n\n').trim();
}

function renderCopilotStream() {
  const stream = $('copilot-stream');
  stream.textContent = '';

  if (state.copilotMessages.length === 0) {
    const welcome = document.createElement('div');
    welcome.className = 'paper-card card-taped';
    const tape = document.createElement('span');
    tape.className = 'masking-tape';
    tape.setAttribute('aria-hidden', 'true');
    const title = document.createElement('span');
    title.className = 'card-heading';
    title.textContent = 'BriefReady Co-Pilot';
    const desc = document.createElement('p');
    desc.className = 'muted-sm';
    desc.textContent =
      'Ask anything about your active client chat. In Ask First mode you review every draft; in Auto-Insert Draft mode replies drop into your chat box — never auto-sent.';
    welcome.append(tape, title, desc);
    stream.appendChild(welcome);
    return;
  }

  for (const msg of state.copilotMessages) {
    if (msg.role === 'user') {
      const row = document.createElement('div');
      row.className = 'user-msg-row';
      const bubble = document.createElement('div');
      bubble.className = 'user-bubble';
      bubble.textContent = msg.text;
      row.appendChild(bubble);
      stream.appendChild(row);
      continue;
    }

    const row = document.createElement('div');
    row.className = 'bot-msg-row';

    const avatar = document.createElement('div');
    avatar.className = 'bot-avatar';
    avatar.appendChild(createSvgIcon(SPARKLE_ICON_PATHS));

    const card = document.createElement('article');
    card.className = 'paper-card card-taped bot-card';
    const tape = document.createElement('span');
    tape.className = 'masking-tape';
    tape.setAttribute('aria-hidden', 'true');
    card.appendChild(tape);

    const bullets = parseAnswerBullets(msg.answer);

    const head = document.createElement('div');
    head.className = 'row-between row-wrap';
    const title = document.createElement('span');
    title.className = 'card-heading';
    title.textContent = 'BriefReady Co-Pilot';
    head.appendChild(title);

    if (bullets.length > 1) {
      const badge = document.createElement('span');
      badge.className = /missing|unclear/i.test(msg.question || '')
        ? 'badge badge-rose'
        : 'badge badge-blue';
      badge.textContent = `${bullets.length} ${/missing/i.test(msg.question || '') ? 'items' : 'points'}`;
      head.appendChild(badge);
    } else if (msg.tone && msg.tone !== 'none') {
      const badge = document.createElement('span');
      badge.className =
        msg.tone === 'firm'
          ? 'badge badge-rose'
          : msg.tone === 'neutral'
            ? 'badge badge-muted'
            : 'badge badge-green';
      badge.textContent = msg.tone;
      head.appendChild(badge);
    }
    card.appendChild(head);

    const ul = document.createElement('ul');
    ul.className = 'bot-bullets';
    bullets.forEach((line, idx) => {
      const li = document.createElement('li');
      li.className = 'bot-bullet-item';
      const dot = document.createElement('span');
      dot.className =
        idx < 2 ? 'bullet-dot' : idx < 4 ? 'bullet-dot bullet-dot-amber' : 'bullet-dot bullet-dot-cobalt';
      dot.setAttribute('aria-hidden', 'true');

      const span = document.createElement('span');
      const colonIdx = line.indexOf(':');
      if (colonIdx > 1 && colonIdx < 32) {
        const strong = document.createElement('strong');
        strong.textContent = line.slice(0, colonIdx + 1);
        span.appendChild(strong);
        span.appendChild(document.createTextNode(line.slice(colonIdx + 1)));
      } else {
        span.textContent = line;
      }

      li.append(dot, span);
      ul.appendChild(li);
    });
    card.appendChild(ul);

    if (msg.suggestedReply) {
      const formattedReply = formatDraftReplyText(msg.suggestedReply);
      const draftBox = document.createElement('div');
      draftBox.className = 'draft-box';

      const draftHead = document.createElement('div');
      draftHead.className = 'row-between';
      const lbl = document.createElement('span');
      lbl.className = 'draft-eyebrow';
      lbl.textContent = 'Draft Reply for Client';
      const langPill = document.createElement('span');
      langPill.className = 'lang-pill';
      langPill.textContent = isHinglishText(formattedReply) ? 'Hinglish' : 'EN';
      draftHead.append(lbl, langPill);

      const draftText = document.createElement('p');
      draftText.className = 'draft-text';
      draftText.textContent = formattedReply;

      const actions = document.createElement('div');
      actions.className = 'grid-2';

      const insertBtn = document.createElement('button');
      insertBtn.type = 'button';
      insertBtn.className = 'btn btn-cobalt btn-md';
      insertBtn.appendChild(createSvgIcon(REPLY_ICON_PATHS, 'btn-icon-sm'));
      const insLbl = document.createElement('span');
      insLbl.textContent = 'Insert into Chat';
      insertBtn.appendChild(insLbl);
      insertBtn.addEventListener('click', () => {
        void insertIntoActiveChat(formattedReply);
      });

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'btn btn-outline btn-md';
      copyBtn.appendChild(createSvgIcon(COPY_ICON_PATHS, 'btn-icon-sm'));
      const copyLbl = document.createElement('span');
      copyLbl.textContent = 'Copy';
      copyBtn.appendChild(copyLbl);
      copyBtn.addEventListener('click', () => {
        void copyText(formattedReply);
      });

      actions.append(insertBtn, copyBtn);
      draftBox.append(draftHead, draftText, actions);
      card.appendChild(draftBox);
    }

    row.append(avatar, card);
    stream.appendChild(row);
  }

  stream.scrollTop = stream.scrollHeight;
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

  // Bug #4 fix: always grab fresh active-tab messages when on a supported tab
  const tab = await refreshSiteIndicator();
  if (tab && detectSupportedSite(tab.url || '').supported) {
    await readFromActiveTab('chat-input', { silent: true });
  }

  const chatText = $('chat-input').value.trim();
  const briefSummary = buildBriefSummaryText(state.currentBrief);
  if (!chatText && !briefSummary) {
    showError('Open WhatsApp Web, Gmail, or LinkedIn — or paste a chat in the Chat tab first.');
    return;
  }

  const workType = (state.currentBrief && state.currentBrief.workType) || 'auto';
  state.busy.copilot = true;
  $('copilot-send-btn').disabled = true;
  document.querySelectorAll('.quick-chip').forEach((c) => {
    c.disabled = true;
  });

  state.copilotMessages.push({ role: 'user', text: question });
  if (presetQuestion === undefined) input.value = '';
  renderCopilotStream();

  try {
    const res = await fetch(`${API_BASE}/api/assistant`, {
      method: 'POST',
      credentials: 'include',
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
      renderCopilotStream();
      return;
    }

    const suggestedReply = formatDraftReplyText(String(body.suggestedReply || '').trim());
    state.copilotMessages.push({
      role: 'assistant',
      question,
      answer: String(body.answer || 'Not mentioned in chat.'),
      suggestedReply,
      tone: String(body.tone || 'none'),
    });
    renderCopilotStream();

    // Auto-Insert Draft mode: drops draft into composer ONLY — NEVER clicks Send.
    if (state.copilotMode === 'auto' && suggestedReply) {
      await insertIntoActiveChat(suggestedReply, {
        fallbackCopy: true,
        toastPrefix: 'Auto-inserted draft',
      });
    }
  } catch {
    showError('Network error reaching BriefReady Co-Pilot.');
    state.copilotMessages.pop();
    renderCopilotStream();
  } finally {
    state.busy.copilot = false;
    $('copilot-send-btn').disabled = false;
    document.querySelectorAll('.quick-chip').forEach((c) => {
      c.disabled = false;
    });
  }
}

/* ========================= INIT ========================= */
document.addEventListener('DOMContentLoaded', () => {
  chrome.storage.local.get(
    ['workspaceHandle', 'workspaceConnected', 'savedChats', 'copilotMode'],
    async (stored) => {
      state.workspaceHandle = String(stored.workspaceHandle || '');
      state.workspaceConnected = Boolean(stored.workspaceConnected);
      state.copilotMode = stored.copilotMode === 'auto' ? 'auto' : 'ask';
      state.savedChats =
        stored.savedChats && typeof stored.savedChats === 'object'
          ? stored.savedChats
          : {};

      $('ws-handle').value = state.workspaceHandle;
      renderCopilotMode();
      renderWorkspaceUI();
      updateChangeOrderTotal();

      const tab = await refreshSiteIndicator();
      const urlKey = getChatKeyFromUrl(tab && tab.url ? tab.url : '');
      if (state.savedChats[urlKey]) {
        restoreChatForKey(urlKey);
      } else {
        const latestKey = Object.keys(state.savedChats).sort(
          (a, b) => (state.savedChats[b].updatedAt || 0) - (state.savedChats[a].updatedAt || 0)
        )[0];
        if (latestKey) restoreChatForKey(latestKey);
        else renderSavedChatsRow();
      }

      // Silently auto-sync with active usebriefready.vercel.app session cookie
      void fetchWorkspaceBriefs({ silentOnSignedOut: true });
    }
  );

  // Navigation
  $('tab-chat').addEventListener('click', () => switchTab('chat'));
  $('tab-report').addEventListener('click', () => switchTab('report'));
  $('tab-scope').addEventListener('click', () => switchTab('scope'));
  $('tab-copilot').addEventListener('click', () => switchTab('copilot'));

  $('open-sync-btn').addEventListener('click', openSyncView);
  $('header-status-pill').addEventListener('click', openSyncView);
  $('sync-back-btn').addEventListener('click', closeSyncView);
  $('session-open-sync-btn').addEventListener('click', openSyncView);

  // Dismissible banners
  $('toast-dismiss-btn').addEventListener('click', () => {
    $('global-toast').hidden = true;
  });
  $('session-dismiss-btn').addEventListener('click', () => {
    showSessionExpired(false);
  });
  $('error-dismiss-btn').addEventListener('click', () => {
    showError('');
  });

  // Tab 1: Chat
  $('live-watch-toggle').addEventListener('click', toggleLiveWatch);
  $('swap-roles-btn').addEventListener('click', swapClientYouRoles);
  $('pause-read-btn').addEventListener('click', () => {
    if (state.liveWatchTimer) {
      stopLiveWatch();
      showToast('Live Watch paused.');
    } else {
      showError('');
      void readFromActiveTab('chat-input', { silent: false });
    }
  });
  $('toggle-raw-edit-btn').addEventListener('click', () => {
    const wrap = $('raw-editor-wrap');
    const nextHidden = !wrap.hidden;
    wrap.hidden = nextHidden;
    $('toggle-raw-edit-btn').setAttribute('aria-expanded', String(!nextHidden));
    if (!nextHidden) $('chat-input').focus();
  });
  $('chat-input').addEventListener('input', () => {
    const text = $('chat-input').value;
    updateChatCount();
    renderThreadPreview(text);
    updateExtraAskBanner(text);
    saveCurrentChatDraft();
    renderSavedChatsRow();
  });
  $('load-sample-btn').addEventListener('click', () => {
    $('chat-input').value = SAMPLE_CHAT;
    updateChatCount();
    renderThreadPreview(SAMPLE_CHAT);
    updateExtraAskBanner(SAMPLE_CHAT);
    saveCurrentChatDraft();
    renderSavedChatsRow();
    showToast('Loaded sample EN/Hinglish chat.');
  });
  $('clear-chat-btn').addEventListener('click', clearCurrentChat);
  $('analyze-btn').addEventListener('click', () => {
    void analyzeRequest();
  });
  $('load-existing-btn').addEventListener('click', openSyncView);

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

  // Tab 2: Report
  $('report-go-chat-btn').addEventListener('click', () => switchTab('chat'));
  $('report-copy-link-btn').addEventListener('click', async () => {
    const saved = await ensureBriefSaved();
    if (saved) {
      await copyText(`${API_BASE}/c/${saved.clientId}`, 'Shareable client link copied!');
    }
  });
  $('report-open-brief-btn').addEventListener('click', async () => {
    const saved = await ensureBriefSaved();
    if (saved) {
      chrome.tabs.create({ url: `${API_BASE}/b/${saved.editId}` });
    }
  });
  $('report-send-followup-btn').addEventListener('click', async () => {
    await ensureBriefSaved();
    const msg = buildFollowupMessage();
    if (msg) await insertIntoActiveChat(msg);
  });

  // Tab 3: Scope
  $('scope-read-btn').addEventListener('click', () => {
    void readFromActiveTab('scope-input', { silent: false });
  });
  $('scope-check-btn').addEventListener('click', () => {
    void checkScope();
  });
  $('co-currency').addEventListener('change', updateChangeOrderTotal);
  $('co-fee').addEventListener('input', updateChangeOrderTotal);
  $('co-gst').addEventListener('input', updateChangeOrderTotal);
  $('co-create-btn').addEventListener('click', () => {
    void createChangeOrder();
  });
  $('co-refresh-btn').addEventListener('click', () => {
    if (state.currentEditId) void fetchChangeOrders(state.currentEditId);
  });

  // Tab 4: Co-Pilot
  $('mode-ask').addEventListener('click', () => {
    state.copilotMode = 'ask';
    renderCopilotMode();
    persistWorkspaceMeta();
  });
  $('mode-auto').addEventListener('click', () => {
    state.copilotMode = 'auto';
    renderCopilotMode();
    persistWorkspaceMeta();
    showToast('Auto-Insert Draft enabled (never auto-sends).');
  });
  $('copilot-form').addEventListener('submit', (ev) => {
    ev.preventDefault();
    void askCopilot();
  });
  document.querySelectorAll('.quick-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const q = chip.getAttribute('data-question') || chip.textContent.trim();
      if (q) void askCopilot(q);
    });
  });

  // View 5: Workspace Sync
  $('sync-now-btn').addEventListener('click', () => {
    void fetchWorkspaceBriefs({ userTriggered: true });
  });
  $('toggle-pin-row').addEventListener('click', () => {
    const body = $('pin-fallback-body');
    const nextHidden = !body.hidden;
    body.hidden = nextHidden;
    $('toggle-pin-row').setAttribute('aria-expanded', String(!nextHidden));
  });
  $('ws-connect-btn').addEventListener('click', () => {
    void connectWorkspaceWithPin();
  });
  $('ws-signout-btn').addEventListener('click', () => {
    void disconnectWorkspace();
  });

  window.addEventListener('unload', stopLiveWatch);
});
