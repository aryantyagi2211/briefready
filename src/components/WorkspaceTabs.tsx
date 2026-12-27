'use client';

export type WorkspaceTab = 'review' | 'questions' | 'reply' | 'scope';

const TABS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: 'review', label: '1. Brief Review' },
  { id: 'questions', label: '2. Client Questions' },
  { id: 'reply', label: '3. Paste Client Reply' },
  { id: 'scope', label: '4. Scope Guard' },
];

export function WorkspaceTabs({
  value,
  onChange,
}: {
  value: WorkspaceTab;
  onChange: (tab: WorkspaceTab) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Brief workspace"
      className="flex flex-nowrap items-end gap-1 overflow-x-auto border-b border-[#8c7f6a] px-2 sm:flex-wrap sm:overflow-visible"
    >
      {TABS.map((tab) => (
        <button
          key={tab.id}
          id={`workspace-tab-${tab.id}`}
          type="button"
          role="tab"
          aria-selected={value === tab.id}
          aria-controls={`workspace-panel-${tab.id}`}
          onClick={() => onChange(tab.id)}
          className={`-mb-px min-h-11 shrink-0 rounded-t-md border px-3 py-2 text-xs font-semibold transition sm:px-4 ${
            value === tab.id
              ? 'border-[#8c7f6a] border-b-[#fbf8f1] bg-[#fbf8f1] text-[#1e1914] shadow-[0_-2px_6px_rgba(30,25,20,0.06)]'
              : 'border-[#d6cbb8] bg-[#efe4ce] text-[#574e42] hover:bg-[#f3ece0]'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
