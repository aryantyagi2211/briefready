import Link from 'next/link';
import type { Metadata } from 'next';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowLeftRight,
  CheckCircle2,
  ChevronDown,
  Download,
  FileCheck2,
  FolderArchive,
  FolderOpen,
  Lock,
  MessageSquareText,
  Pin,
  Puzzle,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  ToggleRight,
} from 'lucide-react';

export const metadata: Metadata = {
  title: 'Chrome Extension Guide — BriefReady',
  description:
    'Install and use the BriefReady Chrome Side-Panel Extension in 30 seconds on WhatsApp Web, Gmail, and LinkedIn.',
};

const INSTALL_STEPS = [
  {
    step: '1',
    title: 'Download the .zip',
    detail: 'Grab briefready-extension.zip using the button above.',
    icon: Download,
    accent: 'border-t-4 border-t-[#2463eb] bg-[#eff6ff]/70',
    iconBg: 'bg-[#2463eb] text-white',
  },
  {
    step: '2',
    title: 'Extract the folder',
    detail: 'Right-click the downloaded file and unzip it somewhere permanent.',
    icon: FolderArchive,
    accent: 'border-t-4 border-t-amber-500 bg-[#fef3c7]/60',
    iconBg: 'bg-amber-500 text-[#1a120b]',
  },
  {
    step: '3',
    title: 'Turn on Developer mode',
    detail: 'Open chrome://extensions in Chrome and toggle Developer mode on (top right).',
    icon: ToggleRight,
    accent: 'border-t-4 border-t-emerald-500 bg-[#dcfce7]/60',
    iconBg: 'bg-emerald-600 text-white',
  },
  {
    step: '4',
    title: 'Load unpacked',
    detail: 'Click Load unpacked and pick the extracted extension folder.',
    icon: FolderOpen,
    accent: 'border-t-4 border-t-rose-400 bg-[#ffe4e6]/55',
    iconBg: 'bg-rose-500 text-white',
  },
];

const PIN_STEPS = [
  {
    number: '1',
    label: 'Click the puzzle icon in Chrome’s top-right toolbar.',
  },
  {
    number: '2',
    label: 'Pin BriefReady so it stays one click away.',
  },
  {
    number: '3',
    label: 'Open WhatsApp Web, Gmail, or LinkedIn.',
  },
  {
    number: '4',
    label: 'Click the BriefReady icon to open the side panel beside your chat.',
  },
];

const TROUBLESHOOTING = [
  {
    question: 'Seeing an “unsupported tab” or “unable to read this tab” message?',
    answer:
      'Click the × button on the banner to dismiss it, then switch to an active WhatsApp Web, Gmail, or LinkedIn tab (or tap Edit / Paste inside the Chat tab to paste text manually).',
    pill: 'Dismiss with ×',
    pillClass: 'bg-[#ffe4e6] text-[#881337] border-[#fda4af]',
  },
  {
    question: 'Header pill shows “Not synced”?',
    answer:
      'Sign in once on usebriefready.vercel.app in the same browser, then tap the top-right Sync icon in the side panel and click Sync Now. Your active website session is picked up automatically.',
    pill: 'Auto-syncs on login',
    pillClass: 'bg-[#fef3c7] text-[#78350f] border-[#fcd34d]',
  },
  {
    question: 'Client and You messages look swapped?',
    answer:
      'Open the Chat tab preview header and tap the Swap Client/You button once. Roles flip immediately for both Analyze Chat and Co-Pilot.',
    pill: 'Swap Client/You',
    pillClass: 'bg-[#dcfce7] text-[#166534] border-[#86efac]',
  },
];

export default function ExtensionGuidePage() {
  return (
    <div
      className="flex min-h-screen flex-col overflow-x-clip text-[#2b2620]"
      style={{
        backgroundColor: '#f7f1e3',
        backgroundImage:
          'radial-gradient(rgba(43, 38, 32, 0.045) 1px, transparent 0), radial-gradient(rgba(140, 110, 70, 0.03) 1px, transparent 0)',
        backgroundSize: '20px 20px, 14px 14px',
        backgroundPosition: '0 0, 8px 10px',
      }}
    >
      {/* Clean Page Header (does not modify main navbar) */}
      <header className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <Link
          href="/guide"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-md border-[1.5px] border-[#2b2620] bg-[#fbf8f1] px-3.5 py-2 text-xs font-semibold text-[#2b2620] shadow-[2px_2px_0_rgba(31,28,24,0.08)] transition hover:bg-[#f3ece0]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Website Guide
        </Link>

        <a
          href="/briefready-extension.zip"
          download
          className="inline-flex min-h-10 items-center gap-1.5 rounded-md border-[1.5px] border-[#2b2620] bg-[#2463eb] px-4 py-2 text-xs font-semibold text-white shadow-[2px_3px_0_rgba(31,28,24,0.14)] transition hover:bg-[#1d4ed8]"
        >
          <Download className="h-3.5 w-3.5" />
          Download Extension (.zip)
        </a>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 pb-12 pt-1 sm:px-6">
        {/* Hero */}
        <section className="relative rounded-xl border-[1.5px] border-[#2b2620] bg-[#fbf8f1] p-5 shadow-[3px_4px_0_rgba(31,28,24,0.08)] sm:p-8">
          <span
            aria-hidden="true"
            className="paper-tape absolute -top-2 left-1/2 z-10 h-4 w-24 -translate-x-1/2 -rotate-1"
          />
          <div className="mx-auto max-w-2xl space-y-3 text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#bfdbfe] bg-[#eff6ff] px-3 py-1 text-xs font-semibold text-[#2463eb]">
              <Puzzle className="h-3.5 w-3.5" />
              Chrome Side-Panel Extension
            </span>
            <h1 className="font-[family-name:var(--font-display)] text-4xl leading-tight text-[#1e1914] sm:text-5xl">
              BriefReady Inside Your Chat Tab
            </h1>
            <p className="text-sm leading-relaxed text-[#574e42] sm:text-base">
              Turn live WhatsApp Web, Gmail, and LinkedIn conversations into quote-verified briefs, scope checks, and polite draft replies — without leaving the chat.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              <a
                href="/briefready-extension.zip"
                download
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border-[1.5px] border-[#2b2620] bg-[#2463eb] px-5 py-2.5 text-sm font-semibold text-white shadow-[2px_3px_0_rgba(31,28,24,0.14)] transition hover:bg-[#1d4ed8]"
              >
                <Download className="h-4 w-4" />
                Download Extension (.zip)
              </a>
              <a
                href="#screens"
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border-[1.5px] border-[#2b2620] bg-white px-4 py-2.5 text-xs font-semibold text-[#2b2620] shadow-[1px_2px_0_rgba(31,28,24,0.08)] transition hover:bg-[#f3ece0]"
              >
                See All 5 Screens
              </a>
            </div>
          </div>
        </section>

        {/* 1. Install in 30 Seconds */}
        <section className="relative rounded-xl border-[1.5px] border-[#2b2620] bg-[#fbf8f1] p-5 shadow-[2px_3px_0_rgba(31,28,24,0.08)] sm:p-6">
          <span
            aria-hidden="true"
            className="paper-tape absolute -top-2 left-8 z-10 h-4 w-20 -rotate-2"
          />
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-[family-name:var(--font-display)] text-2xl text-[#1e1914] sm:text-3xl">
              1. Install in 30 Seconds
            </h2>
            <span className="rounded-full border border-[#bfdbfe] bg-[#eff6ff] px-2.5 py-0.5 text-xs font-semibold text-[#2463eb]">
              4 quick steps
            </span>
          </div>

          <div className="grid grid-cols-1 items-stretch gap-2 lg:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr]">
            {INSTALL_STEPS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <div key={item.step} className="contents">
                  <div
                    className={`flex flex-col rounded-lg border border-[#d6cbb8] p-4 ${item.accent}`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full shadow-xs ${item.iconBg}`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="text-xs font-bold uppercase tracking-wide text-[#574e42]">
                        Step {item.step}
                      </span>
                    </div>
                    <p className="mt-2.5 text-sm font-bold text-[#1e1914]">
                      {item.title}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#574e42]">
                      {item.detail}
                    </p>
                  </div>
                  {idx < INSTALL_STEPS.length - 1 && (
                    <div
                      aria-hidden="true"
                      className="flex items-center justify-center text-[#8c7f6a]"
                    >
                      <ArrowRight className="hidden h-4 w-4 lg:block" />
                      <ArrowDown className="h-4 w-4 lg:hidden" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* 2. Pin & Open */}
        <section className="relative rounded-xl border-[1.5px] border-[#2b2620] bg-[#fbf8f1] p-5 shadow-[2px_3px_0_rgba(31,28,24,0.08)] sm:p-6">
          <span
            aria-hidden="true"
            className="paper-tape absolute -top-2 right-8 z-10 h-4 w-20 rotate-1"
          />
          <div className="mb-4 flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#fef3c7] text-[#78350f] ring-1 ring-[#fcd34d]">
              <Pin className="h-4 w-4" />
            </span>
            <h2 className="font-[family-name:var(--font-display)] text-2xl text-[#1e1914] sm:text-3xl">
              2. Pin &amp; Open Beside Any Chat
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {PIN_STEPS.map((s) => (
              <div
                key={s.number}
                className="flex items-start gap-2.5 rounded-lg border border-[#d6cbb8] bg-white p-3.5"
              >
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#2463eb] text-xs font-bold text-white">
                  {s.number}
                </span>
                <p className="text-xs leading-relaxed text-[#2b2620]">
                  {s.label}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[#574e42]">
            <span className="font-semibold text-[#2b2620]">Works with:</span>
            <span className="rounded-full border border-emerald-300 bg-[#dcfce7] px-2.5 py-0.5 font-semibold text-[#166534]">
              WhatsApp Web
            </span>
            <span className="rounded-full border border-emerald-300 bg-[#dcfce7] px-2.5 py-0.5 font-semibold text-[#166534]">
              Gmail
            </span>
            <span className="rounded-full border border-emerald-300 bg-[#dcfce7] px-2.5 py-0.5 font-semibold text-[#166534]">
              LinkedIn
            </span>
          </div>
        </section>

        {/* 3. All 5 Screens at a Glance */}
        <section id="screens" className="scroll-mt-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-[family-name:var(--font-display)] text-2xl text-[#1e1914] sm:text-3xl">
              3. All 5 Screens at a Glance
            </h2>
            <span className="rounded-full border border-[#d6cbb8] bg-[#f3ece0] px-2.5 py-0.5 text-xs font-semibold text-[#574e42]">
              Designed for narrow side panels
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Screen 1: Chat */}
            <article className="relative flex flex-col gap-3 rounded-xl border-[1.5px] border-[#2b2620] bg-[#fbf8f1] p-5 shadow-[2px_3px_0_rgba(31,28,24,0.08)]">
              <span
                aria-hidden="true"
                className="paper-tape absolute -top-2 left-6 h-3.5 w-16 -rotate-2"
              />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#eff6ff] text-[#2463eb]">
                    <MessageSquareText className="h-4 w-4" />
                  </span>
                  <h3 className="text-base font-bold text-[#1e1914]">Chat</h3>
                </div>
                <span className="rounded-full border border-emerald-300 bg-[#dcfce7] px-2 py-0.5 text-[11px] font-semibold text-[#166534]">
                  Tab 1
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[#574e42]">
                Opt-in thread reader with saved chat switcher chips, vague-word highlights, and extra-ask alerts.
              </p>
              <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                <span className="rounded-full border border-[#bfdbfe] bg-[#eff6ff] px-2.5 py-0.5 text-[#2463eb]">
                  Read Active Tab
                </span>
                <span className="rounded-full border border-[#fcd34d] bg-[#fef3c7] px-2.5 py-0.5 text-[#78350f]">
                  Live Watch
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#d6cbb8] bg-white px-2.5 py-0.5 text-[#2b2620]">
                  <ArrowLeftRight className="h-3 w-3" />
                  Swap Client/You
                </span>
              </div>
            </article>

            {/* Screen 2: Report */}
            <article className="relative flex flex-col gap-3 rounded-xl border-[1.5px] border-[#2b2620] bg-[#fbf8f1] p-5 shadow-[2px_3px_0_rgba(31,28,24,0.08)]">
              <span
                aria-hidden="true"
                className="paper-tape absolute -top-2 right-6 h-3.5 w-16 rotate-1"
              />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#dcfce7] text-[#166534]">
                    <FileCheck2 className="h-4 w-4" />
                  </span>
                  <h3 className="text-base font-bold text-[#1e1914]">Report</h3>
                </div>
                <span className="rounded-full border border-emerald-300 bg-[#dcfce7] px-2 py-0.5 text-[11px] font-semibold text-[#166534]">
                  Tab 2
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[#574e42]">
                Readiness % bar, stacked cards for Unclear &amp; Missing items, and a shareable client reply link with 1-click Copy &amp; Follow-up.
              </p>
              <div className="rounded-lg border border-[#c6ead3] border-l-[3px] border-l-[#16a34a] bg-[#f3fbf6] px-3 py-2 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-[#1e2421]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#16a34a]" />
                  Confirmed items in mint cards
                </div>
                <p className="pl-5 text-[11px] text-[#4b554e]">
                  “Exact client quote verified underneath”
                </p>
              </div>
            </article>

            {/* Screen 3: Scope */}
            <article className="relative flex flex-col gap-3 rounded-xl border-[1.5px] border-[#2b2620] bg-[#fbf8f1] p-5 shadow-[2px_3px_0_rgba(31,28,24,0.08)]">
              <span
                aria-hidden="true"
                className="paper-tape absolute -top-2 left-8 h-3.5 w-16 -rotate-1"
              />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#ffe4e6] text-[#881337]">
                    <ShieldAlert className="h-4 w-4" />
                  </span>
                  <h3 className="text-base font-bold text-[#1e1914]">Scope</h3>
                </div>
                <span className="rounded-full border border-[#fda4af] bg-[#ffe4e6] px-2 py-0.5 text-[11px] font-semibold text-[#881337]">
                  Tab 3
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[#574e42]">
                Spots out-of-scope asks against your active brief and includes a built-in Change-Order Composer with live GST calculation.
              </p>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                <span className="rounded-full border border-[#fda4af] bg-[#ffe4e6] px-2.5 py-0.5 text-[#881337]">
                  Extra-Ask Alert
                </span>
                <span className="rounded-full border border-[#fcd34d] bg-[#fef3c7] px-2.5 py-0.5 text-[#78350f]">
                  Pending
                </span>
                <span className="rounded-full border border-emerald-300 bg-[#dcfce7] px-2.5 py-0.5 text-[#166534]">
                  Approved
                </span>
              </div>
            </article>

            {/* Screen 4: Co-Pilot */}
            <article className="relative flex flex-col gap-3 rounded-xl border-[1.5px] border-[#2b2620] bg-[#fbf8f1] p-5 shadow-[2px_3px_0_rgba(31,28,24,0.08)]">
              <span
                aria-hidden="true"
                className="paper-tape absolute -top-2 right-8 h-3.5 w-16 rotate-2"
              />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#2463eb] text-white">
                    <Sparkles className="h-4 w-4" />
                  </span>
                  <h3 className="text-base font-bold text-[#1e1914]">Co-Pilot</h3>
                </div>
                <span className="rounded-full border border-[#bfdbfe] bg-[#eff6ff] px-2 py-0.5 text-[11px] font-semibold text-[#2463eb]">
                  Tab 4
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[#574e42]">
                Reads the latest active-tab chat, explains what’s missing in bullets, and writes clean line-by-line EN or Hinglish replies.
              </p>
              <div className="space-y-2 rounded-lg border border-[#d6cbb8] bg-white p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] font-semibold">
                  <span className="inline-flex rounded-full border border-[#8c7f6a] bg-[#fbf8f1] px-2 py-0.5 text-[#2b2620]">
                    Ask First | Auto-Insert Draft
                  </span>
                  <span className="rounded-full bg-[#dcfce7] px-2 py-0.5 text-[#166534]">
                    Never auto-sends
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-center text-[11px] font-semibold">
                  <span className="rounded border border-[#2463eb] bg-[#2463eb] py-1 text-white">
                    Insert into Chat
                  </span>
                  <span className="rounded border border-[#2b2620] bg-white py-1 text-[#2b2620]">
                    Copy
                  </span>
                </div>
              </div>
            </article>

            {/* Screen 5: Workspace Sync (full-width) */}
            <article className="relative flex flex-col justify-between gap-3 rounded-xl border-[1.5px] border-[#2b2620] bg-[#fbf8f1] p-5 shadow-[2px_3px_0_rgba(31,28,24,0.08)] md:col-span-2 md:flex-row md:items-center">
              <span
                aria-hidden="true"
                className="paper-tape absolute -top-2 left-10 h-3.5 w-20 -rotate-1"
              />
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#f3ece0] text-[#2b2620] ring-1 ring-[#d6cbb8]">
                    <RefreshCw className="h-4 w-4" />
                  </span>
                  <h3 className="text-base font-bold text-[#1e1914]">
                    Workspace Sync
                  </h3>
                  <span className="rounded-full border border-[#d6cbb8] bg-[#f3ece0] px-2 py-0.5 text-[11px] font-semibold text-[#574e42]">
                    Top-right Sync icon
                  </span>
                </div>
                <p className="max-w-2xl text-xs leading-relaxed text-[#574e42]">
                  Opens as its own clean view so the main tabs stay uncluttered. Automatically uses your active BriefReady website login to list and load saved briefs — with an optional collapsed PIN fallback.
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2 text-[11px] font-semibold">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-[#dcfce7] px-2.5 py-1 text-[#166534]">
                  <span className="h-2 w-2 rounded-full bg-[#059669]" />
                  Auto-synced
                </span>
                <span className="rounded-full border border-[#d6cbb8] bg-white px-2.5 py-1 text-[#2b2620]">
                  My Briefs list
                </span>
              </div>
            </article>
          </div>
        </section>

        {/* 4. 60-Second Privacy & Safety Promise */}
        <section className="rounded-xl border-[1.5px] border-[#2b2620] bg-[#fbf8f1] p-5 shadow-[2px_3px_0_rgba(31,28,24,0.08)]">
          <h2 className="mb-3 font-[family-name:var(--font-display)] text-2xl text-[#1e1914]">
            4. Privacy &amp; Safety Promise
          </h2>
          <div className="flex flex-wrap gap-2.5">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-300 bg-[#dcfce7] px-3.5 py-2 text-xs font-semibold text-[#166534]">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              Opt-in active tab only
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-[#bfdbfe] bg-[#eff6ff] px-3.5 py-2 text-xs font-semibold text-[#2463eb]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Never auto-sends messages
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-[#fcd34d] bg-[#fef3c7] px-3.5 py-2 text-xs font-semibold text-[#78350f]">
              <Lock className="h-4 w-4 shrink-0" />
              Zero raw PIN stored
            </span>
          </div>
        </section>

        {/* 5. Quick Troubleshooting */}
        <section className="rounded-xl border-[1.5px] border-[#2b2620] bg-[#fbf8f1] p-5 shadow-[2px_3px_0_rgba(31,28,24,0.08)] sm:p-6">
          <h2 className="mb-3 font-[family-name:var(--font-display)] text-2xl text-[#1e1914]">
            5. Quick Troubleshooting
          </h2>
          <div className="space-y-2.5">
            {TROUBLESHOOTING.map((item) => (
              <details
                key={item.question}
                className="group rounded-lg border border-[#d6cbb8] bg-white"
              >
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-[#1e1914] [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0">{item.question}</span>
                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={`hidden rounded-full border px-2 py-0.5 text-[11px] font-semibold sm:inline-flex ${item.pillClass}`}
                    >
                      {item.pill}
                    </span>
                    <ChevronDown className="h-4 w-4 text-[#574e42] transition-transform duration-200 group-open:rotate-180" />
                  </div>
                </summary>
                <p className="border-t border-[#e5dccb] px-4 py-3 text-sm leading-relaxed text-[#574e42]">
                  {item.answer}
                </p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className="py-5 text-center text-xs text-[#574e42]">
        BriefReady Side-Panel Extension · Working project record, not legal advice.
      </footer>
    </div>
  );
}
