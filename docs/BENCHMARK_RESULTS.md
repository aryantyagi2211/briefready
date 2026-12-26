# BriefReady Benchmark Results

Generated: 2026-12-26T18:57:26.889Z
Fixture: `src/lib/__tests__/fixtures/benchmark-en-hinglish.json` (v1.0.0)

## Offline Deterministic Benchmark (No API Key Required)

| Metric | Result |
| --- | --- |
| Dataset size | 20 requests + 20 follow-ups |
| PII masking recall | 27/27 (100.0%) |
| Raw PII leaks | 0 |
| PII round-trip exact match | 20/20 |
| Quote verifier precision | 100.0% (40 TP, 0 FP) |
| Quote verifier recall | 100.0% (40 TP, 0 FN) |
| Fake quotes rejected | 40/40 |
| Vague-term recall (EN/Hinglish requests) | 42/42 (100.0%) |
| Follow-up vagueness classification | 15/15 |
| Change-order arithmetic & privacy | PASS |

Missed vague terms: None

## Live Gemini Benchmark (`--live`)

Not executed in this run (Not requested (run with --live to measure Gemini)).

To run the live benchmark with `GEMINI_API_KEY` set in `.env.local`:

```bash
npx tsx scripts/run-benchmark.ts --live
```
