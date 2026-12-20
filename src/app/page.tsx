'use client';

import { useRef } from 'react';
import {
  Download,
  FileJson,
  Link2,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { BriefBuckets } from '@/components/BriefBuckets';
import { DeliverablesAndExclusions } from '@/components/DeliverablesAndExclusions';
import { IntakePanel } from '@/components/IntakePanel';
import { QuestionsAndExportBar } from '@/components/QuestionsAndExportBar';
import { SourceRequestPanel } from '@/components/SourceRequestPanel';
import { useBriefWorkspace } from '@/hooks/useBriefWorkspace';

export default function HomePage() {
  const workspace = useBriefWorkspace();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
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
        <header className="border-b border-slate-200 bg-white/90 backdrop-blur">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900">
                BriefReady
              </h1>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                Quote-Verified • Zero Login
              </span>
            </div>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={workspace.isLoading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              Import JSON
            </button>
          </div>
        </header>
      ) : (
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5 px-4 py-3 sm:px-6">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <h1 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                BriefReady
              </h1>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-xs font-medium text-slate-700">
                {workspace.brief.workType.replace('_', ' / ')}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={workspace.resetWorkspace}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                New Request
              </button>
              <button
                type="button"
                onClick={workspace.exportJson}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
              >
                <FileJson className="h-3.5 w-3.5" />
                Export .json
              </button>
              <button
                type="button"
                onClick={workspace.downloadMarkdown}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Download .md
              </button>
              <button
                type="button"
                disabled={workspace.isCreatingLink}
                onClick={workspace.createClientLink}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-50"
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
        </header>
      )}

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-7 sm:px-6">
        {!workspace.brief ? (
          <IntakePanel
            requestText={workspace.requestText}
            onRequestTextChange={workspace.setRequestText}
            workType={workspace.workType}
            onWorkTypeChange={workspace.setWorkType}
            isLoading={workspace.isLoading}
            error={workspace.error}
            onAnalyze={workspace.analyze}
            onLoadSample={workspace.loadSample}
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[2fr_3fr] lg:items-start">
            <div>
              <SourceRequestPanel
                brief={workspace.brief}
                activeQuote={workspace.activeQuote}
                onClearActiveQuote={() => workspace.setActiveQuote(null)}
              />
            </div>

            <div className="space-y-5">
              <BriefBuckets
                brief={workspace.brief}
                onUpdateItem={workspace.updateItem}
                onMoveItem={workspace.moveItem}
                onAddItem={workspace.addItem}
                onDeleteItem={workspace.deleteItem}
                onSelectQuote={workspace.setActiveQuote}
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
                onNewRequest={workspace.resetWorkspace}
                onCreateClientLink={workspace.createClientLink}
                isCreatingLink={workspace.isCreatingLink}
                sessionLinks={workspace.sessionLinks}
                linkError={workspace.linkError}
              />
            </div>
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-4 text-center text-xs text-slate-500 sm:px-6">
          BriefReady creates a working project record, not a legal contract. Every
          unknown is marked &lsquo;To be confirmed&rsquo;.
        </div>
      </footer>
    </div>
  );
}
