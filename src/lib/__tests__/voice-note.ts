import assert from 'node:assert/strict';
import { detectVagueTerms } from '../detectVagueTerms';
import {
  formatPiiCountLabel,
  formatTimestamp,
  maskLiveTranscriptText,
  maskVoiceTranscript,
  matchQuoteToSegment,
  MAX_VOICE_FILE_BYTES,
  validateAudioFile,
  VoiceSegmentSchema,
} from '../voiceNote';

let passed = 0;

function check(name: string, fn: () => void): void {
  try {
    fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

function main(): void {
  check('formatTimestamp formats M:SS and clamps invalid/negative inputs', () => {
    assert.equal(formatTimestamp(0), '0:00');
    assert.equal(formatTimestamp(14), '0:14');
    assert.equal(formatTimestamp(14.9), '0:14');
    assert.equal(formatTimestamp(65), '1:05');
    assert.equal(formatTimestamp(180), '3:00');
    assert.equal(formatTimestamp(-5), '0:00');
    assert.equal(formatTimestamp(Number.NaN), '0:00');
  });

  check('validateAudioFile enforces MIME whitelist, empty file, and 8 MB cap', () => {
    assert.deepEqual(
      validateAudioFile({ type: 'audio/webm;codecs=opus', size: 1024 }),
      { ok: true, mimeType: 'audio/webm' }
    );
    assert.deepEqual(
      validateAudioFile({ type: 'audio/x-m4a', size: 4096 }),
      { ok: true, mimeType: 'audio/x-m4a' }
    );
    assert.deepEqual(
      validateAudioFile({ type: 'audio/ogg; codecs=opus', size: 2048 }),
      { ok: true, mimeType: 'audio/ogg' }
    );
    assert.deepEqual(
      validateAudioFile({ type: 'audio/mpeg', size: MAX_VOICE_FILE_BYTES }),
      { ok: true, mimeType: 'audio/mpeg' }
    );

    const empty = validateAudioFile({ type: 'audio/wav', size: 0 });
    assert.equal(empty.ok, false);
    if (!empty.ok) assert.equal(empty.status, 400);

    const oversized = validateAudioFile({
      type: 'audio/mp4',
      size: MAX_VOICE_FILE_BYTES + 1,
    });
    assert.equal(oversized.ok, false);
    if (!oversized.ok) assert.equal(oversized.status, 413);

    const badMime = validateAudioFile({ type: 'video/mp4', size: 1024 });
    assert.equal(badMime.ok, false);
    if (!badMime.ok) assert.equal(badMime.status, 415);
  });

  check('VoiceSegmentSchema rejects invalid segment ranges', () => {
    assert.ok(
      VoiceSegmentSchema.safeParse({
        id: 'seg-1',
        startSec: 4,
        endSec: 9,
        text: 'Bhai website jaldi chahiye',
      }).success
    );
    assert.equal(
      VoiceSegmentSchema.safeParse({
        id: 'seg-bad',
        startSec: 12,
        endSec: 5,
        text: 'Invalid range',
      }).success,
      false
    );
  });

  check('matchQuoteToSegment matches exact, Hinglish overlap, and rejects non-matches', () => {
    const segments = [
      { id: 'seg-1', startSec: 0, endSec: 6, text: 'Bhai ek simple sa bakery website chahiye.' },
      { id: 'seg-2', startSec: 6, endSec: 14, text: 'Menu aur WhatsApp order button lagana hai.' },
      { id: 'seg-3', startSec: 14, endSec: 21, text: 'Delivery launch date baad mein decide karenge.' },
    ];

    const exact = matchQuoteToSegment('WhatsApp order button lagana hai', segments);
    assert.ok(exact);
    assert.equal(exact.segmentIndex, 1);
    assert.equal(exact.startSec, 6);

    const overlap = matchQuoteToSegment('bakery website simple', segments);
    assert.ok(overlap);
    assert.equal(overlap.segmentIndex, 0);
    assert.equal(overlap.startSec, 0);

    const hinglish = matchQuoteToSegment('launch date baad mein', segments);
    assert.ok(hinglish);
    assert.equal(hinglish.segmentIndex, 2);
    assert.equal(hinglish.startSec, 14);

    const miss = matchQuoteToSegment('International DHL freight integration', segments);
    assert.equal(miss, null);
  });

  check('maskVoiceTranscript masks PII consistently across segments and fullTranscript', () => {
    const rawEmail = 'ramesh@jaipurbakes.in';
    const rawPhone = '+91 98765 43210';
    const rawUpi = 'ramesh@okaxis';

    const masked = maskVoiceTranscript({
      language: 'hinglish',
      segments: [
        { startSec: 0, endSec: 5, text: `Call karo ${rawPhone} bakery site ke liye.` },
        { startSec: 5, endSec: 11, text: `Email ${rawEmail} aur advance UPI ${rawUpi}.` },
      ],
      fullTranscript: `Call karo ${rawPhone} bakery site ke liye. Email ${rawEmail} aur advance UPI ${rawUpi}.`,
    });

    assert.equal(masked.segments.length, 2);
    assert.ok(!masked.segments[0].text.includes(rawPhone));
    assert.ok(masked.segments[0].text.includes('[PHONE_1]'));
    assert.ok(!masked.segments[1].text.includes(rawEmail));
    assert.ok(!masked.segments[1].text.includes(rawUpi));
    assert.ok(masked.segments[1].text.includes('[EMAIL_1]'));
    assert.ok(masked.segments[1].text.includes('[UPI_1]'));
    assert.ok(!masked.fullTranscript.includes(rawPhone));
    assert.ok(!masked.fullTranscript.includes(rawEmail));
    assert.ok(!masked.fullTranscript.includes(rawUpi));
    assert.equal(masked.piiCounts.phones, 1);
    assert.equal(masked.piiCounts.emails, 1);
    assert.equal(masked.piiCounts.upiIds, 1);
  });

  check('detectVagueTerms catches both "baad mein" and "baad me"', () => {
    const m1 = detectVagueTerms('Timeline baad mein batata hoon.');
    assert.ok(m1.some((f) => f.term.toLowerCase() === 'baad mein'));

    const m2 = detectVagueTerms('Budget baad me final karenge.');
    assert.ok(m2.some((f) => f.term.toLowerCase() === 'baad me'));
  });

  check('live call mode masks PII before coach analysis and formats badge + segment timestamps', () => {
    const rawPhone = '+91 98765 11223';
    const rawEmail = 'founder@jaipurbakes.in';
    const liveLines = [
      { id: 'live-1', startSec: 4, endSec: 6, text: `Call me on ${rawPhone} for bakery site.` },
      { id: 'live-2', startSec: 19, endSec: 22, text: `Send quote to ${rawEmail} jaldi.` },
    ];
    assert.equal(formatTimestamp(liveLines[0].startSec), '0:04');
    assert.equal(formatTimestamp(liveLines[1].startSec), '0:19');

    const masked = maskLiveTranscriptText(liveLines.map((l) => l.text).join('\n'));
    assert.ok(!masked.maskedText.includes(rawPhone));
    assert.ok(!masked.maskedText.includes(rawEmail));
    assert.ok(masked.maskedText.includes('[PHONE_1]'));
    assert.ok(masked.maskedText.includes('[EMAIL_1]'));
    assert.equal(masked.piiCounts.phones, 1);
    assert.equal(masked.piiCounts.emails, 1);
    assert.equal(formatPiiCountLabel(masked.piiCounts), '1 phone, 1 email masked');
    assert.equal(
      formatPiiCountLabel({ emails: 0, phones: 0, upiIds: 0 }),
      null
    );
    assert.equal(
      formatPiiCountLabel({ emails: 0, phones: 1, upiIds: 0 }),
      '1 phone masked'
    );
  });

  check('optional speaker field stays backward-compatible and masks PII across speaker-labeled segments', () => {
    const withoutSpeaker = VoiceSegmentSchema.safeParse({
      id: 'seg-legacy',
      startSec: 2,
      endSec: 5,
      text: 'Legacy payload without speaker label',
    });
    assert.ok(withoutSpeaker.success);
    assert.equal(withoutSpeaker.data.speaker, undefined);

    const withSpeaker = VoiceSegmentSchema.safeParse({
      id: 'seg-spk',
      startSec: 5,
      endSec: 11,
      speaker: 'Speaker 1',
      text: 'Can we launch next month?',
    });
    assert.ok(withSpeaker.success);
    assert.equal(withSpeaker.data.speaker, 'Speaker 1');

    const rawPhone = '9876543210';
    const rawEmail = 'client@branddemo.in';
    const masked = maskVoiceTranscript({
      language: 'hinglish',
      segments: [
        { startSec: 0, endSec: 6, speaker: 'Speaker 1', text: `Hi, mera number ${rawPhone} hai.` },
        { startSec: 6, endSec: 12, speaker: 'Speaker 2', text: `Sure, main quote ${rawEmail} pe bhejta hoon.` },
        { startSec: 12, endSec: 16, text: 'No speaker label on this segment.' },
      ],
      fullTranscript: `Hi, mera number ${rawPhone} hai. Sure, main quote ${rawEmail} pe bhejta hoon.`,
    });

    assert.equal(masked.segments[0].speaker, 'Speaker 1');
    assert.equal(masked.segments[1].speaker, 'Speaker 2');
    assert.equal(masked.segments[2].speaker, undefined);
    assert.ok(!masked.segments[0].text.includes(rawPhone));
    assert.ok(!masked.segments[1].text.includes(rawEmail));
    assert.ok(masked.segments[0].text.includes('[PHONE_1]'));
    assert.ok(masked.segments[1].text.includes('[EMAIL_1]'));
    assert.equal(masked.piiCounts.phones, 1);
    assert.equal(masked.piiCounts.emails, 1);
  });

  console.log(`\nALL ${passed} VOICE NOTE CHECKS PASSED!`);
}

main();
