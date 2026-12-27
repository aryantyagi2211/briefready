'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { buildMarkdownBrief } from '@/lib/formatter';
import {
  clearActiveDraft,
  loadActiveDraft,
  saveActiveDraft,
  saveRecentBrief,
} from '@/lib/localHistory';
import type { SampleRequest } from '@/lib/samples';
import { computeReadiness } from '@/lib/readiness';
import type { VoiceSegment } from '@/lib/voiceNote';
import {
  BriefResultSchema,
  type BriefItem,
  type BriefResult,
  type ClientQuestion,
  type ItemStatus,
  type WorkType,
} from '@/lib/schema';

export type WorkTypeSelection = 'auto' | WorkType;

export interface ActiveQuote {
  startIndex: number;
  endIndex: number;
  label: string;
}

export interface SessionLinks {
  editId: string;
  clientId: string;
  editPath: string;
  clientPath: string;
  expiresAt: string;
}

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function triggerDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

interface ApiErrorPayload {
  error?: string;
  retryAfterSec?: number;
}

export function useBriefWorkspace() {
  const router = useRouter();
  const [requestText, setRequestText] = useState('');
  const [workType, setWorkType] = useState<WorkTypeSelection>('auto');
  const [brief, setBrief] = useState<BriefResult | null>(null);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeQuote, setActiveQuote] = useState<ActiveQuote | null>(null);
  const [sessionLinks, setSessionLinks] = useState<SessionLinks | null>(null);
  const [isCreatingLink, setIsCreatingLink] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [voiceSegments, setVoiceSegments] = useState<VoiceSegment[]>([]);
  const [voiceAudioUrl, setVoiceAudioUrl] = useState<string | null>(null);
  const [voiceSeekRequest, setVoiceSeekRequest] = useState<{
    sec: number;
    seq: number;
  } | null>(null);
  const voiceUrlRef = useRef<string | null>(null);

  const revokeVoiceUrl = useCallback(() => {
    if (voiceUrlRef.current) {
      URL.revokeObjectURL(voiceUrlRef.current);
      voiceUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      revokeVoiceUrl();
    };
  }, [revokeVoiceUrl]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const draft = loadActiveDraft();
      if (draft) {
        setRequestText(draft.requestText);
        setWorkType(draft.workType);
        setBrief(draft.brief);
      }
      setDraftLoaded(true);
    }, 0);
    return () => window.clearTimeout(timeout);
  }, []);

  useEffect(() => {
    if (!draftLoaded) return;
    if (!requestText && !brief && workType === 'auto') {
      clearActiveDraft();
      return;
    }
    saveActiveDraft({ requestText, workType, brief });
  }, [brief, draftLoaded, requestText, workType]);

  const runAnalyzeWithText = useCallback(
    async (inputText: string) => {
      const trimmed = inputText.trim();
      if (trimmed.length < 5) {
        setError('Please enter at least 5 characters describing the client request.');
        return;
      }
      if (trimmed.length > 8000) {
        setError('Request text must be 8,000 characters or fewer.');
        return;
      }

      setIsLoading(true);
      setError(null);
      setActiveQuote(null);
      setSessionLinks(null);
      setLinkError(null);

      try {
        const response = await fetch('/api/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            requestText: trimmed,
            workType,
          }),
        });

        if (!response.ok) {
          let payload: ApiErrorPayload = {};
          try {
            payload = (await response.json()) as ApiErrorPayload;
          } catch {
            // ignore JSON parse failure on error body
          }

          if (response.status === 400) {
            setError(
              payload.error ||
                'Invalid request. Please check your text length (5–8,000 characters) and try again.'
            );
            return;
          }
          if (response.status === 429) {
            const headerRetry = response.headers.get('Retry-After');
            const retrySec =
              payload.retryAfterSec ??
              (headerRetry ? Number.parseInt(headerRetry, 10) : 60);
            setError(
              `Rate limit reached. Please wait ${Number.isFinite(retrySec) ? retrySec : 60} seconds before trying again.`
            );
            return;
          }
          if (response.status === 503) {
            setError(
              payload.error ||
                'AI analysis is unavailable because GEMINI_API_KEY is not configured on the server.'
            );
            return;
          }
          if (response.status === 502) {
            setError(
              payload.error ||
                'The AI service failed to respond properly. Please try again in a moment.'
            );
            return;
          }

          setError(payload.error || 'Something went wrong while analyzing the request.');
          return;
        }

        const rawData: unknown = await response.json();
        const validated = BriefResultSchema.parse(rawData);
        setBrief(validated);
      } catch {
        setError(
          'Could not reach the server. Please check your connection and try again.'
        );
      } finally {
        setIsLoading(false);
      }
    },
    [workType]
  );

  const analyze = useCallback(async () => {
    await runAnalyzeWithText(requestText);
  }, [requestText, runAnalyzeWithText]);

  const analyzeVoiceTranscript = useCallback(
    async (transcript: string, segments: VoiceSegment[], audioFile?: File) => {
      revokeVoiceUrl();
      if (audioFile) {
        const nextUrl = URL.createObjectURL(audioFile);
        voiceUrlRef.current = nextUrl;
        setVoiceAudioUrl(nextUrl);
      } else {
        setVoiceAudioUrl(null);
      }
      setVoiceSegments(segments);
      setRequestText(transcript);
      await runAnalyzeWithText(transcript);
    },
    [revokeVoiceUrl, runAnalyzeWithText]
  );

  const seekVoiceTo = useCallback((sec: number) => {
    setVoiceSeekRequest((prev) => ({ sec: Math.max(0, sec), seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const loadSample = useCallback((sample: SampleRequest) => {
    setRequestText(sample.text);
    setWorkType(sample.workType);
    setError(null);
  }, []);

  const updateItem = useCallback(
    (
      status: ItemStatus,
      id: string,
      patch: Partial<Pick<BriefItem, 'label' | 'note'>>
    ) => {
      const now = new Date().toISOString();
      setBrief((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          [status]: prev[status].map((item) =>
            item.id === id
              ? {
                  ...item,
                  ...patch,
                  source: 'freelancer_edit',
                  updatedAt: now,
                }
              : item
          ),
        };
      });
    },
    []
  );

  const moveItem = useCallback(
    (fromStatus: ItemStatus, toStatus: ItemStatus, id: string) => {
      if (fromStatus === toStatus) return;
      const now = new Date().toISOString();

      setBrief((prev) => {
        if (!prev) return prev;
        const target = prev[fromStatus].find((item) => item.id === id);
        if (!target) return prev;

        const moved: BriefItem = {
          ...target,
          status: toStatus,
          source: 'freelancer_edit',
          updatedAt: now,
        };

        return {
          ...prev,
          [fromStatus]: prev[fromStatus].filter((item) => item.id !== id),
          [toStatus]: [...prev[toStatus], moved],
        };
      });
    },
    []
  );

  const addItem = useCallback(
    (status: ItemStatus, label: string, note = 'To be confirmed') => {
      const trimmedLabel = label.trim();
      if (!trimmedLabel) return;
      const now = new Date().toISOString();

      const newItem: BriefItem = {
        id: makeId(`item-${status}`),
        category: 'other',
        label: trimmedLabel,
        status,
        note: note.trim() || (status === 'missing' ? 'To be confirmed' : ''),
        quote: null,
        source: 'freelancer_edit',
        updatedAt: now,
      };

      setBrief((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          [status]: [...prev[status], newItem],
        };
      });
    },
    []
  );

  const deleteItem = useCallback((status: ItemStatus, id: string) => {
    setBrief((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        [status]: prev[status].filter((item) => item.id !== id),
      };
    });
  }, []);

  const toggleDeliverable = useCallback((id: string) => {
    setBrief((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        deliverables: prev.deliverables.map((d) =>
          d.id === id ? { ...d, checked: !d.checked } : d
        ),
      };
    });
  }, []);

  const updateDeliverable = useCallback((id: string, text: string) => {
    setBrief((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        deliverables: prev.deliverables.map((d) =>
          d.id === id ? { ...d, text, source: 'freelancer_edit' } : d
        ),
      };
    });
  }, []);

  const addDeliverable = useCallback((text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setBrief((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        deliverables: [
          ...prev.deliverables,
          {
            id: makeId('del'),
            text: trimmed,
            checked: false,
            source: 'freelancer_edit',
          },
        ],
      };
    });
  }, []);

  const deleteDeliverable = useCallback((id: string) => {
    setBrief((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        deliverables: prev.deliverables.filter((d) => d.id !== id),
      };
    });
  }, []);

  const updateExclusion = useCallback((id: string, text: string) => {
    setBrief((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        notIncluded: prev.notIncluded.map((ex) =>
          ex.id === id ? { ...ex, text } : ex
        ),
      };
    });
  }, []);

  const addExclusion = useCallback((text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setBrief((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        notIncluded: [
          ...prev.notIncluded,
          {
            id: makeId('excl'),
            text: trimmed,
            includedInDefault: false,
          },
        ],
      };
    });
  }, []);

  const deleteExclusion = useCallback((id: string) => {
    setBrief((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        notIncluded: prev.notIncluded.filter((ex) => ex.id !== id),
      };
    });
  }, []);

  const updateQuestion = useCallback(
    (
      id: string,
      patch: Partial<Pick<ClientQuestion, 'question' | 'priority'>>
    ) => {
      setBrief((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          questions: prev.questions.map((q) =>
            q.id === id ? { ...q, ...patch } : q
          ),
        };
      });
    },
    []
  );

  const addQuestion = useCallback((priority: 1 | 2 | 3, question: string) => {
    const trimmed = question.trim();
    if (!trimmed) return;
    setBrief((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        questions: [
          ...prev.questions,
          {
            id: makeId('q'),
            priority,
            question: trimmed,
          },
        ],
      };
    });
  }, []);

  const deleteQuestion = useCallback((id: string) => {
    setBrief((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        questions: prev.questions.filter((q) => q.id !== id),
      };
    });
  }, []);

  const exportJson = useCallback(() => {
    if (!brief) return;
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      JSON.stringify(brief, null, 2),
      `briefready-${brief.workType}-${stamp}.json`,
      'application/json'
    );
  }, [brief]);

  const importJson = useCallback(async (file: File) => {
    setError(null);
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const validated = BriefResultSchema.parse(parsed);
      setBrief(validated);
      setRequestText(validated.originalRequest);
      setWorkType(validated.workType);
      setActiveQuote(null);
      setSessionLinks(null);
      setLinkError(null);
    } catch {
      setError(
        'Invalid BriefReady JSON file. Please select a valid exported brief (.json).'
      );
    }
  }, []);

  const downloadMarkdown = useCallback(() => {
    if (!brief) return;
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      buildMarkdownBrief(brief),
      `briefready-${brief.workType}-${stamp}.md`,
      'text/markdown;charset=utf-8'
    );
  }, [brief]);

  const createClientLink = useCallback(async () => {
    if (!brief) return;
    setIsCreatingLink(true);
    setLinkError(null);

    try {
      const response = await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brief }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as ApiErrorPayload;
        setLinkError(
          body.error || 'Could not create client link. Please try again.'
        );
        return;
      }

      const data = (await response.json()) as Partial<SessionLinks>;
      if (
        !data.editId ||
        !data.clientId ||
        !data.editPath ||
        !data.clientPath ||
        !data.expiresAt
      ) {
        setLinkError('Unexpected response while creating client link.');
        return;
      }

      const links: SessionLinks = {
        editId: data.editId,
        clientId: data.clientId,
        editPath: data.editPath,
        clientPath: data.clientPath,
        expiresAt: data.expiresAt,
      };
      setSessionLinks(links);
      const readiness = computeReadiness(brief);
      saveRecentBrief({
        editId: links.editId,
        clientId: links.clientId,
        title:
          brief.originalRequest.trim().split(/\r?\n/, 1)[0]?.slice(0, 100) ||
          'Untitled brief',
        workType: brief.workType,
        readinessScore: readiness.score,
        readinessStatus: readiness.status,
        confirmedCount: readiness.confirmedCount,
        unclearCount: readiness.unclearCount,
        missingCount: readiness.missingCount,
        clientConfirmedAt: null,
        updatedAt: new Date().toISOString(),
      });
      clearActiveDraft();
      router.push(`/b/${data.editId}`);
    } catch {
      setLinkError('Network error while creating client link.');
    } finally {
      setIsCreatingLink(false);
    }
  }, [brief, router]);

  const resetWorkspace = useCallback(() => {
    setBrief(null);
    setRequestText('');
    setWorkType('auto');
    setError(null);
    setActiveQuote(null);
    setSessionLinks(null);
    setLinkError(null);
    setVoiceSegments([]);
    setVoiceAudioUrl(null);
    setVoiceSeekRequest(null);
    revokeVoiceUrl();
    clearActiveDraft();
  }, [revokeVoiceUrl]);

  return {
    requestText,
    setRequestText,
    workType,
    setWorkType,
    brief,
    setBrief,
    isLoading,
    error,
    setError,
    activeQuote,
    setActiveQuote,
    sessionLinks,
    isCreatingLink,
    linkError,
    createClientLink,
    analyze,
    analyzeVoiceTranscript,
    voiceSegments,
    voiceAudioUrl,
    voiceSeekRequest,
    seekVoiceTo,
    loadSample,
    updateItem,
    moveItem,
    addItem,
    deleteItem,
    toggleDeliverable,
    updateDeliverable,
    addDeliverable,
    deleteDeliverable,
    updateExclusion,
    addExclusion,
    deleteExclusion,
    updateQuestion,
    addQuestion,
    deleteQuestion,
    exportJson,
    importJson,
    downloadMarkdown,
    resetWorkspace,
  };
}
