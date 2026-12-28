'use client';

import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { CheckCircle2, Clock, FolderOpen, Loader2, RefreshCw, X } from 'lucide-react';
import {
  getRecentBriefs,
  LocalBriefSummarySchema,
  removeRecentBrief,
  type LocalBriefSummary,
} from '@/lib/localHistory';

interface WorkspaceBriefsResponse {
  signedIn: boolean;
  handle?: string;
  briefs: LocalBriefSummary[];
}

interface MyBriefsDrawerProps {
  onWorkspaceStatus?: (signedIn: boolean, linkedEditIds: string[]) => void;
}

function parseWorkspaceBriefs(value: unknown): WorkspaceBriefsResponse | null {
  if (typeof value !== 'object' || value === null || !('signedIn' in value)) {
    return null;
  }
  const data = value as { signedIn?: unknown; handle?: unknown; briefs?: unknown };
  if (typeof data.signedIn !== 'boolean' || !Array.isArray(data.briefs)) {
    return null;
  }
  const briefs: LocalBriefSummary[] = [];
  for (const value of data.briefs) {
    const parsedBrief = LocalBriefSummarySchema.safeParse(value);
    if (!parsedBrief.success) return null;
    briefs.push(parsedBrief.data);
  }
  return {
    signedIn: data.signedIn,
    handle: typeof data.handle === 'string' ? data.handle : undefined,
    briefs,
  };
}

function BriefRow({
  brief,
  local,
  onRemove,
}: {
  brief: LocalBriefSummary;
  local?: boolean;
  onRemove?: (editId: string) => void;
}) {
  return (
    <article className="flex items-start justify-between gap-3 border-b border-[#e5dccd] py-3 last:border-0">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-[#1e1914]">{brief.title}</p>
        <p className="mt-0.5 text-xs text-[#574e42]">
          {brief.workType.replace('_', ' / ')} · {brief.readinessScore}% ready
        </p>
        <p
          className={`mt-1 inline-flex items-center gap-1 text-xs font-medium ${
            brief.clientConfirmedAt ? 'text-emerald-800' : 'text-amber-900'
          }`}
        >
          {brief.clientConfirmedAt ? (
            <CheckCircle2 className="h-3.5 w-3.5" />
          ) : (
            <Clock className="h-3.5 w-3.5" />
          )}
          {brief.clientConfirmedAt
            ? `Confirmed • ${new Date(brief.clientConfirmedAt).toLocaleDateString()}`
            : 'Waiting for client'}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Link
          href={`/b/${brief.editId}`}
          className="text-xs font-semibold text-[#b44512] hover:underline"
        >
          Open →
        </Link>
        {local && onRemove && (
          <button
            type="button"
            onClick={() => onRemove(brief.editId)}
            aria-label={`Remove ${brief.title} from this browser`}
            className="rounded p-1 text-[#756b5e] hover:bg-[#f3ece0]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </article>
  );
}

export function MyBriefsDrawer({ onWorkspaceStatus }: MyBriefsDrawerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [handle, setHandle] = useState('');
  const [briefs, setBriefs] = useState<LocalBriefSummary[]>([]);
  const [recentBriefs, setRecentBriefs] = useState<LocalBriefSummary[]>([]);
  const [inputHandle, setInputHandle] = useState('');
  const [pin, setPin] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch('/api/workspace/briefs', { cache: 'no-store' });
      if (!response.ok) throw new Error('Unable to load synced briefs right now.');
      const data = parseWorkspaceBriefs(await response.json());
      if (!data) throw new Error('Received an unexpected response for synced briefs.');
      setSignedIn(data.signedIn);
      setHandle(data.handle ?? '');
      setBriefs(data.briefs);
      setRecentBriefs(getRecentBriefs());
      onWorkspaceStatus?.(
        data.signedIn,
        data.briefs.map((brief) => brief.editId)
      );
      setError(null);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Unable to load My Briefs.'
      );
    }
  }, [onWorkspaceStatus]);

  useEffect(() => {
    const timeout = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(timeout);
  }, [refresh]);

  useEffect(() => {
    if (!isOpen) return;
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, 10_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [isOpen, refresh]);

  const connect = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsBusy(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch('/api/workspace/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ handle: inputHandle, pin, mode: 'auto' }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error || 'Unable to connect this sync workspace.');
        return;
      }
      setPin('');
      setInputHandle('');

      // Auto-link the currently open /b/[editId] brief after signing in
      const match =
        typeof window !== 'undefined'
          ? window.location.pathname.match(/^\/b\/([a-f0-9]{32})(?:\/|$)/)
          : null;
      let linkedCurrent = false;
      if (match?.[1]) {
        try {
          const linkRes = await fetch('/api/workspace/link', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ editId: match[1] }),
          });
          if (linkRes.ok) {
            linkedCurrent = true;
          }
        } catch {
          // Non-fatal; user still signed in cleanly
        }
      }

      await refresh();
      if (linkedCurrent) {
        setNotice('Saved this brief to your workspace.');
      }
    } catch {
      setError('Network error while connecting this sync workspace.');
    } finally {
      setIsBusy(false);
    }
  };

  const signOut = async () => {
    setIsBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/workspace/signout', { method: 'POST' });
      if (!response.ok) {
        setError('Unable to sign out right now.');
        return;
      }
      await refresh();
    } catch {
      setError('Network error while signing out.');
    } finally {
      setIsBusy(false);
    }
  };

  const forgetLocalBrief = (id: string) => {
    removeRecentBrief(id);
    setRecentBriefs(getRecentBriefs());
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setIsOpen(true);
          void refresh();
        }}
        className="paper-sheet-shadow-sm paper-strip inline-flex items-center gap-1.5 bg-[#fbf8f1] px-3 py-2 text-xs font-semibold text-[#1e1914] transition hover:bg-white"
      >
        <FolderOpen className="h-3.5 w-3.5 text-[#b44512]" />
        My Briefs
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#1e1914]/35 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="my-briefs-title"
            className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto paper-sheet-shadow"
          >
            <span aria-hidden="true" className="paper-tape absolute -top-2 left-10 z-10 h-4 w-20 -rotate-2" />
            <div className="paper-sheet space-y-4 p-5 sm:p-6">
              <header className="flex items-start justify-between gap-4">
                <div>
                  <h2
                    id="my-briefs-title"
                    className="font-[family-name:var(--font-display)] text-3xl text-[#1e1914]"
                  >
                    My Briefs
                  </h2>
                  <p className="mt-1 text-xs text-[#574e42]">
                    Optional — keeps your briefs synced across phones &amp; laptops. Zero login required to try BriefReady.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close My Briefs"
                  className="rounded-md p-1.5 text-[#574e42] hover:bg-[#f3ece0]"
                >
                  <X className="h-5 w-5" />
                </button>
              </header>

              {signedIn ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#d6cbb8] pb-3">
                    <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900">
                      Synced as {handle}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void refresh()}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#d6cbb8] bg-white px-2.5 py-1.5 text-xs font-medium hover:bg-[#f3ece0] disabled:opacity-50"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Refresh
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void signOut()}
                        className="rounded-md px-2.5 py-1.5 text-xs font-medium text-[#574e42] hover:bg-[#f3ece0] disabled:opacity-50"
                      >
                        Sign out
                      </button>
                    </div>
                  </div>
                  <div>
                    {notice && (
                      <p className="mb-3 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">
                        {notice}
                      </p>
                    )}
                    <h3 className="text-xs font-bold uppercase tracking-wide text-[#574e42]">
                      Synced Briefs
                    </h3>
                    {briefs.length ? (
                      briefs.map((brief) => <BriefRow key={brief.editId} brief={brief} />)
                    ) : (
                      <p className="py-4 text-sm text-[#756b5e]">
                        Your next saved client link will appear here.
                      </p>
                    )}
                  </div>
                  {recentBriefs.length > 0 && (
                    <p className="border-t border-[#e5dccd] pt-3 text-xs text-[#756b5e]">
                      {recentBriefs.length} recent brief{recentBriefs.length === 1 ? '' : 's'} also available in this browser.
                    </p>
                  )}
                </>
              ) : (
                <>
                  <form onSubmit={connect} className="space-y-3">
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-[#1e1914]">
                        Email or username
                      </span>
                      <input
                        required
                        minLength={3}
                        maxLength={100}
                        autoComplete="username"
                        value={inputHandle}
                        onChange={(event) => setInputHandle(event.target.value)}
                        className="w-full rounded-md border border-[#d6cbb8] bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#ff6b1a]/20"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-[#1e1914]">
                        PIN (4–24 characters)
                      </span>
                      <input
                        required
                        minLength={4}
                        maxLength={24}
                        type="password"
                        autoComplete="new-password"
                        value={pin}
                        onChange={(event) => setPin(event.target.value)}
                        className="w-full rounded-md border border-[#d6cbb8] bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#ff6b1a]/20"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={isBusy}
                      className="paper-btn-orange paper-strip inline-flex w-full items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
                    >
                      {isBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                      Connect / Create Sync
                    </button>
                  </form>
                  {recentBriefs.length > 0 && (
                    <div className="border-t border-[#d6cbb8] pt-3">
                      <h3 className="text-xs font-bold uppercase tracking-wide text-[#574e42]">
                        Recent on this browser
                      </h3>
                      {recentBriefs.map((brief) => (
                        <BriefRow
                          key={brief.editId}
                          brief={brief}
                          local
                          onRemove={forgetLocalBrief}
                        />
                      ))}
                    </div>
                  )}
                </>
              )}
              {error && (
                <p role="alert" className="rounded-md bg-rose-100 px-3 py-2 text-xs text-rose-900">
                  {error}
                </p>
              )}
            </div>
          </section>
        </div>,
        document.body
      )}
    </>
  );
}
