import { GoogleGenAI } from '@google/genai';
import { DEFAULT_GEMINI_MODEL } from '@/lib/llm';
import { checkRateLimitAsync, getClientIp } from '@/lib/rateLimit';
import {
  maskVoiceTranscript,
  TranscribeProposalSchema,
  TranscribeResponseSchema,
  validateAudioFile,
} from '@/lib/voiceNote';

const TRANSCRIBE_TIMEOUT_MS = 30_000;

const TRANSCRIBE_SYSTEM_INSTRUCTION = [
  'You are BriefReady Audio Transcriber for short freelancer client voice notes and call recordings (English, Hindi, or Hinglish).',
  'Rules:',
  '- Transcribe speech verbatim in the original wording and script mix (keep Hinglish words in Latin script like "bhai", "jaldi", "achha", "dekh lenge" — do NOT translate Hinglish into formal English).',
  '- Split the transcript into chronological timestamped segments with accurate `startSec` and `endSec` (numbers in seconds, `endSec >= startSec`).',
  '- When two or more distinct voices speak, include the optional `speaker` field labeled consistently as "Speaker 1", "Speaker 2", etc. Only use "Client" or "Freelancer" if the conversation context makes roles completely unambiguous — never guess.',
  '- Keep phone numbers, email addresses, and UPI IDs verbatim in the segment text so downstream code can mask them safely.',
  '- Choose `language` from: "en", "hi", "hinglish", "mixed".',
  '- Set `fullTranscript` to the combined verbatim transcript.',
  '- Return ONLY valid JSON matching the exact schema.',
].join('\n');

const TRANSCRIBE_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    language: {
      type: 'string',
      enum: ['en', 'hi', 'hinglish', 'mixed'],
    },
    segments: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          startSec: { type: 'number' },
          endSec: { type: 'number' },
          speaker: { type: 'string' },
          text: { type: 'string' },
        },
        required: ['startSec', 'endSec', 'text'],
      },
    },
    fullTranscript: { type: 'string' },
  },
  required: ['language', 'segments', 'fullTranscript'],
};

function sanitizeErrorMessage(raw: string): string {
  return raw
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[0-9A-Za-z._-]+/gi, 'Bearer [REDACTED]')
    .slice(0, 240);
}

function toGeminiAudioMime(mimeType: string): string {
  if (mimeType === 'audio/m4a' || mimeType === 'audio/x-m4a') {
    return 'audio/mp4';
  }
  return mimeType;
}

export async function POST(req: Request): Promise<Response> {
  const rateLimit = await checkRateLimitAsync(getClientIp(req));
  if (!rateLimit.allowed) {
    return Response.json(
      {
        error: 'Rate limit exceeded. Please wait before transcribing another voice note.',
        retryAfterSec: rateLimit.retryAfterSec,
      },
      {
        status: 429,
        headers: { 'Retry-After': String(rateLimit.retryAfterSec) },
      }
    );
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return Response.json(
      { error: 'Expected multipart/form-data with an audio file.' },
      { status: 400 }
    );
  }

  const audioEntry = formData.get('audio');
  if (!(audioEntry instanceof File)) {
    return Response.json(
      { error: 'Missing audio file. Attach a voice note in the "audio" field.' },
      { status: 400 }
    );
  }

  const validation = validateAudioFile(audioEntry);
  if (!validation.ok) {
    return Response.json(
      { error: validation.error },
      { status: validation.status }
    );
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (!geminiKey) {
    return Response.json(
      {
        error:
          'Server is missing GEMINI_API_KEY configuration. Voice transcription is unavailable right now.',
      },
      { status: 503 }
    );
  }

  const geminiModel = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TRANSCRIBE_TIMEOUT_MS);

  try {
    const arrayBuffer = await audioEntry.arrayBuffer();
    const base64Audio = Buffer.from(arrayBuffer).toString('base64');

    const ai = new GoogleGenAI({
      apiKey: geminiKey,
      httpOptions: {
        apiVersion: 'v1beta',
      },
    });

    const response = await ai.models.generateContent({
      model: geminiModel,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: 'Transcribe this short client voice note or call recording verbatim with timestamped segments. Label distinct voices consistently when multiple speakers are present, and preserve Hinglish words exactly as spoken.',
            },
            {
              inlineData: {
                mimeType: toGeminiAudioMime(validation.mimeType),
                data: base64Audio,
              },
            },
          ],
        },
      ],
      config: {
        systemInstruction: TRANSCRIBE_SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
        responseJsonSchema: TRANSCRIBE_JSON_SCHEMA,
        temperature: 0.1,
        abortSignal: controller.signal,
      },
    });

    if (!response.text) {
      return Response.json(
        { error: 'No transcript was returned. Please try a clearer recording.' },
        { status: 502 }
      );
    }

    let parsedJson: unknown;
    try {
      const cleaned = response.text
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, '')
        .trim();
      parsedJson = JSON.parse(cleaned);
    } catch {
      return Response.json(
        { error: 'Transcription returned an unexpected format. Please try again.' },
        { status: 502 }
      );
    }

    const proposal = TranscribeProposalSchema.safeParse(parsedJson);
    if (!proposal.success) {
      return Response.json(
        { error: 'Transcription output did not match the expected segment format.' },
        { status: 502 }
      );
    }

    // Immediately mask PII in every segment and fullTranscript before returning.
    // Raw audio is never stored to Redis or disk.
    const masked = maskVoiceTranscript(proposal.data);

    const payload = TranscribeResponseSchema.parse({
      language: proposal.data.language,
      segments: masked.segments,
      fullTranscript: masked.fullTranscript,
      piiCounts: masked.piiCounts,
      modelUsed: geminiModel,
    });

    return Response.json(payload, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    const errObj =
      typeof err === 'object' && err !== null
        ? (err as { name?: unknown; message?: unknown })
        : null;
    const name = typeof errObj?.name === 'string' ? errObj.name : 'UnknownError';
    const rawMessage =
      typeof errObj?.message === 'string' ? errObj.message : String(err);

    console.error('[BriefReady /api/transcribe]', {
      model: geminiModel,
      name,
      message: sanitizeErrorMessage(rawMessage),
    });

    if (name === 'AbortError') {
      return Response.json(
        { error: 'Transcription timed out after 30s. Try a shorter voice note (under 3 min).' },
        { status: 504 }
      );
    }

    return Response.json(
      { error: 'Could not transcribe this audio file right now. Please try again.' },
      { status: 502 }
    );
  } finally {
    clearTimeout(timer);
  }
}
