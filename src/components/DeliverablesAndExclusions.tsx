'use client';

import { useState } from 'react';
import { Ban, CheckSquare, Plus, Trash2 } from 'lucide-react';
import type { BriefResult } from '@/lib/schema';

interface DeliverablesAndExclusionsProps {
  brief: BriefResult;
  onToggleDeliverable: (id: string) => void;
  onUpdateDeliverable: (id: string, text: string) => void;
  onAddDeliverable: (text: string) => void;
  onDeleteDeliverable: (id: string) => void;
  onUpdateExclusion: (id: string, text: string) => void;
  onAddExclusion: (text: string) => void;
  onDeleteExclusion: (id: string) => void;
  showDeliverables?: boolean;
  showExclusions?: boolean;
}

export function DeliverablesAndExclusions({
  brief,
  onToggleDeliverable,
  onUpdateDeliverable,
  onAddDeliverable,
  onDeleteDeliverable,
  onUpdateExclusion,
  onAddExclusion,
  onDeleteExclusion,
  showDeliverables = true,
  showExclusions = true,
}: DeliverablesAndExclusionsProps) {
  const [newDeliverable, setNewDeliverable] = useState('');
  const [newExclusion, setNewExclusion] = useState('');

  const handleAddDeliverable = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeliverable.trim()) return;
    onAddDeliverable(newDeliverable);
    setNewDeliverable('');
  };

  const handleAddExclusion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExclusion.trim()) return;
    onAddExclusion(newExclusion);
    setNewExclusion('');
  };

  return (
    <div className="space-y-5">
      {showDeliverables && <section
        aria-label="Deliverables Checklist"
        className="paper-sheet p-5"
      >
        <div className="mb-3.5 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <CheckSquare className="h-4 w-4 text-blue-600" />
            Deliverables Checklist
          </h2>
          <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
            {brief.deliverables.length}
          </span>
        </div>

        {brief.deliverables.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-500">
            No deliverables listed yet.
          </p>
        ) : (
          <ul className="space-y-2">
            {brief.deliverables.map((del) => (
              <li
                key={del.id}
                className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50/40 px-3 py-2 transition hover:border-slate-300"
              >
                <input
                  type="checkbox"
                  checked={del.checked}
                  onChange={() => onToggleDeliverable(del.id)}
                  aria-label={`Mark deliverable "${del.text}" complete`}
                  className="h-4 w-4 shrink-0 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                />
                <input
                  type="text"
                  value={del.text}
                  onChange={(e) => onUpdateDeliverable(del.id, e.target.value)}
                  aria-label="Deliverable text"
                  className={`flex-1 rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-sm focus:border-slate-300 focus:bg-white focus:outline-none ${
                    del.checked ? 'text-slate-400 line-through' : 'text-slate-900'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => onDeleteDeliverable(del.id)}
                  aria-label={`Delete deliverable "${del.text}"`}
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <form
          onSubmit={handleAddDeliverable}
          className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row"
        >
          <input
            type="text"
            value={newDeliverable}
            onChange={(e) => setNewDeliverable(e.target.value)}
            placeholder="Add deliverable..."
            className="flex-1 rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
          <button
            type="submit"
            disabled={!newDeliverable.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Add deliverable
          </button>
        </form>
      </section>}

      {/* Not Included (Out of Scope) */}
      {showExclusions && <section
        aria-label="Not Included"
        className="paper-sheet bg-[#f3ece0] p-5"
      >
        <div className="mb-3.5 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Ban className="h-4 w-4 text-rose-600" />
            Not Included (Out of Scope)
          </h2>
          <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
            {brief.notIncluded.length}
          </span>
        </div>

        {brief.notIncluded.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-500">
            No exclusions listed yet.
          </p>
        ) : (
          <ul className="space-y-2">
            {brief.notIncluded.map((ex) => (
              <li
                key={ex.id}
                className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/40 px-3 py-2 transition hover:border-slate-300"
              >
                <input
                  type="text"
                  value={ex.text}
                  onChange={(e) => onUpdateExclusion(ex.id, e.target.value)}
                  aria-label="Exclusion text"
                  className="flex-1 rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-sm text-slate-900 focus:border-slate-300 focus:bg-white focus:outline-none"
                />
                {ex.includedInDefault && (
                  <span className="shrink-0 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs font-medium text-slate-500">
                    Default
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onDeleteExclusion(ex.id)}
                  aria-label={`Delete exclusion "${ex.text}"`}
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <form
          onSubmit={handleAddExclusion}
          className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row"
        >
          <input
            type="text"
            value={newExclusion}
            onChange={(e) => setNewExclusion(e.target.value)}
            placeholder="Add exclusion..."
            className="flex-1 rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
          <button
            type="submit"
            disabled={!newExclusion.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Add exclusion
          </button>
        </form>
      </section>}
    </div>
  );
}
