// BriefReady on-demand active-tab reader & safe reply inserter.
// Injected ONLY when the user clicks "Read Active Chat", "Insert Reply",
// or enables opt-in "Live Watch (15s)" while the side panel is open.
// NEVER sends messages automatically.

(() => {
  function cleanText(raw) {
    return String(raw || '')
      .replace(/\u200b/g, '')
      .replace(/\r\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function extractSelectedText() {
    const sel = window.getSelection();
    const text = sel ? cleanText(sel.toString()) : '';
    return text.length >= 5 ? text : '';
  }

  function readWhatsApp() {
    const selectors = [
      'div[data-testid="msg-container"] .copyable-text span.selectable-text',
      'div.copyable-text span.selectable-text',
      'div[role="row"] span.selectable-text',
    ];
    for (const selector of selectors) {
      const nodes = Array.from(document.querySelectorAll(selector));
      const lines = nodes
        .map((el) => cleanText(el.innerText || el.textContent))
        .filter((line) => line.length > 0);
      if (lines.length > 0) {
        return lines.slice(-25).join('\n');
      }
    }
    return '';
  }

  function readGmail() {
    const selectors = [
      'div.a3s.aiL',
      'div[data-message-id] div.a3s',
      'div[role="listitem"] .ii.gt',
    ];
    for (const selector of selectors) {
      const nodes = Array.from(document.querySelectorAll(selector));
      const blocks = nodes
        .map((el) => cleanText(el.innerText || el.textContent))
        .filter((block) => block.length > 0);
      if (blocks.length > 0) {
        return blocks.slice(-6).join('\n\n---\n\n');
      }
    }
    return '';
  }

  function readLinkedIn() {
    const selectors = [
      '.msg-s-event-listitem__body',
      '.msg-s-message-list-content p',
      '[data-test-msg-body]',
    ];
    for (const selector of selectors) {
      const nodes = Array.from(document.querySelectorAll(selector));
      const lines = nodes
        .map((el) => cleanText(el.innerText || el.textContent))
        .filter((line) => line.length > 0);
      if (lines.length > 0) {
        return lines.slice(-25).join('\n');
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
        error: 'No reply box detected on this tab. Text copied? Use Copy fallback.',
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
