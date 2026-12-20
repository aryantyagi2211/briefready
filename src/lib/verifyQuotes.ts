import type { BriefItem, QuoteSpan } from './schema';

const UNVERIFIED_NOTE_SUFFIX =
  ' (Quote could not be verified in original text — please confirm)';

interface NormalizedText {
  text: string;
  indexMap: number[];
}

function normalizeChar(ch: string): string {
  switch (ch) {
    case '\u2018':
    case '\u2019':
    case '\u201A':
    case '\u201B':
    case '\u2032':
      return "'";
    case '\u201C':
    case '\u201D':
    case '\u201E':
    case '\u201F':
    case '\u2033':
      return '"';
    case '\u2010':
    case '\u2011':
    case '\u2012':
    case '\u2013':
    case '\u2014':
    case '\u2015':
    case '\u2212':
      return '-';
    case '\u2026':
      return '...';
    case '\u00A0':
      return ' ';
    default:
      return ch;
  }
}

/**
 * Normalizes whitespace, newlines, curly quotes, dashes, and ellipsis while
 * maintaining a per-character index map back to the un-normalized source string.
 */
function normalizeWithMap(input: string): NormalizedText {
  const chars: string[] = [];
  const indexMap: number[] = [];
  let pendingSpaceIndex: number | null = null;

  for (let i = 0; i < input.length; i += 1) {
    const raw = input[i];
    const mapped = normalizeChar(raw);

    if (/^\s$/.test(mapped)) {
      if (chars.length > 0 && pendingSpaceIndex === null) {
        pendingSpaceIndex = i;
      }
      continue;
    }

    if (pendingSpaceIndex !== null) {
      chars.push(' ');
      indexMap.push(pendingSpaceIndex);
      pendingSpaceIndex = null;
    }

    const lowered = mapped.toLowerCase();
    for (let j = 0; j < lowered.length; j += 1) {
      chars.push(lowered[j]);
      indexMap.push(i);
    }
  }

  return {
    text: chars.join(''),
    indexMap,
  };
}

/**
 * Verifies that a quote appears verbatim (or after safe whitespace/punctuation
 * normalization) in `originalText`. Returns exact offsets into `originalText`
 * so UI highlighting aligns accurately.
 */
export function verifyQuote(quoteText: string, originalText: string): QuoteSpan {
  if (!quoteText || !quoteText.trim() || !originalText) {
    return {
      text: quoteText,
      startIndex: -1,
      endIndex: -1,
      verified: false,
    };
  }

  // Pass 1: Exact case-insensitive substring match
  const lowerOriginal = originalText.toLowerCase();
  const lowerQuote = quoteText.toLowerCase();
  const exactIndex = lowerOriginal.indexOf(lowerQuote);

  if (exactIndex !== -1 && lowerQuote.length === quoteText.length) {
    const endIndex = exactIndex + quoteText.length;
    return {
      text: originalText.slice(exactIndex, endIndex),
      startIndex: exactIndex,
      endIndex,
      verified: true,
    };
  }

  // Pass 2: Normalized whitespace / curly quotes / dashes match mapped back
  const normOriginal = normalizeWithMap(originalText);
  const normQuote = normalizeWithMap(quoteText);

  if (normQuote.text.length === 0) {
    return {
      text: quoteText,
      startIndex: -1,
      endIndex: -1,
      verified: false,
    };
  }

  const normIndex = normOriginal.text.indexOf(normQuote.text);
  if (normIndex !== -1) {
    const startIndex = normOriginal.indexMap[normIndex];
    const lastNormIdx = normIndex + normQuote.text.length - 1;
    const endIndex = normOriginal.indexMap[lastNormIdx] + 1;

    return {
      text: originalText.slice(startIndex, endIndex),
      startIndex,
      endIndex,
      verified: true,
    };
  }

  return {
    text: quoteText,
    startIndex: -1,
    endIndex: -1,
    verified: false,
  };
}

export interface VerifyBriefItemsResult {
  verifiedItems: BriefItem[];
  verifiedCount: number;
  droppedCount: number;
}

/**
 * Verifies every item that carries a quote against `originalText`.
 * Downgrades any `confirmed` item whose quote fails verification to `unclear`
 * and appends a plain-language warning to `note`.
 */
export function verifyBriefItems(
  items: BriefItem[],
  originalText: string
): VerifyBriefItemsResult {
  let verifiedCount = 0;
  let droppedCount = 0;

  const verifiedItems = items.map((item): BriefItem => {
    if (!item.quote) {
      return { ...item };
    }

    const verifiedQuote = verifyQuote(item.quote.text, originalText);

    if (verifiedQuote.verified) {
      verifiedCount += 1;
      return {
        ...item,
        quote: verifiedQuote,
      };
    }

    droppedCount += 1;

    if (item.status === 'confirmed') {
      const note = item.note.includes(UNVERIFIED_NOTE_SUFFIX.trim())
        ? item.note
        : `${item.note}${UNVERIFIED_NOTE_SUFFIX}`;

      return {
        ...item,
        status: 'unclear',
        note,
        quote: verifiedQuote,
      };
    }

    return {
      ...item,
      quote: verifiedQuote,
    };
  });

  return {
    verifiedItems,
    verifiedCount,
    droppedCount,
  };
}
