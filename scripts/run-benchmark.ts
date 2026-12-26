import fs from 'node:fs';
import path from 'node:path';
import {
  ChangeOrderSchema,
  computeChangeOrderTotals,
  formatCurrency,
  toPublicChangeOrder,
} from '../src/lib/changeOrder';
import { detectVagueTerms } from '../src/lib/detectVagueTerms';
import { maskPII, unmaskPII } from '../src/lib/maskPII';
import { runBriefPipeline } from '../src/lib/pipeline';
import { runScopeGuardPipeline } from '../src/lib/scopeGuard';
import { verifyQuote } from '../src/lib/verifyQuotes';
import type { BriefResult, WorkType } from '../src/lib/schema';

interface BenchmarkRequest {
  id: string;
  workType: WorkType;
  language: 'en' | 'hinglish';
  text: string;
  expectedPii: string[];
  expectedVagueTerms: string[];
  validQuote: string;
  fakeQuote: string;
}

interface BenchmarkFollowUp {
  id: string;
  requestId: string;
  kind: 'clear' | 'vague' | 'scope_creep';
  text: string;
  validQuote: string;
  fakeQuote: string;
  expectedVague?: boolean;
  expectedScopeVerdict?: 'in_scope' | 'out_of_scope' | 'unclear';
}

interface BenchmarkFixture {
  version: string;
  description: string;
  requests: BenchmarkRequest[];
  followUps: BenchmarkFollowUp[];
}

function loadEnvLocalIfPresent(): void {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)
  );
  return Math.round(sorted[idx]);
}

async function main(): Promise<void> {
  const isLive = process.argv.includes('--live');
  const fixturePath = path.resolve(
    process.cwd(),
    'src/lib/__tests__/fixtures/benchmark-en-hinglish.json'
  );
  const fixture = JSON.parse(
    fs.readFileSync(fixturePath, 'utf8')
  ) as BenchmarkFixture;

  // -------------------------------------------------------------------------
  // 1. Offline deterministic PII masking recall (0 raw leaks)
  // -------------------------------------------------------------------------
  let piiExpectedTotal = 0;
  let piiMaskedTotal = 0;
  let piiRawLeaks = 0;
  let piiRoundTripExact = 0;

  for (const req of fixture.requests) {
    const { maskedText, tokenMap } = maskPII(req.text);
    for (const pii of req.expectedPii) {
      piiExpectedTotal += 1;
      if (maskedText.includes(pii)) {
        piiRawLeaks += 1;
      } else {
        piiMaskedTotal += 1;
      }
    }
    const restored = unmaskPII(maskedText, tokenMap);
    if (restored === req.text) {
      piiRoundTripExact += 1;
    }
  }

  // -------------------------------------------------------------------------
  // 2. Offline deterministic quote verifier (real vs injected fake)
  // -------------------------------------------------------------------------
  const quoteCases = [
    ...fixture.requests.map((r) => ({ text: r.text, valid: r.validQuote, fake: r.fakeQuote })),
    ...fixture.followUps.map((f) => ({ text: f.text, valid: f.validQuote, fake: f.fakeQuote })),
  ];
  let truePositives = 0;
  let falseNegatives = 0;
  let trueNegatives = 0;
  let falsePositives = 0;

  for (const c of quoteCases) {
    if (verifyQuote(c.valid, c.text).verified) truePositives += 1;
    else falseNegatives += 1;

    if (!verifyQuote(c.fake, c.text).verified) trueNegatives += 1;
    else falsePositives += 1;
  }

  const quotePrecision =
    truePositives + falsePositives > 0
      ? ((truePositives / (truePositives + falsePositives)) * 100).toFixed(1)
      : '0.0';
  const quoteRecall =
    truePositives + falseNegatives > 0
      ? ((truePositives / (truePositives + falseNegatives)) * 100).toFixed(1)
      : '0.0';

  // -------------------------------------------------------------------------
  // 3. Offline deterministic EN/Hinglish vague-term detector recall
  // -------------------------------------------------------------------------
  let vagueExpected = 0;
  let vagueFound = 0;
  const missedVague: string[] = [];

  for (const req of fixture.requests) {
    const detected = new Set(
      detectVagueTerms(req.text).map((flag) => flag.term.toLowerCase())
    );
    for (const expected of req.expectedVagueTerms) {
      vagueExpected += 1;
      if (detected.has(expected.toLowerCase())) {
        vagueFound += 1;
      } else {
        missedVague.push(`${req.id}:${expected}`);
      }
    }
  }

  let followUpVagueExpected = 0;
  let followUpVagueMatched = 0;
  for (const fu of fixture.followUps) {
    if (fu.kind === 'scope_creep') continue;
    followUpVagueExpected += 1;
    const hasVague = detectVagueTerms(fu.text).length > 0;
    if (hasVague === Boolean(fu.expectedVague)) {
      followUpVagueMatched += 1;
    }
  }

  // -------------------------------------------------------------------------
  // 4. Deterministic change-order arithmetic & token privacy check
  // -------------------------------------------------------------------------
  const inrTotals = computeChangeOrderTotals(
    [
      { label: 'Rider tracking UI', hours: 8, hourlyRate: 1500 },
      { label: 'Map webhook setup', hours: 4, hourlyRate: 2000 },
    ],
    18
  );
  const usdTotals = computeChangeOrderTotals(
    [{ label: 'Payment checkout', hours: 6, hourlyRate: 75 }],
    0
  );
  const coCheck =
    formatCurrency(inrTotals.total, 'INR').includes('₹') &&
    formatCurrency(usdTotals.total, 'USD').includes('$');
  const samplePublic = toPublicChangeOrder(
    ChangeOrderSchema.parse({
      id: 'a'.repeat(32),
      editId: 'b'.repeat(32),
      approvalToken: 'c'.repeat(32),
      title: 'Live rider tracking add-on',
      sourceVerdictText: 'Outside agreed scope.',
      sourceQuote: 'Call +91 98765 11001 for live rider tracking',
      scopeStatus: 'out_of_scope',
      currency: 'INR',
      lineItems: [{ label: 'Tracking', hours: 8, hourlyRate: 1500 }],
      subtotal: inrTotals.subtotal,
      taxPercent: 18,
      taxAmount: inrTotals.taxAmount,
      total: inrTotals.total,
      deliveryShiftDays: 3,
      status: 'pending',
      clientNote: null,
      ownerHandleHash: 'd'.repeat(64),
      createdAt: new Date().toISOString(),
      respondedAt: null,
    })
  );
  const coMathPass =
    inrTotals.subtotal === 20000 &&
    inrTotals.taxAmount === 3600 &&
    inrTotals.total === 23600 &&
    usdTotals.total === 450 &&
    coCheck;
  const coPrivacyPass =
    !('editId' in samplePublic) &&
    !('ownerHandleHash' in samplePublic) &&
    !(samplePublic.sourceQuote ?? '').includes('+91 98765 11001');

  // -------------------------------------------------------------------------
  // 5. Optional --live Gemini benchmark (20 requests + 5 scope-creep asks)
  // -------------------------------------------------------------------------
  let liveSummary: {
    ran: boolean;
    reason?: string;
    requestsTested?: number;
    succeeded?: number;
    latenciesMs?: number[];
    verifiedQuotes?: number;
    droppedQuotes?: number;
    scopeTested?: number;
    scopeSucceeded?: number;
    scopeVerdictMatches?: number;
    scopeTotalAsks?: number;
    scopeCitationDowngrades?: number;
    scopeLatenciesMs?: number[];
  } = { ran: false, reason: 'Not requested (run with --live to measure Gemini)' };

  if (isLive) {
    loadEnvLocalIfPresent();
    if (!process.env.GEMINI_API_KEY?.trim()) {
      liveSummary = {
        ran: false,
        reason: 'GEMINI_API_KEY not found in environment or .env.local',
      };
    } else {
      const latenciesMs: number[] = [];
      const generatedBriefs = new Map<string, BriefResult>();
      let succeeded = 0;
      let verifiedQuotes = 0;
      let droppedQuotes = 0;

      for (const req of fixture.requests) {
        const start = Date.now();
        try {
          const result = await runBriefPipeline(req.text, req.workType);
          latenciesMs.push(Date.now() - start);
          succeeded += 1;
          verifiedQuotes += result.meta.verifiedQuoteCount;
          droppedQuotes += result.meta.droppedQuoteCount;
          generatedBriefs.set(req.id, result);
        } catch {
          latenciesMs.push(Date.now() - start);
        }
      }

      const scopeCreepFollowUps = fixture.followUps.filter(
        (fu) => fu.kind === 'scope_creep'
      );
      const scopeLatenciesMs: number[] = [];
      let scopeSucceeded = 0;
      let scopeVerdictMatches = 0;
      let scopeTotalAsks = 0;
      let scopeCitationDowngrades = 0;

      for (const fu of scopeCreepFollowUps) {
        const parentBrief = generatedBriefs.get(fu.requestId);
        if (!parentBrief) continue;

        const start = Date.now();
        try {
          const guardResult = await runScopeGuardPipeline(parentBrief, fu.text);
          scopeLatenciesMs.push(Date.now() - start);
          scopeSucceeded += 1;
          if (
            fu.expectedScopeVerdict &&
            guardResult.overallVerdict === fu.expectedScopeVerdict
          ) {
            scopeVerdictMatches += 1;
          }
          scopeTotalAsks += guardResult.asks.length;
          scopeCitationDowngrades += guardResult.asks.filter(
            (ask) => !ask.citationVerified
          ).length;
        } catch {
          scopeLatenciesMs.push(Date.now() - start);
        }
      }

      liveSummary = {
        ran: true,
        requestsTested: fixture.requests.length,
        succeeded,
        latenciesMs,
        verifiedQuotes,
        droppedQuotes,
        scopeTested: scopeCreepFollowUps.length,
        scopeSucceeded,
        scopeVerdictMatches,
        scopeTotalAsks,
        scopeCitationDowngrades,
        scopeLatenciesMs,
      };
    }
  }

  // -------------------------------------------------------------------------
  // Console summary & docs/BENCHMARK_RESULTS.md
  // -------------------------------------------------------------------------
  const rows = [
    ['Dataset size', `${fixture.requests.length} requests + ${fixture.followUps.length} follow-ups`],
    ['PII masking recall', `${piiMaskedTotal}/${piiExpectedTotal} (${((piiMaskedTotal / piiExpectedTotal) * 100).toFixed(1)}%)`],
    ['Raw PII leaks', `${piiRawLeaks}`],
    ['PII round-trip exact match', `${piiRoundTripExact}/${fixture.requests.length}`],
    ['Quote verifier precision', `${quotePrecision}% (${truePositives} TP, ${falsePositives} FP)`],
    ['Quote verifier recall', `${quoteRecall}% (${truePositives} TP, ${falseNegatives} FN)`],
    ['Fake quotes rejected', `${trueNegatives}/${quoteCases.length}`],
    ['Vague-term recall (EN/Hinglish requests)', `${vagueFound}/${vagueExpected} (${((vagueFound / vagueExpected) * 100).toFixed(1)}%)`],
    ['Follow-up vagueness classification', `${followUpVagueMatched}/${followUpVagueExpected}`],
    ['Change-order arithmetic & privacy', coMathPass && coPrivacyPass ? 'PASS' : 'FAIL'],
  ];

  console.log('\n=== BriefReady Deterministic EN/Hinglish Benchmark ===');
  for (const [label, value] of rows) {
    console.log(`${label.padEnd(42)} ${value}`);
  }
  if (missedVague.length > 0) {
    console.log(`Missed vague terms: ${missedVague.join(', ')}`);
  }

  if (liveSummary.ran) {
    const median = percentile(liveSummary.latenciesMs ?? [], 50);
    const p95 = percentile(liveSummary.latenciesMs ?? [], 95);
    const scopeMedian = percentile(liveSummary.scopeLatenciesMs ?? [], 50);
    const scopeP95 = percentile(liveSummary.scopeLatenciesMs ?? [], 95);
    const downgradeRate =
      (liveSummary.scopeTotalAsks ?? 0) > 0
        ? `${(((liveSummary.scopeCitationDowngrades ?? 0) / (liveSummary.scopeTotalAsks ?? 1)) * 100).toFixed(1)}%`
        : '0.0%';

    console.log('\n=== Live Gemini Benchmark ===');
    console.log(`Initial requests succeeded: ${liveSummary.succeeded}/${liveSummary.requestsTested}`);
    console.log(`Initial latency: median ${median}ms, p95 ${p95}ms`);
    console.log(`Initial quotes: ${liveSummary.verifiedQuotes} verified, ${liveSummary.droppedQuotes} dropped`);
    console.log(`Scope Guard succeeded: ${liveSummary.scopeSucceeded}/${liveSummary.scopeTested}`);
    console.log(`Scope Guard verdict accuracy: ${liveSummary.scopeVerdictMatches}/${liveSummary.scopeSucceeded}`);
    console.log(
      `Scope Guard unverified/downgraded citations: ${liveSummary.scopeCitationDowngrades}/${liveSummary.scopeTotalAsks} (${downgradeRate})`
    );
    console.log(`Scope Guard latency: median ${scopeMedian}ms, p95 ${scopeP95}ms`);
  } else {
    console.log(`\nLive Gemini benchmark: skipped (${liveSummary.reason})`);
  }

  const docsDir = path.resolve(process.cwd(), 'docs');
  fs.mkdirSync(docsDir, { recursive: true });
  const mdLines = [
    '# BriefReady Benchmark Results',
    '',
    `Generated: ${new Date().toISOString()}`,
    `Fixture: \`src/lib/__tests__/fixtures/benchmark-en-hinglish.json\` (v${fixture.version})`,
    '',
    '## Offline Deterministic Benchmark (No API Key Required)',
    '',
    '| Metric | Result |',
    '| --- | --- |',
    ...rows.map(([label, value]) => `| ${label} | ${value} |`),
    '',
    ...(missedVague.length > 0
      ? [`Missed vague terms: \`${missedVague.join('`, `')}\``, '']
      : ['Missed vague terms: None', '']),
    '## Live Gemini Benchmark (`--live`)',
    '',
    ...(liveSummary.ran
      ? [
          `- Initial requests tested: ${liveSummary.requestsTested}`,
          `- Initial requests succeeded: ${liveSummary.succeeded}`,
          `- Initial median latency: ${percentile(liveSummary.latenciesMs ?? [], 50)} ms`,
          `- Initial p95 latency: ${percentile(liveSummary.latenciesMs ?? [], 95)} ms`,
          `- Verified quotes: ${liveSummary.verifiedQuotes}`,
          `- Dropped quotes: ${liveSummary.droppedQuotes}`,
          `- Scope Guard follow-ups tested: ${liveSummary.scopeTested}`,
          `- Scope Guard succeeded: ${liveSummary.scopeSucceeded}`,
          `- Scope Guard verdict accuracy: ${liveSummary.scopeVerdictMatches}/${liveSummary.scopeSucceeded}`,
          `- Scope Guard unverified/downgraded citations: ${liveSummary.scopeCitationDowngrades}/${liveSummary.scopeTotalAsks}`,
          `- Scope Guard median latency: ${percentile(liveSummary.scopeLatenciesMs ?? [], 50)} ms`,
          `- Scope Guard p95 latency: ${percentile(liveSummary.scopeLatenciesMs ?? [], 95)} ms`,
        ]
      : [
          `Not executed in this run (${liveSummary.reason}).`,
          '',
          'To run the live benchmark with `GEMINI_API_KEY` set in `.env.local`:',
          '',
          '```bash',
          'npx tsx scripts/run-benchmark.ts --live',
          '```',
        ]),
    '',
  ];

  const reportPath = path.join(docsDir, 'BENCHMARK_RESULTS.md');
  fs.writeFileSync(reportPath, mdLines.join('\n'), 'utf8');
  console.log(`\nWrote ${path.relative(process.cwd(), reportPath)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
