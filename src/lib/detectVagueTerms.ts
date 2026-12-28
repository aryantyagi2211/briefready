import type { VagueTermFlag } from './schema';

interface VagueTermRule {
  phrase: string;
  prompt: string;
}

const VAGUE_TERM_RULES: VagueTermRule[] = [
  // Multi-word EN & Hinglish phrases (checked first so they win over shorter overlaps)
  {
    phrase: 'budget-friendly',
    prompt: 'What is your target budget range (in INR or USD)?',
  },
  {
    phrase: 'seo-friendly',
    prompt:
      'Do you only need basic meta tags and clean headings, or full keyword research and content SEO?',
  },
  {
    phrase: 'abhi chahiye',
    prompt: 'What exact date and time do you need the first draft and final delivery?',
  },
  {
    phrase: 'simple sa',
    prompt:
      'Which exact sections, pages, or features should be included (and what should be left out)?',
  },
  {
    phrase: 'zyada nahi',
    prompt:
      'What exact limit do you have in mind for pages, features, revisions, or budget?',
  },
  {
    phrase: 'dekh lenge',
    prompt:
      'Can we lock this decision before starting so scope, cost, and timeline stay accurate?',
  },
  {
    phrase: 'baad mein',
    prompt:
      'Can you share a concrete date or decision milestone instead of "baad mein"?',
  },
  {
    phrase: 'baad me',
    prompt:
      'Can you share a concrete date or decision milestone instead of "baad me"?',
  },
  {
    phrase: 'similar to',
    prompt:
      'Which exact elements from the reference do you like (layout, colors, features, or tone)?',
  },
  {
    phrase: 'if possible',
    prompt:
      'Should this be included as a confirmed deliverable (with adjusted budget/timeline) or treated as an optional add-on?',
  },
  {
    phrase: 'agar ho sake',
    prompt:
      'Is this a confirmed requirement for the current quote, or an optional add-on for later?',
  },
  {
    phrase: 'ho sake to',
    prompt:
      'Is this a confirmed requirement for the current quote, or an optional add-on for later?',
  },

  // English single-word terms
  {
    phrase: 'professional',
    prompt:
      'Share 1–2 reference brands or websites that match the look and tone you want.',
  },
  {
    phrase: 'responsive',
    prompt:
      'Should this be tested specifically for mobile, tablet, and desktop breakpoints (or mobile-first only)?',
  },
  {
    phrase: 'affordable',
    prompt: 'What exact budget range are you comfortable with for this project?',
  },
  {
    phrase: 'standard',
    prompt:
      'Which specific deliverables and features count as "standard" for you?',
  },
  {
    phrase: 'minimal',
    prompt:
      'Share a minimal reference example and confirm which elements must stay on screen.',
  },
  {
    phrase: 'premium',
    prompt:
      'What makes it feel "premium" to you — custom animations, photography, typography, or a specific brand reference?',
  },
  {
    phrase: 'quickly',
    prompt: 'What exact delivery date are you aiming for?',
  },
  {
    phrase: 'modern',
    prompt:
      'Share 1–2 examples of "modern" designs you like so we align on visual style.',
  },
  {
    phrase: 'simple',
    prompt:
      'How many exact pages/screens/deliverables and features should be included?',
  },
  {
    phrase: 'urgent',
    prompt:
      'What is the hard deadline, and does rush delivery affect your budget?',
  },
  {
    phrase: 'normal',
    prompt:
      'Define the exact features, pages, or format you expect instead of "normal".',
  },
  {
    phrase: 'clean',
    prompt:
      'Share a visual reference so we agree on whitespace, colors, and layout density.',
  },
  {
    phrase: 'cheap',
    prompt:
      'What is your maximum budget, and which features can we cut to fit it?',
  },
  {
    phrase: 'sleek',
    prompt:
      'Share 1–2 visual references that match the "sleek" style you have in mind.',
  },
  {
    phrase: 'basic',
    prompt:
      'List the exact must-have items to include in this basic version.',
  },
  {
    phrase: 'fast',
    prompt:
      'Do you mean a fast delivery deadline or fast page load speed (or both)? Share a specific target.',
  },
  {
    phrase: 'asap',
    prompt: 'What exact calendar date do you need this delivered?',
  },
  {
    phrase: 'soon',
    prompt: 'What exact date or week do you need this finished?',
  },
  {
    phrase: 'approx',
    prompt: 'Share a concrete target number, range, or date instead of "approx".',
  },
  {
    phrase: 'best',
    prompt:
      'What is your #1 success metric for this project (e.g. leads, sales, signups, brand recall)?',
  },
  {
    phrase: 'good',
    prompt:
      'What specific outcome or reference example defines "good" for you?',
  },
  {
    phrase: 'nice',
    prompt:
      'Share 1–2 examples of the look, tone, or quality level you like.',
  },
  {
    phrase: 'like',
    prompt:
      'If comparing to a reference, which exact parts should we keep vs. change?',
  },
  {
    phrase: 'etc',
    prompt:
      'Replace "etc" with the complete list of items so nothing is missed or unexpectedly added later.',
  },
  {
    phrase: 'maybe',
    prompt:
      'Confirm whether this item is definitely in scope or left out before locking the quote.',
  },
  {
    phrase: 'possibly',
    prompt:
      'Confirm whether this item is definitely in scope or left out before locking the quote.',
  },

  // Hinglish terms
  {
    phrase: 'badhiya',
    prompt:
      'Share 1–2 references or criteria so we agree on what "badhiya" looks like.',
  },
  {
    phrase: 'badiya',
    prompt:
      'Share 1–2 references or criteria so we agree on what "badiya" looks like.',
  },
  {
    phrase: 'achha',
    prompt:
      'Share 1–2 references or specific criteria that define "achha" for this project.',
  },
  {
    phrase: 'accha',
    prompt:
      'Share 1–2 references or specific criteria that define "accha" for this project.',
  },
  {
    phrase: 'jaldi',
    prompt: 'What exact deadline date do you need this delivered by?',
  },
  {
    phrase: 'sasta',
    prompt:
      'What is your exact budget cap, and which features can we skip to stay within it?',
  },
  {
    phrase: 'thoda',
    prompt:
      'Specify the exact quantity, scope, or degree instead of "thoda".',
  },
];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

interface RawMatch {
  term: string;
  startIndex: number;
  endIndex: number;
  prompt: string;
  length: number;
}

/**
 * Detects vague English and Hinglish terms in `originalText` using word
 * boundaries so substrings inside other words (e.g., `fast` in `breakfast`)
 * do not false-trigger. Returns non-overlapping matches sorted by `startIndex`.
 */
export function detectVagueTerms(originalText: string): VagueTermFlag[] {
  if (!originalText) {
    return [];
  }

  const candidates: RawMatch[] = [];

  for (const rule of VAGUE_TERM_RULES) {
    // Allow flexible whitespace inside multi-word phrases
    const patternBody = escapeRegExp(rule.phrase).replace(/\s+/g, '\\s+');
    const regex = new RegExp(`\\b${patternBody}\\b`, 'gi');

    let match: RegExpExecArray | null = regex.exec(originalText);
    while (match !== null) {
      const startIndex = match.index;
      const endIndex = startIndex + match[0].length;
      const before = startIndex > 0 ? originalText[startIndex - 1] : '';
      const after = endIndex < originalText.length ? originalText[endIndex] : '';

      // Avoid matching words joined by hyphens to larger words unless part of the rule
      const insideHyphenatedWord = before === '-' || after === '-';

      if (!insideHyphenatedWord) {
        candidates.push({
          term: match[0],
          startIndex,
          endIndex,
          prompt: rule.prompt,
          length: match[0].length,
        });
      }

      match = regex.exec(originalText);
    }
  }

  // Sort by earliest startIndex, then longest match first so phrases win over single words
  candidates.sort((a, b) => {
    if (a.startIndex !== b.startIndex) {
      return a.startIndex - b.startIndex;
    }
    return b.length - a.length;
  });

  // Select non-overlapping matches
  const selected: VagueTermFlag[] = [];
  let lastEnd = -1;

  for (const candidate of candidates) {
    if (candidate.startIndex >= lastEnd) {
      selected.push({
        id: `vague-${selected.length + 1}`,
        term: candidate.term,
        startIndex: candidate.startIndex,
        endIndex: candidate.endIndex,
        prompt: candidate.prompt,
      });
      lastEnd = candidate.endIndex;
    }
  }

  return selected;
}
