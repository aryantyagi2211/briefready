import { z } from 'zod';
import { maskPII } from './maskPII';
import type { PiiCounts } from './schema';

export const MAX_VOICE_FILE_BYTES = 8 * 1024 * 1024; // 8 MB
export const MAX_VOICE_DURATION_SEC = 180; // 3 minutes hint

export const ALLOWED_AUDIO_MIME_TYPES = [
  'audio/webm',
  'audio/mp4',
  'audio/mpeg',
  'audio/ogg',
  'audio/wav',
  'audio/m4a',
  'audio/x-m4a',
] as const;

export type AllowedAudioMimeType = (typeof ALLOWED_AUDIO_MIME_TYPES)[number];

export const VoiceLanguageSchema = z.enum(['en', 'hi', 'hinglish', 'mixed']);
export type VoiceLanguage = z.infer<typeof VoiceLanguageSchema>;

export const VoiceSegmentSchema = z
  .object({
    id: z.string().min(1),
    startSec: z.number().finite().min(0),
    endSec: z.number().finite().min(0),
    speaker: z.string().trim().min(1).max(60).optional(),
    text: z.string().trim().min(1),
  })
  .refine((seg) => seg.endSec >= seg.startSec, {
    message: 'Segment endSec must be greater than or equal to startSec.',
  });
export type VoiceSegment = z.infer<typeof VoiceSegmentSchema>;

export const TranscribeProposalSchema = z.object({
  language: VoiceLanguageSchema,
  segments: z
    .array(
      z.object({
        startSec: z.number().finite().min(0),
        endSec: z.number().finite().min(0),
        speaker: z.string().trim().min(1).max(60).optional(),
        text: z.string().trim().min(1),
      })
    )
    .min(1),
  fullTranscript: z.string().trim().min(1),
});
export type TranscribeProposal = z.infer<typeof TranscribeProposalSchema>;

export const TranscribeResponseSchema = z.object({
  language: VoiceLanguageSchema,
  segments: z.array(VoiceSegmentSchema).min(1),
  fullTranscript: z.string().trim().min(1),
  piiCounts: z.object({
    emails: z.number().int().min(0),
    phones: z.number().int().min(0),
    upiIds: z.number().int().min(0),
  }),
  modelUsed: z.string().min(1),
});
export type TranscribeResponse = z.infer<typeof TranscribeResponseSchema>;

export function normalizeAudioMimeType(rawMime: string): string {
  return rawMime.split(';')[0]?.trim().toLowerCase() ?? '';
}

export type AudioValidationResult =
  | { ok: true; mimeType: AllowedAudioMimeType }
  | { ok: false; status: 400 | 413 | 415; error: string };

/**
 * Validates audio MIME type and 8 MB file size cap for short WhatsApp-style voice notes.
 */
export function validateAudioFile(file: {
  type: string;
  size: number;
}): AudioValidationResult {
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      ok: false,
      status: 400,
      error: 'The uploaded audio file is empty.',
    };
  }

  if (file.size > MAX_VOICE_FILE_BYTES) {
    return {
      ok: false,
      status: 413,
      error: 'Audio file exceeds the 8 MB limit. Please upload a voice note under 3 minutes / 8 MB.',
    };
  }

  const normalizedMime = normalizeAudioMimeType(file.type);
  const allowedSet = new Set<string>(ALLOWED_AUDIO_MIME_TYPES);
  if (!allowedSet.has(normalizedMime)) {
    return {
      ok: false,
      status: 415,
      error:
        'Unsupported audio format. Please use .mp3, .wav, .m4a, .ogg, .webm, or .mp4.',
    };
  }

  return {
    ok: true,
    mimeType: normalizedMime as AllowedAudioMimeType,
  };
}

/**
 * Formats seconds into M:SS (e.g. 14 -> "0:14", 65 -> "1:05").
 */
export function formatTimestamp(sec: number): string {
  const safeSec = Number.isFinite(sec) && sec > 0 ? Math.floor(sec) : 0;
  const minutes = Math.floor(safeSec / 60);
  const seconds = safeSec % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export interface QuoteSegmentMatch {
  startSec: number;
  endSec: number;
  segmentIndex: number;
  segment: VoiceSegment;
}

const MATCH_STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'at',
  'be',
  'by',
  'for',
  'from',
  'ha',
  'hai',
  'hain',
  'in',
  'is',
  'it',
  'ka',
  'ke',
  'ki',
  'ko',
  'me',
  'mein',
  'of',
  'on',
  'or',
  'par',
  'sa',
  'se',
  'the',
  'to',
  'we',
  'with',
  'ya',
]);

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeMeaningful(text: string): string[] {
  const normalized = normalizeText(text);
  if (!normalized) return [];
  const all = normalized.split(' ').filter((tok) => tok.length > 1);
  const meaningful = all.filter((tok) => !MATCH_STOP_WORDS.has(tok));
  return meaningful.length > 0 ? meaningful : all;
}

/**
 * Maps a verified brief quote back to the best-matching timestamped audio segment.
 * Prefers exact normalized substring matches, falling back to meaningful token overlap.
 */
export function matchQuoteToSegment(
  quote: string,
  segments: readonly VoiceSegment[]
): QuoteSegmentMatch | null {
  const normalizedQuote = normalizeText(quote);
  if (!normalizedQuote || segments.length === 0) {
    return null;
  }

  // Pass 1: exact normalized substring match (quote inside segment or vice versa)
  let bestSubstring: { index: number; score: number } | null = null;
  for (let i = 0; i < segments.length; i += 1) {
    const segNorm = normalizeText(segments[i].text);
    if (!segNorm) continue;

    if (segNorm.includes(normalizedQuote)) {
      const score = normalizedQuote.length / Math.max(segNorm.length, 1);
      if (!bestSubstring || score > bestSubstring.score) {
        bestSubstring = { index: i, score };
      }
    } else if (segNorm.length >= 6 && normalizedQuote.includes(segNorm)) {
      const score = (segNorm.length / Math.max(normalizedQuote.length, 1)) * 0.9;
      if (!bestSubstring || score > bestSubstring.score) {
        bestSubstring = { index: i, score };
      }
    }
  }

  if (bestSubstring) {
    const segment = segments[bestSubstring.index];
    return {
      startSec: segment.startSec,
      endSec: segment.endSec,
      segmentIndex: bestSubstring.index,
      segment,
    };
  }

  // Pass 2: meaningful token overlap (handles minor punctuation / Hinglish spelling variance)
  const quoteTokens = tokenizeMeaningful(quote);
  if (quoteTokens.length === 0) {
    return null;
  }
  const quoteTokenSet = new Set(quoteTokens);
  const minOverlap = quoteTokenSet.size === 1 ? 1 : 2;

  let bestOverlap: { index: number; overlap: number; ratio: number } | null = null;
  for (let i = 0; i < segments.length; i += 1) {
    const segTokenSet = new Set(tokenizeMeaningful(segments[i].text));
    let overlap = 0;
    for (const token of quoteTokenSet) {
      if (segTokenSet.has(token)) {
        overlap += 1;
      }
    }
    if (overlap < minOverlap) continue;
    const ratio = overlap / quoteTokenSet.size;
    if (ratio < 0.45) continue;

    if (
      !bestOverlap ||
      overlap > bestOverlap.overlap ||
      (overlap === bestOverlap.overlap && ratio > bestOverlap.ratio)
    ) {
      bestOverlap = { index: i, overlap, ratio };
    }
  }

  if (!bestOverlap) {
    return null;
  }

  const segment = segments[bestOverlap.index];
  return {
    startSec: segment.startSec,
    endSec: segment.endSec,
    segmentIndex: bestOverlap.index,
    segment,
  };
}

export function countPiiTokens(tokenMap: Record<string, string>): PiiCounts {
  const piiCounts: PiiCounts = {
    emails: 0,
    phones: 0,
    upiIds: 0,
  };
  for (const token of Object.keys(tokenMap)) {
    if (token.startsWith('[EMAIL_')) piiCounts.emails += 1;
    else if (token.startsWith('[PHONE_')) piiCounts.phones += 1;
    else if (token.startsWith('[UPI_')) piiCounts.upiIds += 1;
  }
  return piiCounts;
}

/**
 * Formats detected PII counts into a compact human-readable badge
 * (e.g. "1 phone masked", "1 phone, 1 email masked"). Returns null if zero.
 */
export function formatPiiCountLabel(counts: PiiCounts): string | null {
  const parts: string[] = [];
  if (counts.phones > 0) {
    parts.push(`${counts.phones} phone${counts.phones === 1 ? '' : 's'}`);
  }
  if (counts.emails > 0) {
    parts.push(`${counts.emails} email${counts.emails === 1 ? '' : 's'}`);
  }
  if (counts.upiIds > 0) {
    parts.push(`${counts.upiIds} UPI ID${counts.upiIds === 1 ? '' : 's'}`);
  }
  if (parts.length === 0) return null;
  return `${parts.join(', ')} masked`;
}

/**
 * Masks PII inside a live call transcript before previewing or sending
 * to the Live "Ask Next" coach (/api/analyze).
 */
export function maskLiveTranscriptText(rawText: string): {
  maskedText: string;
  piiCounts: PiiCounts;
} {
  const { maskedText, tokenMap } = maskPII(rawText);
  return {
    maskedText,
    piiCounts: countPiiTokens(tokenMap),
  };
}

/**
 * Masks PII across all transcript segments and the joined full transcript
 * using a single shared token pass so placeholders stay consistent.
 */
export function maskVoiceTranscript(raw: TranscribeProposal): {
  segments: VoiceSegment[];
  fullTranscript: string;
  piiCounts: PiiCounts;
} {
  const joined = raw.segments.map((seg) => seg.text.trim()).join('\n');
  const { maskedText: maskedJoined, tokenMap } = maskPII(joined);
  const maskedLines = maskedJoined.split('\n');
  const piiCounts = countPiiTokens(tokenMap);

  const segments: VoiceSegment[] = raw.segments.map((seg, idx) => {
    const safeStart = Math.max(0, seg.startSec);
    const safeEnd = Math.max(safeStart, seg.endSec);
    const cleanSpeaker = seg.speaker?.trim();
    return VoiceSegmentSchema.parse({
      id: `seg-${idx + 1}`,
      startSec: safeStart,
      endSec: safeEnd,
      ...(cleanSpeaker ? { speaker: maskPII(cleanSpeaker).maskedText } : {}),
      text: (maskedLines[idx] ?? maskPII(seg.text).maskedText).trim(),
    });
  });

  const fullTranscript = segments.map((s) => s.text).join(' ').trim();

  return {
    segments,
    fullTranscript,
    piiCounts,
  };
}
