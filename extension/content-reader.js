// BriefReady on-demand active-tab reader & safe reply inserter.
// Injected ONLY when the user clicks "Read Active Chat", "Insert Reply",
// or enables opt-in "Live Watch (15s)" while the side panel is open.
// NEVER sends messages automatically.

(() => {
  const UI_NOISE_PATTERNS = [
    /^\d{1,2}:\d{2}(?:\s?[ap]m)?$/i,
    /^\d{1,2}\s?(?:am|pm)$/i,
    /^(?:today|yesterday|monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/i,
    /^\d+\s+unread\s+messages?$/i,
    /^\d{1,3}$/,
    /^(?:edited|read|delivered|sent|seen|forwarded|react|reply|like|love|laugh|wow|sad|angry|more options|send a reaction|click to view)$/i,
    /^(?:messages and calls are end-to-end encrypted.*)$/i,
  ];

  function cleanText(raw) {
    return String(raw || '')
      .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '')
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function isNoiseLine(line) {
    const trimmed = cleanText(line);
    if (!trimmed) return true;
    return UI_NOISE_PATTERNS.some((pattern) => pattern.test(trimmed));
  }

  function stripNoiseLines(raw) {
    return cleanText(raw)
      .split('\n')
      .map((line) => cleanText(line))
      .filter((line) => !isNoiseLine(line))
      .join('\n')
      .trim();
  }

  function extractSelectedText() {
    const sel = window.getSelection();
    const text = sel ? stripNoiseLines(sel.toString()) : '';
    return text.length >= 5 ? text : '';
  }

  function parsePrePlainSender(prePlain) {
    // WhatsApp format: "[10:21 AM, 12/27/2026] Ramesh: "
    const match = String(prePlain || '').match(/\]\s*([^:]{1,60}):\s*$/);
    return match ? cleanText(match[1]) : '';
  }

  function readWhatsApp() {
    const structuredContainers = Array.from(
      document.querySelectorAll(
        'div[data-testid="msg-container"], div.message-in, div.message-out'
      )
    );
    const seenContainers = new Set();
    const formatted = [];

    for (const node of structuredContainers) {
      // Avoid double-counting when msg-container sits inside message-in/out
      const keyNode = node.closest('[data-id]') || node;
      if (seenContainers.has(keyNode)) continue;
      seenContainers.add(keyNode);

      const textNodes = Array.from(
        node.querySelectorAll('.copyable-text span.selectable-text, span.selectable-text')
      );
      const bodyParts = textNodes
        .map((el) => stripNoiseLines(el.innerText || el.textContent))
        .filter((part) => part.length > 0);

      // Deduplicate nested selectable-text matches
      const dedupedParts = [];
      for (const part of bodyParts) {
        if (!dedupedParts.includes(part)) {
          dedupedParts.push(part);
        }
      }
      const messageBody = dedupedParts.join(' ').trim();
      if (!messageBody || isNoiseLine(messageBody)) continue;

      const dataIdAttr =
        node.getAttribute('data-id') ||
        (keyNode !== node ? keyNode.getAttribute('data-id') : '') ||
        '';
      const isOut =
        node.classList.contains('message-out') ||
        Boolean(node.closest('.message-out')) ||
        /^true_/i.test(dataIdAttr);
      const isIn =
        node.classList.contains('message-in') ||
        Boolean(node.closest('.message-in')) ||
        /^false_/i.test(dataIdAttr);

      const prePlainEl =
        node.querySelector('[data-pre-plain-text]') ||
        (node.hasAttribute('data-pre-plain-text') ? node : null);
      const sender = prePlainEl
        ? parsePrePlainSender(prePlainEl.getAttribute('data-pre-plain-text'))
        : '';

      let prefix = '';
      if (isOut) {
        prefix = 'You: ';
      } else if (isIn) {
        prefix = sender ? `Client (${sender}): ` : 'Client: ';
      } else if (sender) {
        prefix = `${sender}: `;
      }

      formatted.push(`${prefix}${messageBody}`);
    }

    if (formatted.length > 0) {
      return formatted.slice(-25).join('\n');
    }

    // Fallback flat selectors for DOM shifts
    const fallbackSelectors = [
      'div[data-testid="msg-container"] .copyable-text span.selectable-text',
      'div.copyable-text span.selectable-text',
      'div[role="row"] span.selectable-text',
    ];
    for (const selector of fallbackSelectors) {
      const nodes = Array.from(document.querySelectorAll(selector));
      const lines = nodes
        .map((el) => stripNoiseLines(el.innerText || el.textContent))
        .filter((line) => line.length > 0);
      if (lines.length > 0) {
        return lines.slice(-25).join('\n');
      }
    }
    return '';
  }

  function cleanGmailBody(el) {
    const clone = el.cloneNode(true);
    // Drop quoted reply history and signatures so old messages aren't duplicated
    const removable = clone.querySelectorAll(
      '.gmail_quote, .gmail_signature, .gmail_attr, blockquote.gmail_quote'
    );
    removable.forEach((node) => node.remove());
    return stripNoiseLines(clone.innerText || clone.textContent);
  }

  function getGmailSelfEmail() {
    const accountBtn = document.querySelector(
      'a[aria-label*="Google Account:"], a[aria-label*="@"]'
    );
    const label = accountBtn ? String(accountBtn.getAttribute('aria-label') || '') : '';
    const match = label.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
    return match ? match[1].toLowerCase() : '';
  }

  function readGmail() {
    const selfEmail = getGmailSelfEmail();
    const wrappers = Array.from(
      document.querySelectorAll('div[data-message-id], div[role="listitem"]')
    );
    const messages = [];
    const seenBodies = new Set();

    for (const wrap of wrappers) {
      const bodyEl = wrap.querySelector('div.a3s.aiL, div.a3s, .ii.gt');
      if (!bodyEl) continue;
      const bodyText = cleanGmailBody(bodyEl);
      if (!bodyText || seenBodies.has(bodyText)) continue;
      seenBodies.add(bodyText);

      const senderEl = wrap.querySelector('span.gD, [email]');
      const senderEmail = senderEl
        ? cleanText(senderEl.getAttribute('email') || '').toLowerCase()
        : '';
      const senderName = senderEl
        ? cleanText(senderEl.getAttribute('name') || senderEl.textContent)
        : '';

      const isSelf =
        (selfEmail && senderEmail && senderEmail === selfEmail) ||
        /^me$/i.test(senderName);

      let prefix = 'Client: ';
      if (isSelf) {
        prefix = 'You: ';
      } else if (senderName) {
        prefix = `Client (${senderName}): `;
      }
      messages.push(`${prefix}${bodyText}`);
    }

    if (messages.length > 0) {
      return messages.slice(-6).join('\n\n---\n\n');
    }

    // Fallback flat selector
    const fallbackNodes = Array.from(
      document.querySelectorAll('div.a3s.aiL, div[data-message-id] div.a3s, div[role="listitem"] .ii.gt')
    );
    const blocks = fallbackNodes
      .map((el) => cleanGmailBody(el))
      .filter((block) => block.length > 0);
    if (blocks.length > 0) {
      return blocks.slice(-6).join('\n\n---\n\n');
    }
    return '';
  }

  function readLinkedIn() {
    const items = Array.from(document.querySelectorAll('.msg-s-event-listitem'));
    const lines = [];
    let lastSender = '';

    for (const item of items) {
      const bodyEl = item.querySelector(
        '.msg-s-event-listitem__body, [data-test-msg-body]'
      );
      if (!bodyEl) continue;
      const text = stripNoiseLines(bodyEl.innerText || bodyEl.textContent);
      if (!text) continue;

      const senderEl = item.querySelector('.msg-s-message-group__name');
      const sender = senderEl ? cleanText(senderEl.textContent) : lastSender;
      if (sender) lastSender = sender;

      const isOther =
        item.classList.contains('msg-s-event-listitem--other') ||
        Boolean(item.closest('.msg-s-event-listitem--other'));

      let prefix = '';
      if (isOther) {
        prefix = sender ? `Client (${sender}): ` : 'Client: ';
      } else {
        prefix = 'You: ';
      }

      lines.push(`${prefix}${text}`);
    }

    if (lines.length > 0) {
      return lines.slice(-25).join('\n');
    }

    // Fallback flat selectors
    const fallbackSelectors = [
      '.msg-s-event-listitem__body',
      '.msg-s-message-list-content p',
      '[data-test-msg-body]',
    ];
    for (const selector of fallbackSelectors) {
      const nodes = Array.from(document.querySelectorAll(selector));
      const flat = nodes
        .map((el) => stripNoiseLines(el.innerText || el.textContent))
        .filter((line) => line.length > 0);
      if (flat.length > 0) {
        return flat.slice(-25).join('\n');
      }
    }
    return '';
  }

  function readActiveChat() {
    const selected = extractSelectedText();
    const host = window.location.hostname;
    let source = 'selection';
    let text = '';

    if (host === 'web.whatsapp.com') {
      source = 'whatsapp';
      text = readWhatsApp();
    } else if (host === 'mail.google.com') {
      source = 'gmail';
      text = readGmail();
    } else if (host === 'www.linkedin.com' || host.endsWith('.linkedin.com')) {
      source = 'linkedin';
      text = readLinkedIn();
    }

    if (!text && selected) {
      return {
        ok: true,
        source: 'selection',
        text: selected.slice(0, 7500),
        url: window.location.href,
      };
    }

    if (text) {
      return {
        ok: true,
        source,
        text: text.slice(0, 7500),
        url: window.location.href,
      };
    }

    return {
      ok: false,
      source,
      error:
        'Could not detect visible chat messages on this page. Highlight the client text and try again, or paste it directly into the side panel.',
    };
  }

  function findComposeBox() {
    const host = window.location.hostname;
    let selectors = [];

    if (host === 'web.whatsapp.com') {
      selectors = [
        'footer div[contenteditable="true"][role="textbox"]',
        'div[data-testid="conversation-compose-box-input"]',
        'div[contenteditable="true"][data-tab="10"]',
      ];
    } else if (host === 'mail.google.com') {
      selectors = [
        'div[aria-label="Message Body"][contenteditable="true"]',
        'div.Am.Al.editable[contenteditable="true"]',
        'div[g_editable="true"][contenteditable="true"]',
      ];
    } else if (host === 'www.linkedin.com' || host.endsWith('.linkedin.com')) {
      selectors = [
        'div.msg-form__contenteditable[contenteditable="true"]',
        'div[role="textbox"][contenteditable="true"]',
      ];
    } else {
      selectors = [
        'div[contenteditable="true"][role="textbox"]',
        'textarea',
      ];
    }

    for (const selector of selectors) {
      const el = document.querySelector(selector);
      if (el) return el;
    }
    return null;
  }

  function insertReply(replyText) {
    const text = String(replyText || '').trim();
    if (!text) {
      return { ok: false, error: 'Nothing to insert.' };
    }

    const box = findComposeBox();
    if (!box) {
      return {
        ok: false,
        error: 'No reply box detected on this tab.',
      };
    }

    try {
      box.focus();

      if (box.tagName === 'TEXTAREA' || box.tagName === 'INPUT') {
        const setter = Object.getOwnPropertyDescriptor(
          window.HTMLTextAreaElement.prototype,
          'value'
        )?.set;
        if (setter) {
          setter.call(box, text);
        } else {
          box.value = text;
        }
        box.dispatchEvent(new Event('input', { bubbles: true }));
        box.dispatchEvent(new Event('change', { bubbles: true }));
        return { ok: true };
      }

      // React / contenteditable safe insertion (never submits/sends!)
      const inserted = document.execCommand && document.execCommand('insertText', false, text);
      if (!inserted) {
        box.textContent = text;
        try {
          box.dispatchEvent(
            new InputEvent('input', {
              bubbles: true,
              cancelable: true,
              inputType: 'insertText',
              data: text,
            })
          );
        } catch {
          box.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }
      return { ok: true };
    } catch {
      return {
        ok: false,
        error: 'Could not insert into compose box. Please use Copy and paste manually.',
      };
    }
  }

  // Expose lightweight handlers on the window object for executeScript calls
  window.__briefReadyReader = {
    readActiveChat,
    insertReply,
  };
})();
