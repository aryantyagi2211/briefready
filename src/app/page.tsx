'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  Download,
  FileJson,
  Link2,
  Loader2,
  Mic,
  RotateCcw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { BriefBuckets } from '@/components/BriefBuckets';
import { DeliverablesAndExclusions } from '@/components/DeliverablesAndExclusions';
import { IntakePanel } from '@/components/IntakePanel';
import { MyBriefsDrawer } from '@/components/MyBriefsDrawer';
import { QuestionsAndExportBar } from '@/components/QuestionsAndExportBar';
import { MergeReplyPanel } from '@/components/MergeReplyPanel';
import { ReadinessBar } from '@/components/ReadinessBar';
import { ScopeGuardPanel } from '@/components/ScopeGuardPanel';
import { SourceRequestPanel } from '@/components/SourceRequestPanel';
import { WorkspaceTabs, type WorkspaceTab } from '@/components/WorkspaceTabs';
import { useBriefWorkspace } from '@/hooks/useBriefWorkspace';

export default function HomePage() {
  const workspace = useBriefWorkspace();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('review');

  useEffect(() => {
    const req = workspace.voiceSeekRequest;
    const el = voiceAudioRef.current;
    if (!req || !el) return;
    el.currentTime = req.sec;
    void el.play().catch(() => {
      // ignore autoplay block
    });
  }, [workspace.voiceSeekRequest]);
  const resetWorkspace = () => {
    workspace.resetWorkspace();
    setActiveTab('review');
  };

  return (
    <div className="paper-canvas flex min-h-screen flex-col text-[#1e1914]">
      {/* Hidden JSON import input shared by intake header */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            workspace.importJson(file);
          }
          e.target.value = '';
        }}
      />

      {!workspace.brief ? (
        <header className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 sm:gap-3 sm:px-6 sm:py-3">
          <div className="paper-sheet-shadow-sm -rotate-1">
            <div className="paper-strip inline-flex items-center gap-2 bg-[#fbf8f1] px-4 py-2">
              <ShieldCheck className="h-5 w-5 text-[#ff6b1a]" />
              <h1 className="font-[family-name:var(--font-display)] text-2xl tracking-tight text-[#1e1914]">
                BriefReady
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <MyBriefsDrawer />
            <Link
              href="/guide"
              target="_blank"
              rel="noopener noreferrer"
              className="paper-sheet-shadow-sm paper-strip inline-flex min-h-11 items-center gap-1.5 bg-[#fbf8f1] px-3.5 py-2 text-xs font-semibold text-[#1e1914] transition hover:bg-white sm:min-h-10"
            >
              <BookOpen className="h-3.5 w-3.5 text-[#ff6b1a]" />
              Guide
            </Link>
            <span className="paper-sheet-shadow-sm rotate-1">
              <span className="paper-strip inline-flex items-center gap-1.5 bg-emerald-100 px-3 py-1.5 text-xs font-semibold text-emerald-900">
                <ShieldCheck className="h-4 w-4" />
                Zero Login
              </span>
            </span>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={workspace.isLoading}
              className="paper-sheet-shadow-sm paper-strip inline-flex min-h-10 items-center gap-1.5 bg-[#fbf8f1] px-3.5 py-2 text-xs font-medium text-[#1e1914] transition hover:bg-white disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              Import JSON
            </button>
          </div>
        </header>
      ) : (
        <header className="sticky top-0 z-20 mx-auto w-full max-w-7xl px-4 py-3 sm:px-6">
          <div className="paper-sheet-shadow-sm">
          <div className="paper-sheet flex flex-wrap items-center justify-between gap-2.5 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <ShieldCheck className="h-5 w-5 text-[#ff6b1a]" />
              <h1 className="font-[family-name:var(--font-display)] text-2xl text-[#1e1914]">
                BriefReady
              </h1>
              <span className="rounded-full bg-[#f3ece0] px-2.5 py-1 font-mono text-xs font-medium text-[#574e42]">
                {workspace.brief.workType.replace('_', ' / ')}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <MyBriefsDrawer />
              <Link
                href="/guide"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-[#d6cbb8] bg-white px-3 py-2 text-xs font-medium text-[#1e1914] transition hover:bg-[#f3ece0] sm:min-h-10"
              >
                <BookOpen className="h-3.5 w-3.5 text-[#ff6b1a]" />
                Guide
              </Link>
              <button
                type="button"
                onClick={resetWorkspace}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[#d6cbb8] bg-white px-3 py-2 text-xs font-medium text-[#1e1914] transition hover:bg-[#f3ece0]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                New
              </button>
              <button
                type="button"
                onClick={workspace.exportJson}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[#d6cbb8] bg-white px-3 py-2 text-xs font-medium text-[#1e1914] transition hover:bg-[#f3ece0]"
              >
                <FileJson className="h-3.5 w-3.5" />
                Export .json
              </button>
              <button
                type="button"
                onClick={workspace.downloadMarkdown}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[#d6cbb8] bg-white px-3 py-2 text-xs font-medium text-[#1e1914] transition hover:bg-[#f3ece0]"
              >
                <Download className="h-3.5 w-3.5" />
                Download .md
              </button>
              <button
                type="button"
                disabled={workspace.isCreatingLink}
                onClick={workspace.createClientLink}
                className="paper-btn-orange paper-strip inline-flex min-h-10 items-center gap-1.5 px-3.5 py-2 text-xs font-semibold disabled:opacity-50"
              >
                {workspace.isCreatingLink ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Link2 className="h-3.5 w-3.5" />
                )}
                Create Client Link
              </button>
            </div>
          </div>
          </div>
        </header>
      )}

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-2 sm:px-6 sm:py-3">
        {!workspace.brief ? (
          <IntakePanel
            requestText={workspace.requestText}
            onRequestTextChange={workspace.setRequestText}
            workType={workspace.workType}
            onWorkTypeChange={workspace.setWorkType}
            isLoading={workspace.isLoading}
            error={workspace.error}
            onAnalyze={workspace.analyze}
            onAnalyzeVoiceTranscript={workspace.analyzeVoiceTranscript}
            onLoadSample={workspace.loadSample}
          />
        ) : (
          <div className="space-y-4">
            <ReadinessBar brief={workspace.brief} />
            <WorkspaceTabs value={activeTab} onChange={setActiveTab} />
            {activeTab === 'review' && (
              <div
                role="tabpanel"
                id="workspace-panel-review"
                aria-labelledby="workspace-tab-review"
                className="grid grid-cols-1 items-start gap-6 pt-3 lg:grid-cols-12"
              >
                <div className="paper-sticky-stack space-y-5 lg:col-span-5">
                  {workspace.voiceAudioUrl && (
                    <section
                      aria-label="Voice note playback"
                      className="paper-sheet paper-sheet-shadow-sm space-y-2 p-4"
                    >
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#1e1914]">
                        <Mic className="h-4 w-4 text-[#ff6b1a]" />
                        Voice Note Audio (local playback only)
                      </div>
                      <audio
                        ref={voiceAudioRef}
                        controls
                        src={workspace.voiceAudioUrl}
                        preload="metadata"
                        className="w-full"
                      />
                    </section>
                  )}
                  <SourceRequestPanel
                    brief={workspace.brief}
                    activeQuote={workspace.activeQuote}
                    onClearActiveQuote={() => workspace.setActiveQuote(null)}
                    sticky={false}
                  />
                  <QuestionsAndExportBar
                    brief={workspace.brief}
                    onUpdateQuestion={workspace.updateQuestion}
                    onAddQuestion={workspace.addQuestion}
                    onDeleteQuestion={workspace.deleteQuestion}
                    onDownloadMarkdown={workspace.downloadMarkdown}
                    onExportJson={workspace.exportJson}
                    onNewRequest={resetWorkspace}
                    onCreateClientLink={workspace.createClientLink}
                    isCreatingLink={workspace.isCreatingLink}
                    sessionLinks={workspace.sessionLinks}
                    linkError={workspace.linkError}
                    showQuestions={false}
                    showSecondaryActions={false}
                  />
                </div>
                <div className="space-y-5 lg:col-span-7">
                  <BriefBuckets
                    brief={workspace.brief}
                    onUpdateItem={workspace.updateItem}
                    onMoveItem={workspace.moveItem}
                    onAddItem={workspace.addItem}
                    onDeleteItem={workspace.deleteItem}
                    onSelectQuote={workspace.setActiveQuote}
                    voiceSegments={workspace.voiceSegments}
                    onSeekAudio={workspace.seekVoiceTo}
                  />
                  <DeliverablesAndExclusions
                    brief={workspace.brief}
                    onToggleDeliverable={workspace.toggleDeliverable}
                    onUpdateDeliverable={workspace.updateDeliverable}
                    onAddDeliverable={workspace.addDeliverable}
                    onDeleteDeliverable={workspace.deleteDeliverable}
                    onUpdateExclusion={workspace.updateExclusion}
                    onAddExclusion={workspace.addExclusion}
                    onDeleteExclusion={workspace.deleteExclusion}
                  />
                  <QuestionsAndExportBar
                    brief={workspace.brief}
                    onUpdateQuestion={workspace.updateQuestion}
                    onAddQuestion={workspace.addQuestion}
                    onDeleteQuestion={workspace.deleteQuestion}
                    onDownloadMarkdown={workspace.downloadMarkdown}
                    onExportJson={workspace.exportJson}
                    onNewRequest={resetWorkspace}
                    onCreateClientLink={workspace.createClientLink}
                    isCreatingLink={workspace.isCreatingLink}
                    sessionLinks={workspace.sessionLinks}
                    linkError={workspace.linkError}
                    showExport={false}
                  />
                </div>
              </div>
            )}
            {activeTab === 'reply' && (
              <div
                role="tabpanel"
                id="workspace-panel-reply"
                aria-labelledby="workspace-tab-reply"
                className="pt-3"
              >
                <MergeReplyPanel
                  brief={workspace.brief}
                  onBriefChange={(brief) => {
                    workspace.setBrief(brief);
                    workspace.setActiveQuote(null);
                  }}
                  onJumpToReview={() => setActiveTab('review')}
                />
              </div>
            )}
            {activeTab === 'scope' && (
              <div
                role="tabpanel"
                id="workspace-panel-scope"
                aria-labelledby="workspace-tab-scope"
                className="pt-3"
              >
                <ScopeGuardPanel brief={workspace.brief} />
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 py-4 text-center text-xs text-[#574e42] sm:px-6">
        <span>
          BriefReady creates a working project record, not a legal contract. Every
          unknown is marked &lsquo;To be confirmed&rsquo;.
        </span>
        <a
          href="/briefready-extension.zip"
          download="briefready-extension.zip"
          className="font-semibold text-[#1e1914] underline decoration-[#d6cbb8] underline-offset-2 transition hover:decoration-[#ff6b1a]"
        >
          Chrome Extension
        </a>
      </footer>
    </div>
  );
}
