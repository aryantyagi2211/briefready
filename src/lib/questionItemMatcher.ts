import type { BriefItem } from './schema';

interface MatchGroup {
  categories: readonly string[];
  terms: readonly string[];
}

const MATCH_GROUPS: readonly MatchGroup[] = [
  {
    categories: ['deadline', 'timeline'],
    terms: ['deadline', 'timeline', 'launch', 'when', 'date', 'jaldi', 'kab'],
  },
  {
    categories: ['content_owner'],
    terms: ['content', 'photo', 'photos', 'copy', 'menu', 'owner', 'text', 'logo', 'image', 'images'],
  },
  {
    categories: ['pages_screens', 'deliverables_formats'],
    terms: ['page', 'pages', 'screen', 'screens', 'count'],
  },
  {
    categories: ['brand_direction', 'audience_tone'],
    terms: ['style', 'design', 'look', 'modern', 'visual', 'reference', 'color', 'colour', 'font', 'brand'],
  },
  {
    categories: ['budget', 'taxes_gst'],
    terms: ['budget', 'cost', 'price', 'sasta', 'gst', 'tax', 'invoice'],
  },
  {
    categories: ['features'],
    terms: ['feature', 'features', 'payment', 'whatsapp', 'booking', 'login', 'form', 'integration'],
  },
  {
    categories: ['revisions'],
    terms: ['revision', 'revisions'],
  },
  {
    categories: ['definition_of_done'],
    terms: ['done', 'finish', 'complete', 'handover', 'acceptance'],
  },
  {
    categories: ['hosting_domain'],
    terms: ['hosting', 'host', 'domain'],
  },
] as const;

const IGNORED_TOKENS = new Set([
  'a',
  'an',
  'and',
  'are',
  'be',
  'do',
  'for',
  'how',
  'i',
  'in',
  'is',
  'it',
  'me',
  'need',
  'of',
  'or',
  'should',
  'the',
  'they',
  'to',
  'we',
  'what',
  'which',
  'will',
  'with',
  'you',
]);

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function normalizeCategory(value: string): string {
  return value.trim().toLowerCase().replace(/[\s-]+/g, '_');
}

function getTokens(value: string): Set<string> {
  return new Set(
    normalizeText(value)
      .split(/\s+/)
      .filter((token) => token.length > 1 && !IGNORED_TOKENS.has(token))
  );
}

function matchesTerm(text: string, term: string): boolean {
  const normalizedText = ` ${normalizeText(text)} `;
  return normalizedText.includes(` ${normalizeText(term)} `);
}

function scoreMatch(question: string, item: BriefItem): number {
  const itemText = `${item.id} ${item.category} ${item.label}`;
  const questionTokens = getTokens(question);
  const itemTokens = getTokens(itemText);
  let score = 0;

  for (const token of questionTokens) {
    if (itemTokens.has(token)) score += 1;
  }

  for (const group of MATCH_GROUPS) {
    const questionMatches = group.terms.some((term) => matchesTerm(question, term));
    if (!questionMatches) continue;

    const categoryMatches = group.categories.includes(
      normalizeCategory(item.category)
    );
    const itemMatches = categoryMatches || group.terms.some((term) => matchesTerm(itemText, term));
    if (itemMatches) score += categoryMatches ? 6 : 4;
  }

  return score;
}

export function findQuestionItemMatch(
  question: string,
  items: readonly BriefItem[]
): BriefItem | undefined {
  let bestMatch: BriefItem | undefined;
  let bestScore = 0;

  for (const item of items) {
    const score = scoreMatch(question, item);
    if (score > bestScore) {
      bestMatch = item;
      bestScore = score;
    }
  }

  return bestMatch;
}
