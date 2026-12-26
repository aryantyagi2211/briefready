export type BoundedJsonResult =
  | { ok: true; data: unknown }
  | { ok: false; error: string };

/**
 * Safely reads and parses a JSON request body while rejecting empty,
 * malformed, or oversized payloads with a clean error message (HTTP 400).
 */
export async function readBoundedJson(
  req: Request,
  maxBytes = 256_000
): Promise<BoundedJsonResult> {
  const contentLengthHeader = req.headers.get('content-length');
  if (contentLengthHeader !== null) {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > maxBytes) {
      return {
        ok: false,
        error: 'Request payload is too large. Please shorten your input and try again.',
      };
    }
  }

  let rawText: string;
  try {
    rawText = await req.text();
  } catch {
    return {
      ok: false,
      error: 'Unable to read request body.',
    };
  }

  if (rawText.trim().length === 0) {
    return {
      ok: false,
      error: 'Request body is empty. Please provide valid JSON.',
    };
  }

  if (Buffer.byteLength(rawText, 'utf8') > maxBytes) {
    return {
      ok: false,
      error: 'Request payload is too large. Please shorten your input and try again.',
    };
  }

  try {
    return { ok: true, data: JSON.parse(rawText) as unknown };
  } catch {
    return {
      ok: false,
      error: 'Invalid JSON request body.',
    };
  }
}
