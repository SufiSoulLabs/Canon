import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Download,
  Loader2,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  PaceConfig,
  ProfessionRoadmap,
  RoadmapOutline,
  formatPhaseNum,
} from '../types/roadmap';
import { runRoadmapJob } from '../utils/roadmapJobs';

interface ProfessionStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  allRoadmaps: ProfessionRoadmap[];
  activeRoadmapId: string | null;
  pace: PaceConfig;
  onSelectProfession: (roadmapId: string) => void;
  onCreatedCustomRoadmap: (roadmap: ProfessionRoadmap, usedFallback?: boolean) => void;
  onDeleteCustomProfession: (roadmapId: string) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onResetProfessionProgress: () => void;
}

const EXAMPLE_PROFESSIONS = [
  'Cybersecurity Architect',
  'Robotics Engineer',
  'Quantitative Researcher',
  'Technical Product Manager',
  'Data Engineer',
  'Game Systems Programmer',
];

const EXPAND_STEPS = [
  'Curriculum outline & project spine locked',
  'Expanding concrete topics, canonical resources & projects',
  'Live-verifying reference URLs & auditing coherence',
];

export function ProfessionStudioModal({
  isOpen,
  onClose,
  allRoadmaps,
  activeRoadmapId,
  pace,
  onSelectProfession,
  onCreatedCustomRoadmap,
  onDeleteCustomProfession,
  onExportBackup,
  onImportBackup,
  onResetProfessionProgress,
}: ProfessionStudioModalProps) {
  const [professionInput, setProfessionInput] = useState('');
  const [outline, setOutline] = useState<RoadmapOutline | null>(null);
  const [revisionNote, setRevisionNote] = useState('');
  const [phaseState, setPhaseState] = useState<'idle' | 'drafting' | 'revising' | 'expanding'>(
    'idle'
  );
  const [expandStep, setExpandStep] = useState(1);
  const [outlineUsedFallback, setOutlineUsedFallback] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isBusy = phaseState !== 'idle';

  useEffect(() => {
    if (phaseState !== 'expanding') {
      setExpandStep(1);
      return;
    }
    const timer = window.setTimeout(() => setExpandStep(2), 5500);
    return () => window.clearTimeout(timer);
  }, [phaseState]);

  useEffect(() => {
    if (!isOpen) {
      if (!isBusy) {
        setOutline(null);
        setRevisionNote('');
        setErrorMsg(null);
      }
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isBusy) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isBusy, onClose]);

  if (!isOpen) return null;

  const activeRoadmap = allRoadmaps.find((r) => r.id === activeRoadmapId) || null;

  const handleDraftOutline = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = professionInput.trim();
    if (cleaned.length < 2) {
      setErrorMsg('Enter a target profession (at least 2 characters).');
      return;
    }

    setErrorMsg(null);
    setPhaseState('drafting');

    try {
      const data = await runRoadmapJob({
        kind: 'outline',
        profession: cleaned,
      });
      if (!data?.outline) {
        throw new Error('Could not draft outline. Please try again.');
      }
      setOutline(data.outline);
      setOutlineUsedFallback(Boolean(data.usedFallback));
      setRevisionNote('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unexpected error while drafting outline.');
    } finally {
      setPhaseState('idle');
    }
  };

  const handleReviseOutline = async (e: FormEvent) => {
    e.preventDefault();
    if (!outline || !revisionNote.trim()) return;

    setErrorMsg(null);
    setPhaseState('revising');

    try {
      const data = await runRoadmapJob({
        kind: 'outline',
        profession: outline.title,
        previousOutline: outline,
        revisionNote: revisionNote.trim(),
      });
      if (!data?.outline) {
        throw new Error('Could not revise outline. Please try again.');
      }
      setOutline(data.outline);
      setOutlineUsedFallback(Boolean(data.usedFallback));
      setRevisionNote('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unexpected error while revising outline.');
    } finally {
      setPhaseState('idle');
    }
  };

  const handleExpandRoadmap = async () => {
    if (!outline) return;
    setErrorMsg(null);
    setPhaseState('expanding');

    try {
      const data = await runRoadmapJob({
        kind: 'expand',
        outline,
      });
      if (!data?.roadmap) {
        throw new Error('Could not expand roadmap. Please try again.');
      }
      onCreatedCustomRoadmap(
        data.roadmap,
        Boolean(outlineUsedFallback || data.usedFallback)
      );
      setOutline(null);
      setOutlineUsedFallback(false);
      setProfessionInput('');
      setRevisionNote('');
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unexpected error while building blueprint.');
    } finally {
      setPhaseState('idle');
    }
  };

  const totalOutlineHours = outline
    ? outline.phases.reduce((acc, p) => acc + p.baselineHours, 0)
    : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="profession-studio-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-ink/40 backdrop-blur-[2px]"
      onClick={() => {
        if (!isBusy) onClose();
      }}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white border border-hairline rounded-md shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-5 border-b border-hairline flex items-start justify-between gap-4">
          <div>
            <p className="text-xs text-ink-muted">Blueprints</p>
            <h2
              id="profession-studio-title"
              className="mt-1 font-serif text-2xl font-normal text-ink"
            >
              Create or Switch Mastery Roadmap
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            aria-label="Close Blueprints"
            className="p-2 text-ink-muted hover:text-ink disabled:opacity-40 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-8">
          {/* 2-Step Generator Section */}
          {!outline ? (
            <form onSubmit={handleDraftOutline} className="space-y-4">
              <div>
                <label
                  htmlFor="target-profession-input"
                  className="block text-sm font-semibold text-ink mb-1.5"
                >
                  New Mastery Roadmap
                </label>
                <input
                  id="target-profession-input"
                  type="text"
                  autoFocus
                  value={professionInput}
                  onChange={(e) => setProfessionInput(e.target.value)}
                  disabled={isBusy}
                  placeholder="e.g., Cybersecurity Architect, Robotics Engineer, Quantitative Analyst..."
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-hairline-strong rounded-md text-ink placeholder:text-ink-muted focus:border-lapis focus:outline-none disabled:bg-surface"
                />
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                <span className="text-ink-muted">Try:</span>
                {EXAMPLE_PROFESSIONS.map((example) => (
                  <button
                    key={example}
                    type="button"
                    disabled={isBusy}
                    onClick={() => setProfessionInput(example)}
                    className="text-lapis hover:underline disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {example}
                  </button>
                ))}
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="p-3.5 bg-red-50 border border-red-200 rounded-md flex items-start gap-2.5 text-xs sm:text-sm text-red-900"
                >
                  <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {phaseState === 'drafting' ? (
                <div className="p-4 bg-surface border border-hairline rounded-md flex items-center gap-2.5 text-sm font-medium text-lapis">
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>Drafting outline for {professionInput.trim()}...</span>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-4 pt-1">
                  <span className="text-xs text-ink-muted font-mono tabular-nums">
                    Pace: {pace.hoursPerDay} hrs/day · {pace.daysPerWeek}d/wk
                  </span>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-lapis hover:bg-lapis-hover rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Draft Outline</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </form>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-mono tabular-nums text-lapis">
                    Review Outline · {outline.phases.length} phases · ~
                    {totalOutlineHours.toLocaleString()} hrs
                  </p>
                  <h3 className="mt-0.5 font-serif text-xl font-normal text-ink">
                    {outline.title}
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    setOutline(null);
                    setOutlineUsedFallback(false);
                    setErrorMsg(null);
                  }}
                  className="inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink disabled:opacity-40 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Start over</span>
                </button>
              </div>

              {outlineUsedFallback && (
                <div
                  role="note"
                  className="px-3 py-2 bg-amber-50/70 border border-amber-200 rounded-md text-xs text-amber-950 leading-relaxed"
                >
                  Primary model hit API quota — drafted with the lighter fallback model (<span className="font-mono">gemini-3.5-flash-lite</span>).
                </div>
              )}

              <ol className="divide-y divide-hairline border border-hairline rounded-md bg-surface px-4 max-h-60 overflow-y-auto">
                {outline.phases.map((phase) => {
                  const prereqText =
                    phase.prerequisitePhaseNumbers.length > 0
                      ? `After ${phase.prerequisitePhaseNumbers.map(formatPhaseNum).join(', ')}`
                      : 'Entry';
                  const isJobReadyBoundary =
                    outline.jobReadyAfterPhase &&
                    outline.jobReadyAfterPhase < outline.phases.length &&
                    phase.phaseNumber === outline.jobReadyAfterPhase;
                  return (
                    <li key={phase.phaseNumber} className="py-3 space-y-1">
                      <div className="flex items-baseline justify-between gap-2 text-xs sm:text-sm">
                        <span className="font-semibold text-ink">
                          <span className="font-mono tabular-nums font-normal text-ink-muted mr-1.5">
                            {formatPhaseNum(phase.phaseNumber)}.
                          </span>
                          {phase.title}
                        </span>
                        <span className="font-mono tabular-nums text-xs text-ink-muted shrink-0">
                          {prereqText} · ~{phase.baselineHours}h
                        </span>
                      </div>
                      <p className="text-xs text-ink-secondary">
                        {phase.plannedModules.map((m) => m.title).join(' · ')}
                      </p>
                      {isJobReadyBoundary && (
                        <p className="pt-1 text-[11px] font-mono text-forest font-medium">
                          ↑ Job-Ready Core Milestone · Senior Mastery next
                        </p>
                      )}
                    </li>
                  );
                })}
              </ol>

              {phaseState !== 'expanding' && (
                <form onSubmit={handleReviseOutline} className="space-y-1.5">
                  <label
                    htmlFor="modal-outline-revision"
                    className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-ink-muted" />
                    <span>Optional tweak before expanding</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="modal-outline-revision"
                      type="text"
                      value={revisionNote}
                      onChange={(e) => setRevisionNote(e.target.value)}
                      disabled={isBusy}
                      placeholder="e.g., Skip basics, go deeper on Kubernetes & telemetry..."
                      className="flex-1 px-3 py-2 text-xs sm:text-sm bg-white border border-hairline rounded-md text-ink placeholder:text-ink-muted focus:border-lapis focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={isBusy || !revisionNote.trim()}
                      className="px-3.5 py-2 text-xs font-medium text-ink bg-white border border-hairline-strong hover:border-lapis hover:text-lapis disabled:opacity-40 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {phaseState === 'revising' ? 'Revising...' : 'Revise'}
                    </button>
                  </div>
                </form>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 bg-red-50 border border-red-200 rounded-md flex items-start gap-2 text-xs text-red-900"
                >
                  <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {phaseState === 'expanding' ? (
                <div className="p-4 bg-surface border border-hairline rounded-md space-y-2">
                  <p className="text-xs font-medium text-lapis">
                    Expanding full roadmap for {outline.title}...
                  </p>
                  <ol className="space-y-1.5 text-xs">
                    {EXPAND_STEPS.map((label, idx) => {
                      const done = idx < expandStep;
                      const active = idx === expandStep;
                      return (
                        <li
                          key={label}
                          className={`flex items-center gap-2 ${
                            done
                              ? 'text-forest'
                              : active
                                ? 'text-ink font-medium'
                                : 'text-ink-muted'
                          }`}
                        >
                          {done ? (
                            <Check className="w-3.5 h-3.5 text-forest shrink-0" />
                          ) : active ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-lapis shrink-0" />
                          ) : (
                            <span className="w-3.5 text-center font-mono">·</span>
                          )}
                          <span>{label}</span>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              ) : (
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleExpandRoadmap()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-lapis hover:bg-lapis-hover disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Build Full Roadmap</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Saved Blueprints */}
          {allRoadmaps.length > 0 && (
            <div className="pt-6 border-t border-hairline">
              <div className="flex items-baseline justify-between gap-2 mb-3">
                <h3 className="font-serif text-lg font-normal text-ink">
                  Saved Blueprints
                </h3>
                <span className="text-xs font-mono tabular-nums text-ink-muted">
                  {allRoadmaps.length} saved
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {allRoadmaps.map((rm) => {
                  const isActive = rm.id === activeRoadmapId;
                  return (
                    <div
                      key={rm.id}
                      className={`p-3.5 rounded-md border transition-colors ${
                        isActive
                          ? 'bg-lapis-tint border-lapis'
                          : 'bg-white border-hairline hover:border-hairline-strong'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            onSelectProfession(rm.id);
                            onClose();
                          }}
                          className="text-left min-w-0 flex-1 cursor-pointer disabled:opacity-50"
                        >
                          <p
                            className={`text-sm font-semibold truncate ${
                              isActive ? 'text-lapis' : 'text-ink'
                            }`}
                          >
                            {rm.title}
                          </p>
                          <p className="mt-1 text-xs text-ink-muted">
                            {rm.domain} ·{' '}
                            <span className="font-mono tabular-nums">
                              {rm.baselineHours} hrs
                            </span>
                          </p>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          aria-label={`Remove ${rm.title} blueprint`}
                          onClick={() => onDeleteCustomProfession(rm.id)}
                          className="p-1.5 text-ink-muted hover:text-red-700 transition-colors shrink-0 cursor-pointer disabled:opacity-40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Data Portability & Progress Reset (instant + undoable via toast) */}
          <div className="pt-6 border-t border-hairline flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={onExportBackup}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-ink bg-surface border border-hairline hover:border-hairline-strong rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export JSON</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-ink bg-surface border border-hairline hover:border-hairline-strong rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import JSON</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    onImportBackup(file);
                    e.target.value = '';
                    onClose();
                  }
                }}
              />
            </div>

            {activeRoadmap && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  onResetProfessionProgress();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-ink-secondary hover:text-red-700 border border-hairline rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Progress</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
