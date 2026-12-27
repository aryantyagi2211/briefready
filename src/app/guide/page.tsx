import Link from 'next/link';
import type { Metadata } from 'next';
import { ArrowRight, ChevronDown, Download, ShieldCheck } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Guide — BriefReady',
  description:
    'New to BriefReady? Follow 7 quick plain-English steps to turn messy client chats into clear, agreed project briefs.',
};

interface GuideStep {
  number: string;
  title: string;
  steps: string[];
  why: string;
  tapeClass: string;
}

const GUIDE_STEPS: GuideStep[] = [
  {
    number: '1',
    title: 'Start With Any Messy Client Chat',
    tapeClass: '-rotate-2 left-8',
    steps: [
      'Paste any WhatsApp, email, or LinkedIn message in English or Hinglish into the box on the home page.',
      'No message handy? Tap one of the quick sample buttons to test BriefReady in seconds.',
      'Pick the matching Work type (or leave it on Auto) and click Analyze Brief.',
    ],
    why: 'Most freelance disputes start with casual chats full of rough ideas. This step turns scattered messages into a structured brief in seconds — perfect for freelancers, designers, developers, editors, and agencies.',
  },
  {
    number: '2',
    title: 'Record or Listen Live on a Call',
    tapeClass: 'rotate-1 right-8',
    steps: [
      'Switch to Voice Note to upload a saved voice note or call recording from your device.',
      'Or pick Live Call to listen through your microphone on speakerphone, or capture any browser call tab (Meet, Zoom, Teams, or WhatsApp Web) — even with headphones on.',
      'When capturing a call tab, you can also include your own voice and save a local proof recording straight to your computer.',
    ],
    why: 'Important promises are often spoken on quick calls and forgotten by the next morning. Capturing the exact wording gives both you and your client a clear, calm memory of what was said without needing to take frantic notes.',
  },
  {
    number: '3',
    title: "Review What's Confirmed, Unclear & Missing",
    tapeClass: '-rotate-1 left-12',
    steps: [
      'Check the three clear buckets: Confirmed (backed by exact client quotes), Unclear (vague wishes), and Missing (key details nobody mentioned yet).',
      'Spot highlighted vague words like “soon”, “modern”, or “jaldi” so you can clarify them before quoting a price.',
      'Open “See What the AI Saw” to verify that phone numbers, emails, and payment IDs were hidden automatically before analysis.',
    ],
    why: 'Freelancers often accidentally assume details the client never actually agreed to. Separating proven promises from guesses protects your timeline and helps clients understand what still needs a decision.',
  },
  {
    number: '4',
    title: 'Send the Client Reply Link',
    tapeClass: 'rotate-2 left-8',
    steps: [
      'Click Create Client Link to open your private brief page with two links: a private edit link for you and a safe client reply link.',
      'Send only the client reply link to your client — they can tap answers on their phone or laptop with zero login.',
      'Your private brief page updates automatically when they respond, and vague answers like “soon” stay marked Unclear until nailed down.',
    ],
    why: 'Long email threads make clients delay replying or skip important questions. A single mobile-friendly checklist makes answering effortless for busy clients while keeping your private notes and contact details safe.',
  },
  {
    number: '5',
    title: 'Fold In Follow-Up Replies',
    tapeClass: '-rotate-2 right-10',
    steps: [
      'When a client replies on WhatsApp or email instead of using the link, open the Paste Client Reply tab.',
      'Paste their messy follow-up message and let BriefReady match their answers to your open questions.',
      'Review every verified update before saving it into the same brief.',
    ],
    why: 'Clients naturally reply wherever they already chat. Folding those replies right back into the same brief keeps one single source of truth instead of hunting through old messages.',
  },
  {
    number: '6',
    title: 'Stop Unpaid Extra Work',
    tapeClass: 'rotate-1 left-10',
    steps: [
      'Whenever a client asks for a “small change” later, paste it into the Scope Guard tab to check it against your agreed brief.',
      'Choose from three ready-to-send polite replies: Warm (friendly clarification), Swap (trade for another item), or Firm (quote it separately).',
      'For out-of-scope requests, create a Change-Order Approval Request in INR or USD with optional GST and extra days, then send the client the change-order approval link.',
    ],
    why: 'Unpaid extra tasks quietly eat into freelance income and cause frustration on both sides. Clear, polite options and written approvals turn awkward money conversations into calm, professional agreements.',
  },
  {
    number: '7',
    title: 'Save, Sync Across Devices & Use the Chrome Extension',
    tapeClass: '-rotate-1 right-8',
    steps: [
      'Open your Saved Brief tab on your private brief page to save edits, download a clean PDF, or copy your links anytime.',
      'Optionally open My Briefs and set a case-sensitive handle and PIN to access your saved briefs from another laptop or phone.',
      'Install the lightweight Chrome side-panel extension to read active WhatsApp Web, Gmail, or LinkedIn chats, run Scope Guard, and ask Co-Pilot for polite reply drafts without leaving your tab.',
    ],
    why: 'Real client work jumps between your browser, chat apps, and different devices. Keeping everything easy to find, printable, and one click away inside your chat saves hours every week.',
  },
];

export default function GuidePage() {
  return (
    <div className="paper-canvas flex min-h-screen flex-col text-[#1e1914]">
      <header className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <Link
          href="/"
          className="paper-sheet-shadow-sm -rotate-1 inline-block"
        >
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

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-6 px-4 pb-12 pt-2 sm:px-6">
        <section className="relative paper-sheet-shadow">
          <span
            aria-hidden="true"
            className="paper-tape absolute -top-2 left-1/2 z-10 h-4 w-24 -translate-x-1/2 -rotate-1"
          />
          <div className="paper-sheet space-y-2 p-6 text-center sm:p-8">
            <h1 className="font-[family-name:var(--font-display)] text-4xl leading-tight text-[#1e1914] sm:text-5xl">
              Quick Guide
            </h1>
            <p className="mx-auto max-w-2xl text-sm text-[#574e42] sm:text-base">
              New to BriefReady? Follow these 7 quick steps — no account or setup needed.
            </p>
          </div>
        </section>

        <ol className="space-y-5">
          {GUIDE_STEPS.map((step) => (
            <li key={step.number} className="relative paper-sheet-shadow-sm">
              <span
                aria-hidden="true"
                className={`paper-tape absolute -top-2 z-10 h-4 w-16 ${step.tapeClass}`}
              />
              <article className="paper-sheet space-y-4 p-5 sm:p-6">
                <div className="flex items-start gap-3">
                  <span className="paper-strip inline-flex h-9 w-9 shrink-0 items-center justify-center bg-[#ff6b1a] font-[family-name:var(--font-display)] text-xl font-bold text-[#1a120b]">
                    {step.number}
                  </span>
                  <h2 className="pt-0.5 font-[family-name:var(--font-display)] text-2xl leading-snug text-[#1e1914] sm:text-3xl">
                    {step.title}
                  </h2>
                </div>

                <div className="space-y-2 pl-0 sm:pl-12">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[#574e42]">
                    How to use it
                  </h3>
                  <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-[#1e1914]">
                    {step.steps.map((bullet) => (
                      <li key={bullet}>{bullet}</li>
                    ))}
                  </ul>
                </div>

                <div className="sm:pl-12">
                  <details className="group rounded-md border border-[#d6cbb8] bg-[#f3ece0]/80">
                    <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 py-2.5 text-xs font-semibold text-[#1e1914] [&::-webkit-details-marker]:hidden">
                      <span>Why this feature? Who is it for?</span>
                      <ChevronDown className="h-4 w-4 shrink-0 text-[#574e42] transition-transform group-open:rotate-180" />
                    </summary>
                    <p className="border-t border-[#d6cbb8] px-4 py-3 text-sm leading-relaxed text-[#574e42]">
                      {step.why}
                    </p>
                  </details>
                </div>
              </article>
            </li>
          ))}
        </ol>

        <section className="paper-sheet paper-sheet-shadow-sm flex flex-col items-center justify-between gap-4 p-6 text-center sm:flex-row sm:text-left">
          <div className="space-y-1">
            <h2 className="font-[family-name:var(--font-display)] text-2xl text-[#1e1914]">
              Ready to try it on a real chat?
            </h2>
            <p className="text-sm text-[#574e42]">
              Paste any client message or load a sample — zero sign-up required.
            </p>
          </div>
          <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row">
            <Link
              href="/"
              className="paper-btn-orange paper-strip inline-flex min-h-11 items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold"
            >
              Try BriefReady Now →
            </Link>
            <a
              href="/briefready-extension.zip"
              download
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md border border-[#8c7f6a] bg-white px-4 py-2.5 text-xs font-semibold text-[#1e1914] transition hover:bg-[#f3ece0]"
            >
              <Download className="h-3.5 w-3.5" />
              Chrome Extension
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
