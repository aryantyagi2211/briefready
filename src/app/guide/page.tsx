import Link from 'next/link';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import {
  ArrowDown,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Cloud,
  Download,
  EyeOff,
  FileCheck2,
  Headphones,
  Link2,
  MessageSquarePlus,
  MessageSquareText,
  Mic,
  Puzzle,
  Receipt,
  Scale,
  Send,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';

export const metadata: Metadata = {
  title: 'Quick Visual Guide — BriefReady',
  description:
    'A visual, plain-English tour of BriefReady. Turn messy client chats and calls into quote-verified briefs in 7 easy steps — no login needed.',
};

interface JourneyNode {
  step: string;
  label: string;
  subtitle: string;
  icon: typeof MessageSquareText;
  cardClass: string;
  iconClass: string;
}

const JOURNEY_NODES: JourneyNode[] = [
  {
    step: '1',
    label: 'Messy Chat or Call',
    subtitle: 'Paste English/Hinglish or capture audio',
    icon: MessageSquareText,
    cardClass: 'border-t-4 border-t-sky-500 bg-sky-50/70',
    iconClass: 'bg-sky-600 text-white',
  },
  {
    step: '2',
    label: 'Quote-Verified Brief',
    subtitle: 'Exact quotes kept, vague words flagged',
    icon: FileCheck2,
    cardClass: 'border-t-4 border-t-emerald-500 bg-emerald-50/70',
    iconClass: 'bg-emerald-600 text-white',
  },
  {
    step: '3',
    label: 'Client Replies',
    subtitle: 'Tap answers on any phone, zero login',
    icon: Send,
    cardClass: 'border-t-4 border-t-amber-500 bg-amber-50/70',
    iconClass: 'bg-amber-500 text-[#1a120b]',
  },
  {
    step: '4',
    label: 'Scope Protected',
    subtitle: 'Polite pushback & approved change orders',
    icon: ShieldAlert,
    cardClass: 'border-t-4 border-t-[#ff6b1a] bg-orange-50/80',
    iconClass: 'bg-[#ff6b1a] text-[#1a120b]',
  },
];

const JUMP_PILLS = [
  { href: '#step-1', label: '1. Start' },
  { href: '#step-2', label: '2. Voice & Calls' },
  { href: '#step-3', label: '3. Review' },
  { href: '#step-4', label: '4. Client Link' },
  { href: '#step-5', label: '5. Follow-Ups' },
  { href: '#step-6', label: '6. Scope Guard' },
  { href: '#step-7', label: '7. Sync & Extension' },
];

interface GuideStepCard {
  id: string;
  number: string;
  title: string;
  topBorderClass: string;
  badgeClass: string;
  iconBgClass: string;
  tapeClass: string;
  icon: typeof MessageSquareText;
  bullets: ReactNode[];
  diagram: ReactNode;
  why: string;
}

const GUIDE_STEPS: GuideStepCard[] = [
  {
    id: 'step-1',
    number: '1',
    title: 'Start With Any Messy Client Chat',
    topBorderClass: 'border-t-4 border-t-sky-500',
    badgeClass: 'bg-sky-600 text-white',
    iconBgClass: 'bg-sky-100 text-sky-700',
    tapeClass: '-rotate-2 left-8',
    icon: MessageSquareText,
    diagram: (
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-sky-200 bg-sky-50/70 p-3">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-white px-3 py-1 text-xs font-semibold text-sky-900">
          <MessageSquareText className="h-3.5 w-3.5 text-sky-600" />
          Paste Text
        </span>
        <span className="text-sky-400">·</span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-white px-3 py-1 text-xs font-semibold text-sky-900">
          <Sparkles className="h-3.5 w-3.5 text-sky-600" />
          Try a Sample
        </span>
        <span className="text-sky-400">·</span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-white px-3 py-1 text-xs font-semibold text-sky-900">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
          Auto-detect Work Type
        </span>
      </div>
    ),
    bullets: [
      <>
        Paste any WhatsApp, email, or LinkedIn message in{' '}
        <span className="rounded bg-sky-100/90 px-1 font-medium text-sky-950">
          English or Hinglish
        </span>{' '}
        right on the home page.
      </>,
      <>
        No message handy? Tap a{' '}
        <span className="rounded bg-amber-100/90 px-1 font-medium text-amber-950">
          quick sample button
        </span>{' '}
        to try BriefReady in one click.
      </>,
      <>
        Pick the matching Work type (or leave it on Auto) and click{' '}
        <span className="rounded bg-emerald-100/90 px-1 font-medium text-emerald-950">
          Analyze Brief
        </span>
        .
      </>,
    ],
    why: 'Most freelance disputes begin with casual chats full of rough ideas. This step turns scattered messages into a structured brief in seconds — ideal for freelancers, designers, developers, editors, and agencies.',
  },
  {
    id: 'step-2',
    number: '2',
    title: 'Record or Listen Live on a Call',
    topBorderClass: 'border-t-4 border-t-indigo-500',
    badgeClass: 'bg-indigo-600 text-white',
    iconBgClass: 'bg-indigo-100 text-indigo-700',
    tapeClass: 'rotate-1 right-8',
    icon: Mic,
    diagram: (
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-3">
          <div className="flex items-center gap-2 text-xs font-bold text-indigo-950">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-white">
              <Upload className="h-3.5 w-3.5" />
            </span>
            Upload Audio
          </div>
          <p className="mt-1.5 text-xs text-indigo-900/80">
            Drop a saved WhatsApp voice note or call recording from your phone or laptop.
          </p>
        </div>
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-950">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-white">
              <Headphones className="h-3.5 w-3.5" />
            </span>
            Live Call
          </div>
          <p className="mt-1.5 text-xs text-emerald-900/85">
            Mic speakerphone <strong>or</strong> ANY browser call tab (Meet, Zoom, Teams, WhatsApp Web) — <strong>both voices recorded locally</strong>.
          </p>
        </div>
      </div>
    ),
    bullets: [
      <>
        Open <span className="rounded bg-sky-100/90 px-1 font-medium text-sky-950">Voice Note</span> and choose either a saved audio clip or Live Call.
      </>,
      <>
        Capture your side and the client&apos;s side{' '}
        <span className="rounded bg-emerald-100/90 px-1 font-medium text-emerald-950">
          even with headphones on
        </span>
        , and save a local proof recording straight to your device.
      </>,
      <>
        Click any timestamped line in the transcript to jump right back to that exact moment in the recording.
      </>,
    ],
    why: 'Key promises are often spoken on quick calls and forgotten the next day. Capturing the exact wording gives both sides a calm, shared memory without frantic note-taking.',
  },
  {
    id: 'step-3',
    number: '3',
    title: "Review What's Confirmed, Unclear & Missing",
    topBorderClass: 'border-t-4 border-t-emerald-500',
    badgeClass: 'bg-emerald-600 text-white',
    iconBgClass: 'bg-emerald-100 text-emerald-700',
    tapeClass: '-rotate-1 left-10',
    icon: FileCheck2,
    diagram: (
      <div className="space-y-2 rounded-lg border border-emerald-200 bg-[#fbf8f1] p-3">
        <div className="grid grid-cols-3 gap-2 text-center text-xs font-bold">
          <span className="rounded-md border border-emerald-300 bg-emerald-100 px-2 py-2 text-emerald-900">
            Confirmed
          </span>
          <span className="rounded-md border border-amber-300 bg-amber-100 px-2 py-2 text-amber-950">
            Unclear
          </span>
          <span className="rounded-md border border-rose-300 bg-rose-100 px-2 py-2 text-rose-900">
            Missing
          </span>
        </div>
        <div className="flex items-center justify-center gap-1.5 rounded-full border border-slate-300 bg-slate-100 px-3 py-1 text-[11px] font-semibold text-slate-800">
          <EyeOff className="h-3.5 w-3.5 text-slate-600" />
          See What the AI Saw — phones, emails &amp; payment IDs masked
        </div>
      </div>
    ),
    bullets: [
      <>
        Every <span className="rounded bg-emerald-100/90 px-1 font-medium text-emerald-950">Confirmed</span> item must match an exact quote from the client&apos;s own message.
      </>,
      <>
        Vague words like{' '}
        <span className="rounded bg-amber-100/90 px-1 font-medium text-amber-950">
          “soon”, “modern”, or “jaldi”
        </span>{' '}
        are flagged automatically so you know what to clarify before quoting.
      </>,
      <>
        Open{' '}
        <span className="rounded bg-sky-100/90 px-1 font-medium text-sky-950">
          See What the AI Saw
        </span>{' '}
        to double-check that private contact details were hidden first.
      </>,
    ],
    why: 'Freelancers often assume details the client never actually agreed to. Separating proven promises from rough wishes protects your schedule and makes missing decisions obvious to everyone.',
  },
  {
    id: 'step-4',
    number: '4',
    title: 'Send the Client Reply Link',
    topBorderClass: 'border-t-4 border-t-amber-500',
    badgeClass: 'bg-amber-500 text-[#1a120b]',
    iconBgClass: 'bg-amber-100 text-amber-800',
    tapeClass: 'rotate-2 left-8',
    icon: Link2,
    diagram: (
      <div className="flex flex-col items-stretch gap-2 rounded-lg border border-amber-200 bg-amber-50/70 p-3 sm:flex-row sm:items-center sm:justify-between">
        <span className="flex-1 rounded-md border border-amber-300 bg-white px-2.5 py-2 text-center text-xs font-semibold text-[#1e1914]">
          You share link
        </span>
        <ArrowRight className="mx-auto hidden h-4 w-4 shrink-0 text-amber-700 sm:block" />
        <ArrowDown className="mx-auto h-4 w-4 shrink-0 text-amber-700 sm:hidden" />
        <span className="flex-1 rounded-md border border-amber-300 bg-white px-2.5 py-2 text-center text-xs font-semibold text-[#1e1914]">
          Client taps answers (no login)
        </span>
        <ArrowRight className="mx-auto hidden h-4 w-4 shrink-0 text-amber-700 sm:block" />
        <ArrowDown className="mx-auto h-4 w-4 shrink-0 text-amber-700 sm:hidden" />
        <span className="flex-1 rounded-md border border-emerald-300 bg-emerald-100 px-2.5 py-2 text-center text-xs font-semibold text-emerald-950">
          Your brief updates live
        </span>
      </div>
    ),
    bullets: [
      <>
        Click <span className="rounded bg-emerald-100/90 px-1 font-medium text-emerald-950">Create Client Link</span> to open your private brief page with a separate safe client reply link.
      </>,
      <>
        Clients answer on their phone or laptop with{' '}
        <span className="rounded bg-sky-100/90 px-1 font-medium text-sky-950">
          zero login required
        </span>
        , and your private notes stay hidden.
      </>,
      <>
        Vague answers like{' '}
        <span className="rounded bg-amber-100/90 px-1 font-medium text-amber-950">“soon”</span>{' '}
        stay marked Unclear until nailed down to a real date or detail.
      </>,
    ],
    why: 'Long email threads cause clients to postpone replies or skip key questions. A single mobile-friendly checklist makes answering effortless while keeping your brief up to date automatically.',
  },
  {
    id: 'step-5',
    number: '5',
    title: 'Fold In Follow-Up Replies',
    topBorderClass: 'border-t-4 border-t-teal-500',
    badgeClass: 'bg-teal-600 text-white',
    iconBgClass: 'bg-teal-100 text-teal-800',
    tapeClass: '-rotate-2 right-10',
    icon: MessageSquarePlus,
    diagram: (
      <div className="flex flex-col items-stretch gap-2 rounded-lg border border-teal-200 bg-teal-50/70 p-3 sm:flex-row sm:items-center">
        <span className="flex-1 rounded-md border border-teal-300 bg-white px-3 py-2 text-center text-xs font-semibold text-teal-950">
          “Paste WhatsApp Reply”
        </span>
        <ArrowRight className="mx-auto hidden h-4 w-4 shrink-0 text-teal-700 sm:block" />
        <ArrowDown className="mx-auto h-4 w-4 shrink-0 text-teal-700 sm:hidden" />
        <span className="flex-1 rounded-md border border-emerald-300 bg-emerald-100 px-3 py-2 text-center text-xs font-semibold text-emerald-950">
          Auto-merged with verified quote
        </span>
      </div>
    ),
    bullets: [
      <>
        When a client replies on WhatsApp or email instead of the link, open the{' '}
        <span className="rounded bg-sky-100/90 px-1 font-medium text-sky-950">
          Paste Client Reply
        </span>{' '}
        tab.
      </>,
      <>
        Drop in their messy message and BriefReady matches their answers to your open questions.
      </>,
      <>
        Only answers backed by a{' '}
        <span className="rounded bg-emerald-100/90 px-1 font-medium text-emerald-950">
          verified quote
        </span>{' '}
        are moved into Confirmed.
      </>,
    ],
    why: 'Clients naturally reply wherever they already chat. Folding those follow-ups straight into the same brief gives you one clean record instead of digging through old messages.',
  },
  {
    id: 'step-6',
    number: '6',
    title: 'Stop Unpaid Extra Work',
    topBorderClass: 'border-t-4 border-t-[#ff6b1a]',
    badgeClass: 'bg-[#ff6b1a] text-[#1a120b]',
    iconBgClass: 'bg-orange-100 text-orange-800',
    tapeClass: 'rotate-1 left-10',
    icon: ShieldAlert,
    diagram: (
      <div className="space-y-2.5 rounded-lg border border-orange-200 bg-orange-50/70 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-orange-900">
            Ready replies:
          </span>
          <span className="rounded-full border border-emerald-300 bg-emerald-100 px-3 py-0.5 text-xs font-bold text-emerald-900">
            Warm
          </span>
          <span className="rounded-full border border-amber-300 bg-amber-100 px-3 py-0.5 text-xs font-bold text-amber-950">
            Swap
          </span>
          <span className="rounded-full border border-rose-300 bg-rose-100 px-3 py-0.5 text-xs font-bold text-rose-900">
            Firm
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-[#d6cbb8] bg-white px-3 py-2 font-mono text-xs text-[#1e1914]">
          <Receipt className="h-4 w-4 shrink-0 text-[#ff6b1a]" />
          <span className="font-semibold">Change Order:</span>
          <span>$6,000 + GST $1,080 =</span>
          <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-bold text-emerald-900">
            $7,080
          </span>
          <span className="text-[#574e42]">• +5 days</span>
        </div>
      </div>
    ),
    bullets: [
      <>
        Paste any new “small change” request into{' '}
        <span className="rounded bg-amber-100/90 px-1 font-medium text-amber-950">
          Scope Guard
        </span>{' '}
        to compare it against your agreed brief.
      </>,
      <>
        Copy a polite{' '}
        <span className="rounded bg-emerald-100/90 px-1 font-medium text-emerald-950">
          Warm, Swap, or Firm
        </span>{' '}
        reply in seconds.
      </>,
      <>
        Create a Change-Order Approval Request in INR or USD with optional GST and extra days, and send the client the{' '}
        <span className="rounded bg-sky-100/90 px-1 font-medium text-sky-950">
          change-order approval link
        </span>
        .
      </>,
    ],
    why: 'Unpaid extra tasks quietly eat into freelance earnings and create friction on both sides. Clear replies and written approvals turn awkward money conversations into calm, professional agreements.',
  },
  {
    id: 'step-7',
    number: '7',
    title: 'Save, Sync Across Devices & Use the Chrome Extension',
    topBorderClass: 'border-t-4 border-t-slate-700',
    badgeClass: 'bg-slate-800 text-white',
    iconBgClass: 'bg-slate-200 text-slate-800',
    tapeClass: '-rotate-1 right-8',
    icon: Puzzle,
    diagram: (
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="flex items-start gap-2.5 rounded-lg border border-slate-300 bg-white p-3">
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700">
            <Cloud className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#1e1914]">My Briefs</p>
            <p className="mt-0.5 text-[11px] text-[#574e42]">
              Optional case-sensitive handle + PIN to sync saved briefs on any device.
            </p>
          </div>
        </div>
        <div className="space-y-1.5 rounded-lg border border-sky-200 bg-sky-50/70 p-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-sky-950">
            <Puzzle className="h-3.5 w-3.5 text-sky-600" />
            Chrome Extension
          </div>
          <div className="flex flex-wrap items-center gap-1 text-[11px] font-semibold text-sky-900">
            <span className="rounded bg-white px-1.5 py-0.5 border border-sky-200">
              WhatsApp / Gmail / LinkedIn
            </span>
            <span>→</span>
            <span className="rounded bg-white px-1.5 py-0.5 border border-sky-200">
              Co-Pilot
            </span>
            <span>→</span>
            <span className="rounded bg-emerald-100 px-1.5 py-0.5 border border-emerald-300 text-emerald-900">
              Agreed Brief
            </span>
          </div>
        </div>
      </div>
    ),
    bullets: [
      <>
        Open the <span className="rounded bg-amber-100/90 px-1 font-medium text-amber-950">Saved Brief</span> tab on your private brief page to save edits, print a clean PDF, or copy your links anytime.
      </>,
      <>
        Use <span className="rounded bg-sky-100/90 px-1 font-medium text-sky-950">My Briefs</span> with a case-sensitive handle and PIN to reach your saved projects from another phone or laptop.
      </>,
      <>
        Install the side-panel Chrome Extension to read active chats, check scope, and draft replies with{' '}
        <span className="rounded bg-emerald-100/90 px-1 font-medium text-emerald-950">
          Co-Pilot
        </span>{' '}
        — nothing is ever sent automatically.
      </>,
    ],
    why: 'Client work jumps between chat apps, email threads, and different devices. Keeping everything searchable, printable, and one click away inside your active tab saves hours every week.',
  },
];

export default function GuidePage() {
  return (
    <div className="paper-canvas flex min-h-screen flex-col overflow-x-clip text-[#1e1914]">
      <header className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <Link href="/" className="paper-sheet-shadow-sm -rotate-1 inline-block">
          <span className="paper-strip inline-flex items-center gap-2 bg-[#fbf8f1] px-4 py-2">
            <ShieldCheck className="h-5 w-5 text-[#ff6b1a]" />
            <span className="font-[family-name:var(--font-display)] text-2xl tracking-tight text-[#1e1914]">
              BriefReady
            </span>
          </span>
        </Link>

        <Link
          href="/"
          className="paper-btn-orange paper-strip inline-flex min-h-11 items-center gap-1.5 px-4 py-2 text-xs font-semibold sm:min-h-10"
        >
          Try BriefReady Now
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 pb-12 pt-1 sm:px-6">
        {/* Hero + 4-Step Visual Journey Diagram */}
        <section className="relative paper-sheet-shadow">
          <span
            aria-hidden="true"
            className="paper-tape absolute -top-2 left-1/2 z-10 h-4 w-24 -translate-x-1/2 -rotate-1"
          />
          <div className="paper-sheet space-y-6 p-5 sm:p-8">
            <div className="text-center">
              <h1 className="font-[family-name:var(--font-display)] text-4xl leading-tight text-[#1e1914] sm:text-5xl">
                How BriefReady Works
              </h1>
              <p className="mx-auto mt-2 max-w-2xl text-sm text-[#574e42] sm:text-base">
                A quick visual tour — follow 7 simple steps from messy client chat to protected scope. No login needed.
              </p>
            </div>

            {/* 4-Step Flow Diagram */}
            <div
              aria-label="Four-step BriefReady journey"
              className="grid grid-cols-1 items-stretch gap-2 lg:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr]"
            >
              {JOURNEY_NODES.map((node, index) => {
                const Icon = node.icon;
                return (
                  <div key={node.step} className="contents">
                    <div
                      className={`flex flex-col items-center rounded-lg border border-[#d6cbb8] p-4 text-center shadow-xs ${node.cardClass}`}
                    >
                      <span
                        className={`inline-flex h-10 w-10 items-center justify-center rounded-full shadow-xs ${node.iconClass}`}
                      >
                        <Icon className="h-5 w-5" />
                      </span>
                      <p className="mt-2.5 text-sm font-bold text-[#1e1914]">
                        {node.step}. {node.label}
                      </p>
                      <p className="mt-1 text-xs leading-snug text-[#574e42]">
                        {node.subtitle}
                      </p>
                    </div>
                    {index < JOURNEY_NODES.length - 1 && (
                      <div
                        aria-hidden="true"
                        className="flex items-center justify-center text-[#8c7f6a]"
                      >
                        <ArrowRight className="hidden h-5 w-5 lg:block" />
                        <ArrowDown className="h-4 w-4 lg:hidden" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Jump-to Pills */}
            <nav
              aria-label="Jump to step"
              className="flex flex-wrap items-center justify-center gap-2 border-t border-dashed border-[#d6cbb8] pt-4"
            >
              {JUMP_PILLS.map((pill) => (
                <a
                  key={pill.href}
                  href={pill.href}
                  className="inline-flex min-h-9 items-center rounded-full border border-[#d6cbb8] bg-[#f3ece0] px-3 py-1 text-xs font-semibold text-[#1e1914] transition hover:border-[#8c7f6a] hover:bg-white"
                >
                  {pill.label}
                </a>
              ))}
            </nav>
          </div>
        </section>

        {/* Before -> After Real Hinglish Visual Example */}
        <section
          aria-label="Before and after Hinglish example"
          className="relative paper-sheet-shadow-sm"
        >
          <span
            aria-hidden="true"
            className="paper-tape absolute -top-2 left-10 z-10 h-4 w-20 -rotate-2"
          />
          <div className="paper-sheet space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-[family-name:var(--font-display)] text-2xl text-[#1e1914] sm:text-3xl">
                Before → After (Real Hinglish Example)
              </h2>
              <span className="rounded-full border border-[#d6cbb8] bg-[#f3ece0] px-2.5 py-0.5 text-xs font-semibold text-[#574e42]">
                Instant transformation
              </span>
            </div>

            <div className="grid grid-cols-1 items-stretch gap-3 lg:grid-cols-[1fr_auto_1.2fr]">
              {/* Before Card */}
              <div className="flex flex-col justify-between rounded-lg border-2 border-dashed border-[#d6cbb8] bg-[#fffdf8] p-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-slate-700">
                    Before — Messy Chat
                  </span>
                  <p className="mt-3 text-base leading-relaxed text-[#1e1914]">
                    “Bhai simple website{' '}
                    <mark className="rounded bg-amber-200/90 px-1 py-0.5 font-semibold text-amber-950">
                      jaldi
                    </mark>{' '}
                    chahiye,{' '}
                    <mark className="rounded bg-amber-200/90 px-1 py-0.5 font-semibold text-amber-950">
                      modern
                    </mark>{' '}
                    look. Call{' '}
                    <mark className="rounded bg-slate-200 px-1 py-0.5 font-mono text-sm font-semibold text-slate-700 line-through decoration-slate-500">
                      9876543210
                    </mark>
                    ”
                  </p>
                </div>
                <div className="mt-4 flex flex-wrap gap-2 text-[11px] font-medium text-[#574e42]">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-sm bg-amber-200 ring-1 ring-amber-400" />
                    Vague word
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-sm bg-slate-200 ring-1 ring-slate-400" />
                    Private contact hidden
                  </span>
                </div>
              </div>

              {/* Arrow */}
              <div
                aria-hidden="true"
                className="flex items-center justify-center text-[#ff6b1a]"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-orange-100 ring-1 ring-orange-300">
                  <ArrowRight className="hidden h-5 w-5 lg:block" />
                  <ArrowDown className="h-5 w-5 lg:hidden" />
                </span>
              </div>

              {/* After Card */}
              <div className="space-y-3 rounded-lg border-2 border-emerald-300 bg-emerald-50/40 p-4">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">
                  After — BriefReady Output
                </span>

                <div className="space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-700">Hidden before AI:</span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 font-mono font-semibold text-slate-800">
                      <EyeOff className="h-3 w-3" />
                      [PHONE_1]
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-emerald-900">Confirmed:</span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-100 px-2.5 py-0.5 font-semibold text-emerald-950">
                      <CheckCircle2 className="h-3 w-3" />
                      Simple website
                    </span>
                    <span className="text-[11px] italic text-emerald-800">
                      (exact quote verified)
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-amber-950">Unclear:</span>
                    <span className="rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 font-semibold text-amber-950">
                      jaldi
                    </span>
                    <span className="rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 font-semibold text-amber-950">
                      modern
                    </span>
                    <span className="text-[11px] italic text-amber-900">
                      (needs real date &amp; style)
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-rose-900">Missing:</span>
                    <span className="rounded-full border border-rose-300 bg-rose-100 px-2.5 py-0.5 font-semibold text-rose-950">
                      Budget
                    </span>
                    <span className="rounded-full border border-rose-300 bg-rose-100 px-2.5 py-0.5 font-semibold text-rose-950">
                      Pages
                    </span>
                    <span className="rounded-full border border-rose-300 bg-rose-100 px-2.5 py-0.5 font-semibold text-rose-950">
                      Who gives content
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 7 Visual Step Cards */}
        <ol className="space-y-5">
          {GUIDE_STEPS.map((step) => {
            const StepIcon = step.icon;
            return (
              <li
                key={step.id}
                id={step.id}
                className="relative scroll-mt-6 paper-sheet-shadow-sm"
              >
                <span
                  aria-hidden="true"
                  className={`paper-tape absolute -top-2 z-10 h-4 w-16 ${step.tapeClass}`}
                />
                <article
                  className={`paper-sheet space-y-4 overflow-hidden p-5 sm:p-6 ${step.topBorderClass}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span
                        className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-[family-name:var(--font-display)] text-2xl font-bold shadow-xs ${step.badgeClass}`}
                      >
                        {step.number}
                      </span>
                      <h2 className="font-[family-name:var(--font-display)] text-2xl leading-snug text-[#1e1914] sm:text-3xl">
                        {step.title}
                      </h2>
                    </div>
                    <span
                      aria-hidden="true"
                      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${step.iconBgClass}`}
                    >
                      <StepIcon className="h-5 w-5" />
                    </span>
                  </div>

                  {/* Inline Mini Visual Diagram */}
                  <div className="sm:pl-13">{step.diagram}</div>

                  {/* Crisp How-To Bullets */}
                  <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-[#1e1914] sm:pl-18">
                    {step.bullets.map((bullet, idx) => (
                      <li key={idx}>{bullet}</li>
                    ))}
                  </ul>

                  {/* Expandable Why Dropdown */}
                  <div className="sm:pl-13">
                    <details className="group rounded-md border border-[#d6cbb8] bg-[#f3ece0]/80">
                      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 py-2.5 text-xs font-semibold text-[#1e1914] [&::-webkit-details-marker]:hidden">
                        <span>Why this feature? Who is it for?</span>
                        <ChevronDown className="h-4 w-4 shrink-0 text-[#574e42] transition-transform duration-200 group-open:rotate-180" />
                      </summary>
                      <p className="border-t border-[#d6cbb8] px-4 py-3 text-sm leading-relaxed text-[#574e42]">
                        {step.why}
                      </p>
                    </details>
                  </div>
                </article>
              </li>
            );
          })}
        </ol>

        {/* Trust Strip */}
        <section
          aria-label="Trust and privacy guarantees"
          className="grid grid-cols-1 gap-3 sm:grid-cols-3"
        >
          <div className="paper-sheet paper-sheet-shadow-sm flex items-center gap-2.5 px-4 py-3 text-xs font-semibold text-[#1e1914]">
            <Shield className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>No Login Needed</span>
          </div>
          <div className="paper-sheet paper-sheet-shadow-sm flex items-center gap-2.5 px-4 py-3 text-xs font-semibold text-[#1e1914]">
            <EyeOff className="h-4 w-4 shrink-0 text-sky-600" />
            <span>Contact Details Hidden Before AI</span>
          </div>
          <div className="paper-sheet paper-sheet-shadow-sm flex items-center gap-2.5 px-4 py-3 text-xs font-semibold text-[#1e1914]">
            <Scale className="h-4 w-4 shrink-0 text-amber-600" />
            <span>Not Legal Advice (Working Project Record)</span>
          </div>
        </section>

        {/* Chrome Extension Guide Card */}
        <section className="relative paper-sheet-shadow-sm">
          <span
            aria-hidden="true"
            className="paper-tape absolute -top-2 left-10 z-10 h-4 w-20 -rotate-1"
          />
          <div className="paper-sheet flex flex-col items-start justify-between gap-4 border-t-4 border-t-[#2463eb] p-5 sm:flex-row sm:items-center sm:p-6">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#eff6ff] text-[#2463eb] ring-1 ring-[#bfdbfe]">
                  <Puzzle className="h-4 w-4" />
                </span>
                <h2 className="font-[family-name:var(--font-display)] text-2xl leading-snug text-[#1e1914] sm:text-3xl">
                  Want to test the Chrome Side-Panel Extension?
                </h2>
              </div>
              <p className="max-w-2xl text-sm text-[#574e42]">
                Read WhatsApp Web, Gmail &amp; LinkedIn chats live, get Co-Pilot draft replies, and create Change Orders right inside your chat tab.
              </p>
            </div>
            <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
              <Link
                href="/guide/extension"
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border-[1.5px] border-[#1e1914] bg-[#2463eb] px-5 py-2.5 text-sm font-semibold text-white shadow-[2px_3px_0_rgba(31,28,24,0.14)] transition hover:bg-[#1d4ed8]"
              >
                Open Extension Guide →
              </Link>
              <a
                href="/briefready-extension.zip"
                download
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border border-[#8c7f6a] bg-white px-4 py-2.5 text-xs font-semibold text-[#1e1914] transition hover:bg-[#f3ece0]"
              >
                <Download className="h-3.5 w-3.5" />
                Download .zip
              </a>
            </div>
          </div>
        </section>

        {/* Bold CTA Footer */}
        <section className="paper-sheet paper-sheet-shadow flex flex-col items-center justify-between gap-4 p-6 text-center sm:flex-row sm:p-7 sm:text-left">
          <div className="space-y-1">
            <h2 className="font-[family-name:var(--font-display)] text-3xl text-[#1e1914]">
              Ready to try it on a real chat?
            </h2>
            <p className="text-sm text-[#574e42]">
              Paste any client message or click a sample — zero sign-up required.
            </p>
          </div>
          <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row">
            <Link
              href="/"
              className="paper-btn-orange paper-strip inline-flex min-h-12 items-center justify-center gap-2 px-6 py-3 text-sm font-bold"
            >
              Try BriefReady Now →
            </Link>
            <a
              href="/briefready-extension.zip"
              download
              className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-md border border-[#8c7f6a] bg-white px-4 py-2.5 text-xs font-semibold text-[#1e1914] transition hover:bg-[#f3ece0]"
            >
              <Download className="h-3.5 w-3.5" />
              Download Chrome Extension
            </a>
          </div>
        </section>
      </main>

      <footer className="py-4 text-center text-xs text-[#574e42]">
        BriefReady creates a working project record, not a legal contract. Every
        unknown is marked &lsquo;To be confirmed&rsquo;.
      </footer>
    </div>
  );
}
