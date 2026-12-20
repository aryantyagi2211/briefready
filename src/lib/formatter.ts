import type { BriefItem, BriefResult, WorkType } from './schema';

const WORK_TYPE_LABELS: Record<WorkType, string> = {
  website_app: 'Website / App',
  design: 'Design / Branding',
  content: 'Content / Copy',
  general: 'Project',
};

/**
 * Generates a concise, polite, ready-to-paste WhatsApp message listing
 * open client questions sorted by priority (1 = blocker -> 2 -> 3).
 */
export function buildWhatsAppQuestions(brief: BriefResult): string {
  const sorted = [...brief.questions].sort((a, b) => a.priority - b.priority);
  const label = WORK_TYPE_LABELS[brief.workType];

  if (sorted.length === 0) {
    return `Hi! Thanks for sharing your ${label.toLowerCase()} request. Everything looks clear on my end — I'll send over the final brief and timeline shortly.`;
  }

  const lines: string[] = [
    `Hi! Thanks for sharing your ${label.toLowerCase()} request.`,
    'Before I lock the scope, timeline, and quote, could you quickly confirm these?',
    '',
  ];

  sorted.forEach((q, idx) => {
    const tag = q.priority === 1 ? ' (Key)' : '';
    lines.push(`${idx + 1}. ${q.question}${tag}`);
  });

  lines.push('');
  lines.push(
    'You can just reply by number (e.g. "1. 5 pages, 2. ..."). Thanks!'
  );

  return lines.join('\n');
}

function formatItemLine(item: BriefItem, includeQuote: boolean): string {
  const parts: string[] = [`- **${item.label}** (\`${item.category}\`)`];

  if (includeQuote && item.quote) {
    const verificationLabel = item.quote.verified
      ? 'verified quote'
      : 'unverified quote';
    parts.push(` — _"${item.quote.text}"_ (${verificationLabel})`);
  }

  if (item.clientAnswer) {
    parts.push(` — Client answer: ${item.clientAnswer}`);
  } else if (item.note && item.note.trim().length > 0) {
    parts.push(` — ${item.note}`);
  }

  return parts.join('');
}

/**
 * Generates a clean, structured Markdown project brief from a `BriefResult`.
 * Deterministic pure function — makes no AI calls.
 */
export function buildMarkdownBrief(brief: BriefResult): string {
  const lines: string[] = [];
  const label = WORK_TYPE_LABELS[brief.workType];

  lines.push(`# Project Brief — ${label}`);
  lines.push('');
  lines.push(
    `> Generated: ${brief.meta.createdAt} | Verified quotes: ${brief.meta.verifiedQuoteCount} | Dropped/unverified quotes: ${brief.meta.droppedQuoteCount}`
  );
  lines.push('');

  lines.push('## Original Request');
  lines.push(`> ${brief.originalRequest.replace(/\r?\n/g, '\n> ')}`);
  lines.push('');

  lines.push('## Confirmed');
  if (brief.confirmed.length === 0) {
    lines.push('- None confirmed yet.');
  } else {
    for (const item of brief.confirmed) {
      lines.push(formatItemLine(item, true));
    }
  }
  lines.push('');

  lines.push('## Unclear (Needs Confirmation)');
  if (brief.unclear.length === 0) {
    lines.push('- None.');
  } else {
    for (const item of brief.unclear) {
      lines.push(formatItemLine(item, true));
    }
  }
  lines.push('');

  lines.push('## Missing (To Be Confirmed)');
  if (brief.missing.length === 0) {
    lines.push('- None.');
  } else {
    for (const item of brief.missing) {
      lines.push(formatItemLine(item, false));
    }
  }
  lines.push('');

  lines.push('## Deliverables');
  if (brief.deliverables.length === 0) {
    lines.push('- [ ] To be confirmed');
  } else {
    for (const del of brief.deliverables) {
      const box = del.checked ? 'x' : ' ';
      lines.push(`- [${box}] ${del.text}`);
    }
  }
  lines.push('');

  lines.push('## Not Included');
  if (brief.notIncluded.length === 0) {
    lines.push('- None specified.');
  } else {
    for (const ex of brief.notIncluded) {
      lines.push(`- ${ex.text}`);
    }
  }
  lines.push('');

  lines.push('## Open Questions');
  const sortedQuestions = [...brief.questions].sort(
    (a, b) => a.priority - b.priority
  );
  if (sortedQuestions.length === 0) {
    lines.push('- No open questions.');
  } else {
    sortedQuestions.forEach((q, idx) => {
      const priorityLabel =
        q.priority === 1 ? 'P1 Blocker' : q.priority === 2 ? 'P2' : 'P3';
      lines.push(`${idx + 1}. **[${priorityLabel}]** ${q.question}`);
    });
  }

  return lines.join('\n');
}
