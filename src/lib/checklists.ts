import type {
  BriefItem,
  BriefResult,
  ClientQuestion,
  ExclusionItem,
  WorkType,
} from './schema';

export interface RequiredCategoryRule {
  category: string;
  aliases?: string[];
  label: string;
  priority: 1 | 2 | 3;
  question: string;
  options: string[];
}

export interface WorkTypeChecklist {
  requiredCategories: RequiredCategoryRule[];
  defaultExclusions: string[];
}

export const WORK_TYPE_CHECKLISTS: Record<WorkType, WorkTypeChecklist> = {
  website_app: {
    requiredCategories: [
      {
        category: 'pages_screens',
        label: 'Exact list of pages or screens',
        priority: 1,
        question: 'How many pages or screens do you need in the first version?',
        options: ['1 landing page', '3–5 pages', '6–10 pages', 'Not sure yet'],
      },
      {
        category: 'features',
        label: 'Core features & integrations',
        priority: 1,
        question:
          'Which features are must-haves for launch (e.g., contact form, WhatsApp button, payments, login)?',
        options: [
          'Contact / WhatsApp button',
          'Booking or lead form',
          'Online payments',
          'Admin / login dashboard',
        ],
      },
      {
        category: 'deadline',
        aliases: ['timeline'],
        label: 'Target delivery date',
        priority: 1,
        question: 'What exact date do you need this live or ready for review?',
        options: ['Within 1 week', '2 weeks', '3–4 weeks', 'Flexible'],
      },
      {
        category: 'content_owner',
        label: 'Who provides text, photos, and logo',
        priority: 1,
        question: 'Who will provide the text copy, photos, and logo?',
        options: [
          'Client will provide',
          'Need help writing/sourcing',
          'Mix of both',
        ],
      },
      {
        category: 'definition_of_done',
        label: 'Launch & handover criteria',
        priority: 2,
        question:
          'What counts as "done" for handover (e.g., live on your domain, mobile tested, source code)?',
        options: [
          'Live on my domain',
          'Staging link + source code',
          'Tested on mobile & desktop',
        ],
      },
      {
        category: 'revisions',
        label: 'Included revision rounds',
        priority: 2,
        question: 'How many rounds of revisions should be included in the quote?',
        options: ['1 round', '2 rounds', '3 rounds'],
      },
      {
        category: 'hosting_domain',
        label: 'Domain & hosting ownership',
        priority: 2,
        question: 'Do you already own the domain and hosting account?',
        options: ['Yes, both ready', 'Only domain', 'Need help buying'],
      },
      {
        category: 'taxes_gst',
        aliases: ['budget'],
        label: 'Budget range & GST/tax applicability',
        priority: 3,
        question: 'Do you need a GST invoice, and what is your target budget range?',
        options: ['No GST needed', 'GST invoice required', 'Will confirm budget'],
      },
    ],
    defaultExclusions: [
      'Domain & hosting charges',
      'Extra revision rounds beyond agreed limit',
      'GST / applicable taxes',
      'Paid stock photos, fonts, or plugins',
      'Ongoing maintenance after handover',
    ],
  },

  design: {
    requiredCategories: [
      {
        category: 'deliverables_formats',
        aliases: ['deliverable', 'pages_screens'],
        label: 'Exact deliverables & file formats',
        priority: 1,
        question:
          'Which exact assets and file formats do you need (e.g., PNG, SVG, PDF, editable source files)?',
        options: ['PNG / JPG only', 'SVG + PDF print-ready', 'Editable source files'],
      },
      {
        category: 'brand_direction',
        aliases: ['features'],
        label: 'Brand references & visual direction',
        priority: 1,
        question:
          'Can you share 1–2 visual references plus any required brand colors or fonts?',
        options: ['I have brand guidelines', 'Will share references', 'Open to ideas'],
      },
      {
        category: 'deadline',
        aliases: ['timeline'],
        label: 'Target delivery date',
        priority: 1,
        question: 'What exact date do you need the first concepts and final files?',
        options: ['3–5 days', '1 week', '2 weeks', 'Flexible'],
      },
      {
        category: 'content_owner',
        label: 'Copy, images & brand assets owner',
        priority: 2,
        question: 'Will you provide the final text/copy and product photos for the designs?',
        options: ['Yes, all ready', 'Need stock visuals', 'Need copywriting help'],
      },
      {
        category: 'definition_of_done',
        label: 'Approval & handover criteria',
        priority: 2,
        question:
          'How many initial design concepts do you expect before selecting one to finalize?',
        options: ['1 concept', '2 concepts', '3 concepts'],
      },
      {
        category: 'revisions',
        label: 'Included revision rounds',
        priority: 2,
        question: 'How many revision rounds should be included?',
        options: ['1 round', '2 rounds', '3 rounds'],
      },
      {
        category: 'usage_rights',
        label: 'Usage channels & print/digital specs',
        priority: 3,
        question: 'Where will these designs be used (social media, website, print, packaging)?',
        options: ['Social media only', 'Digital + website', 'Print & packaging'],
      },
      {
        category: 'taxes_gst',
        aliases: ['budget'],
        label: 'Budget range & GST/tax applicability',
        priority: 3,
        question: 'Do you need a GST invoice, and what is your budget range?',
        options: ['No GST needed', 'GST invoice required', 'Will confirm budget'],
      },
    ],
    defaultExclusions: [
      'Paid stock photos, fonts, or commercial licenses',
      'Extra revision rounds beyond agreed limit',
      'Printing, packaging, or production costs',
      'GST / applicable taxes',
      'Additional unrequested formats or resizes after final sign-off',
    ],
  },

  content: {
    requiredCategories: [
      {
        category: 'deliverables_formats',
        aliases: ['deliverable', 'pages_screens'],
        label: 'Content count, type & word/length target',
        priority: 1,
        question:
          'How many pieces of content do you need and what length (word count or video duration)?',
        options: ['1 piece', '3–5 pieces', 'Monthly batch', 'Not sure yet'],
      },
      {
        category: 'audience_tone',
        aliases: ['features'],
        label: 'Target audience, language & tone',
        priority: 1,
        question:
          'Who is the target audience, which language (English/Hinglish/Hindi), and what tone should we use?',
        options: ['Professional English', 'Friendly conversational', 'Hinglish'],
      },
      {
        category: 'deadline',
        aliases: ['timeline'],
        label: 'Submission deadline',
        priority: 1,
        question: 'When do you need the first draft and final version delivered?',
        options: ['2–3 days', '1 week', '2 weeks', 'Flexible'],
      },
      {
        category: 'content_owner',
        label: 'Source notes, facts & brand inputs',
        priority: 2,
        question:
          'Will you provide source notes, product specs, or keywords before writing starts?',
        options: ['Yes, brief ready', 'Quick call to share notes', 'Research from scratch'],
      },
      {
        category: 'definition_of_done',
        label: 'Delivery format & sign-off criteria',
        priority: 2,
        question: 'How should the final content be delivered (Google Doc, CMS upload, etc.)?',
        options: ['Google Doc / Word', 'Markdown', 'Upload to CMS'],
      },
      {
        category: 'revisions',
        label: 'Included edit/revision rounds',
        priority: 2,
        question: 'How many rounds of edits are included in this project?',
        options: ['1 edit round', '2 edit rounds', '3 edit rounds'],
      },
      {
        category: 'taxes_gst',
        aliases: ['budget'],
        label: 'Budget range & GST/tax applicability',
        priority: 3,
        question: 'Do you need a GST invoice, and what is your budget range?',
        options: ['No GST needed', 'GST invoice required', 'Will confirm budget'],
      },
    ],
    defaultExclusions: [
      'Paid SEO tools, stock media, or ad spend',
      'Extra revision rounds beyond agreed limit',
      'Publishing, posting, or social media management',
      'GST / applicable taxes',
      'Ongoing updates after final handover',
    ],
  },

  general: {
    requiredCategories: [
      {
        category: 'deliverables_formats',
        aliases: ['deliverable', 'pages_screens'],
        label: 'Exact scope & final deliverables',
        priority: 1,
        question: 'What exact deliverables should be handed over at the end?',
        options: ['Single deliverable', 'Bundle of assets', 'Need help scoping'],
      },
      {
        category: 'deadline',
        aliases: ['timeline'],
        label: 'Target delivery date',
        priority: 1,
        question: 'What is your target deadline for completion?',
        options: ['Within 1 week', '2 weeks', '1 month', 'Flexible'],
      },
      {
        category: 'content_owner',
        label: 'Client inputs & materials owner',
        priority: 1,
        question: 'Which inputs, files, or approvals will you provide to get started?',
        options: ['All inputs ready', 'Will share shortly', 'Need guidance'],
      },
      {
        category: 'definition_of_done',
        label: 'Acceptance & handover criteria',
        priority: 2,
        question: 'How will we know the project is complete and ready to close?',
        options: ['Written sign-off', 'Tested & working', 'Delivered in agreed format'],
      },
      {
        category: 'revisions',
        label: 'Included revision rounds',
        priority: 2,
        question: 'How many revision rounds should be included?',
        options: ['1 round', '2 rounds', '3 rounds'],
      },
      {
        category: 'taxes_gst',
        aliases: ['budget'],
        label: 'Budget range & GST/tax applicability',
        priority: 3,
        question: 'Do you need a GST invoice, and what is your target budget range?',
        options: ['No GST needed', 'GST invoice required', 'Will confirm budget'],
      },
    ],
    defaultExclusions: [
      'Third-party licenses, subscriptions, or paid tools',
      'Extra revision rounds beyond agreed limit',
      'GST / applicable taxes',
      'Out-of-scope additions requested after sign-off',
      'Ongoing maintenance or support after handover',
    ],
  },
};

function matchesRule(category: string, rule: RequiredCategoryRule): boolean {
  const normalized = category.trim().toLowerCase();
  if (normalized === rule.category.toLowerCase()) {
    return true;
  }
  return (rule.aliases ?? []).some((alias) => alias.toLowerCase() === normalized);
}

/**
 * Applies deterministic work-type checklist rules to a `BriefResult`.
 * Adds missing critical categories, deduplicated default exclusions, and
 * corresponding prioritized client questions with tap-to-answer options.
 */
export function applyWorkTypeChecklist(brief: BriefResult): BriefResult {
  const checklist = WORK_TYPE_CHECKLISTS[brief.workType];
  const now = new Date().toISOString();

  const allExistingItems = [...brief.confirmed, ...brief.unclear, ...brief.missing];
  const newMissingItems: BriefItem[] = [...brief.missing];
  const newQuestions: ClientQuestion[] = [...brief.questions];

  const existingQuestionItemIds = new Set(
    newQuestions
      .map((q) => q.relatedItemId)
      .filter((id): id is string => Boolean(id))
  );
  const existingQuestionTexts = new Set(
    newQuestions.map((q) => q.question.trim().toLowerCase())
  );

  let addedMissingIdx = 0;

  for (const rule of checklist.requiredCategories) {
    const alreadyCovered = allExistingItems.some((item) =>
      matchesRule(item.category, rule)
    );

    if (alreadyCovered) {
      continue;
    }

    addedMissingIdx += 1;
    const itemId = `missing-rule-${rule.category}-${addedMissingIdx}`;
    const missingItem: BriefItem = {
      id: itemId,
      category: rule.category,
      label: rule.label,
      status: 'missing',
      note: 'To be confirmed',
      quote: null,
      source: 'checklist_rule',
      updatedAt: now,
    };

    newMissingItems.push(missingItem);

    const normalizedQ = rule.question.trim().toLowerCase();
    if (
      !existingQuestionItemIds.has(itemId) &&
      !existingQuestionTexts.has(normalizedQ)
    ) {
      const question: ClientQuestion = {
        id: `q-rule-${rule.category}-${addedMissingIdx}`,
        priority: rule.priority,
        question: rule.question,
        relatedItemId: itemId,
        options: [...rule.options],
      };
      newQuestions.push(question);
      existingQuestionItemIds.add(itemId);
      existingQuestionTexts.add(normalizedQ);
    }
  }

  // Deduplicate default exclusions cleanly (case-insensitive)
  const existingExclusions: ExclusionItem[] = [...brief.notIncluded];
  const seenExclusionTexts = new Set(
    existingExclusions.map((ex) => ex.text.trim().toLowerCase())
  );

  let addedExclIdx = 0;
  for (const text of checklist.defaultExclusions) {
    const key = text.trim().toLowerCase();
    if (!seenExclusionTexts.has(key)) {
      addedExclIdx += 1;
      existingExclusions.push({
        id: `excl-rule-${brief.workType}-${addedExclIdx}`,
        text,
        includedInDefault: true,
      });
      seenExclusionTexts.add(key);
    }
  }

  return {
    ...brief,
    missing: newMissingItems,
    notIncluded: existingExclusions,
    questions: newQuestions,
  };
}
