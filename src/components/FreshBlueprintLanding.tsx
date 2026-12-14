import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Loader2,
  RotateCcw,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import {
  ProfessionRoadmap,
  RoadmapOutline,
  formatPhaseNum,
} from '../types/roadmap';
import { runRoadmapJob } from '../utils/roadmapJobs';

interface FreshBlueprintLandingProps {
  onCreatedCustomRoadmap: (roadmap: ProfessionRoadmap, usedFallback?: boolean) => void;
  onImportBackup: (file: File) => void;
}

const INSPIRATION_PROMPTS = [
  'Full-Stack Software Engineer',
  'AI & Machine Learning Engineer',
  'Product Designer',
  'Systems & Backend Engineer',
  'Cybersecurity Architect',
  'Data Engineer',
];

const EXPAND_STEPS = [
  'Curriculum outline & project spine locked',
  'Expanding concrete topics, canonical resources & projects',
  'Live-verifying reference URLs & auditing coherence',
];

export function FreshBlueprintLanding({
  onCreatedCustomRoadmap,
  onImportBackup,
}: FreshBlueprintLandingProps) {
  const [professionInput, setProfessionInput] = useState('');
  const [outline, setOutline] = useState<RoadmapOutline | null>(null);
  const [revisionNote, setRevisionNote] = useState('');
  const [phaseState, setPhaseState] = useState<'idle' | 'drafting' | 'revising' | 'expanding'>(
    'idle'
  );
  const [expandStep, setExpandStep] = useState(1);
  const [liveStageLabel, setLiveStageLabel] = useState<string>('');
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
      const data = await runRoadmapJob(
        {
          kind: 'outline',
          profession: cleaned,
        },
        setLiveStageLabel
      );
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
      setLiveStageLabel('');
    }
  };

  const handleReviseOutline = async (e: FormEvent) => {
    e.preventDefault();
    if (!outline || !revisionNote.trim()) return;

    setErrorMsg(null);
    setPhaseState('revising');

    try {
      const data = await runRoadmapJob(
        {
          kind: 'outline',
          profession: outline.title,
          previousOutline: outline,
          revisionNote: revisionNote.trim(),
        },
        setLiveStageLabel
      );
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
      setLiveStageLabel('');
    }
  };

  const handleExpandRoadmap = async () => {
    if (!outline) return;
    setErrorMsg(null);
    setPhaseState('expanding');
    setLiveStageLabel('Expanding Phases 1–2 with intuition checks & canonical sources...');

    try {
      const data = await runRoadmapJob(
        {
          kind: 'expand',
          outline,
        },
        (label) => {
          setLiveStageLabel(label);
          if (/verifying|auditing|refining/i.test(label)) {
            setExpandStep(2);
          }
        }
      );
      if (!data?.roadmap) {
        throw new Error('Could not build full roadmap. Please try again.');
      }
      onCreatedCustomRoadmap(
        data.roadmap,
        Boolean(outlineUsedFallback || data.usedFallback)
      );
      setOutline(null);
      setOutlineUsedFallback(false);
      setProfessionInput('');
      setRevisionNote('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unexpected error while expanding roadmap.');
    } finally {
      setPhaseState('idle');
      setLiveStageLabel('');
    }
  };

  const totalOutlineHours = outline
    ? outline.phases.reduce((acc, p) => acc + p.baselineHours, 0)
    : 0;

  return (
    <div className="max-w-3xl mx-auto px-5 sm:px-8 py-14 sm:py-20 space-y-10">
      {/* Editorial Hero */}
      <div className="space-y-3.5">
        <p className="text-xs font-mono text-lapis font-medium">
          Canonical Mastery Roadmaps
        </p>
        <h1 className="font-serif text-[clamp(2.1rem,4vw,3.15rem)] leading-[1.1] font-normal tracking-tight text-ink">
          Master Any Profession with a Rigorous Syllabus
        </h1>
        <p className="text-base sm:text-[17px] leading-relaxed text-ink-secondary max-w-2xl">
          Draft a prerequisite-ordered curriculum outline first, refine it if needed, then expand into concrete topics, live-verified primary resources, realistic projects, and capability checks.
        </p>
      </div>

      {/* Step 1: Profession Input OR Step 2: Interactive Outline Review */}
      {!outline ? (
        <form
          onSubmit={handleDraftOutline}
          className="bg-surface border border-hairline rounded-md p-6 sm:p-8 space-y-6"
        >
          <div>
            <label
              htmlFor="fresh-profession-input"
              className="block text-sm font-semibold text-ink mb-2"
            >
              Target Profession
            </label>
            <input
              id="fresh-profession-input"
              type="text"
              autoFocus
              value={professionInput}
              onChange={(e) => setProfessionInput(e.target.value)}
              disabled={isBusy}
              placeholder="e.g., Full-Stack Software Engineer, AI Engineer, Robotics Engineer..."
              className="w-full px-4 py-3 text-base bg-white border border-hairline-strong rounded-md text-ink placeholder:text-ink-muted focus:border-lapis focus:outline-none disabled:bg-surface transition-colors"
            />
            <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
              <span className="text-ink-muted">Try:</span>
              {INSPIRATION_PROMPTS.map((example) => (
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
            <div className="p-4 bg-white border border-hairline rounded-md space-y-3">
              <div className="flex items-center gap-2.5 text-sm font-medium text-lapis">
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>
                  {liveStageLabel || `Drafting prerequisite outline for ${professionInput.trim()}...`}
                </span>
              </div>
              <div className="space-y-2 pl-6">
                <div className="h-2.5 w-3/4 bg-surface rounded" />
                <div className="h-2.5 w-1/2 bg-surface rounded" />
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
              <div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 text-xs text-ink-secondary hover:text-ink transition-colors cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import JSON backup</span>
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
                    }
                  }}
                />
              </div>

              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-lapis hover:bg-lapis-hover active:scale-[0.99] rounded-md transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Draft Curriculum Outline</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </form>
      ) : (
        <div className="bg-surface border border-hairline rounded-md p-6 sm:p-8 space-y-6">
          {/* Outline Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-hairline">
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-mono tabular-nums text-lapis">
                Step 2 of 2 · Review Outline · {outline.phases.length} phases · ~
                {totalOutlineHours.toLocaleString()} hrs
              </p>
              <h2 className="font-serif text-2xl font-normal text-ink leading-snug">
                {outline.title}
              </h2>
              <p className="text-sm text-ink-secondary max-w-prose">
                {outline.tagline}
              </p>
            </div>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                setOutline(null);
                setOutlineUsedFallback(false);
                setErrorMsg(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs text-ink-muted hover:text-ink disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Start over</span>
            </button>
          </div>

          {outlineUsedFallback && (
            <div
              role="note"
              className="px-3.5 py-2.5 bg-amber-50/70 border border-amber-200 rounded-md text-xs text-amber-950 leading-relaxed"
            >
              Primary model hit API quota — this outline was drafted with the lighter fallback model (<span className="font-mono">gemini-3.5-flash-lite</span>). You can revise it below or rebuild later when quota resets.
            </div>
          )}

          {outline.projectSpine && outline.projectSpine.length > 0 && (
            <div className="px-4 py-3 bg-white border border-hairline rounded-md space-y-1.5">
              <p className="text-[11px] font-mono uppercase tracking-wide text-lapis font-medium">
                Compounding Project Spine
              </p>
              {outline.projectSpine.map((spine) => (
                <p key={spine.artifactName} className="text-xs text-ink-secondary leading-relaxed">
                  <span className="font-semibold text-ink">{spine.artifactName}:</span>{' '}
                  {spine.arcSummary}
                </p>
              ))}
            </div>
          )}

          {/* Proposed Phases List */}
          <ol className="divide-y divide-hairline border-y border-hairline bg-white rounded-md px-4 sm:px-5">
            {outline.phases.map((phase) => {
              const prereqText =
                phase.prerequisitePhaseNumbers.length > 0
                  ? `After ${phase.prerequisitePhaseNumbers.map(formatPhaseNum).join(', ')}`
                  : 'Entry point';
              const isJobReadyBoundary =
                outline.jobReadyAfterPhase &&
                outline.jobReadyAfterPhase < outline.phases.length &&
                phase.phaseNumber === outline.jobReadyAfterPhase;
              return (
                <li key={phase.phaseNumber} className="py-4 space-y-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-sm sm:text-[15px] font-semibold text-ink">
                      <span className="font-mono tabular-nums text-ink-muted font-normal mr-2">
                        {formatPhaseNum(phase.phaseNumber)}.
                      </span>
                      {phase.title}
                    </h3>
                    <span className="text-xs font-mono tabular-nums text-ink-muted whitespace-nowrap shrink-0">
                      {prereqText} · ~{phase.baselineHours} hrs
                    </span>
                  </div>
                  <p className="text-xs text-ink-secondary leading-relaxed">
                    {phase.plannedModules.map((m) => m.title).join(' · ')}
                  </p>
                  {isJobReadyBoundary && (
                    <p className="pt-2 text-[11px] font-mono text-forest font-medium">
                      ↑ Job-Ready Core Milestone · Senior Mastery begins next
                    </p>
                  )}
                </li>
              );
            })}
          </ol>

          {/* Optional 1-Line Calibration Tweak */}
          {phaseState !== 'expanding' && (
            <form onSubmit={handleReviseOutline} className="space-y-2">
              <label
                htmlFor="outline-revision-input"
                className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-ink-muted" />
                <span>Optional calibration before expanding</span>
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  id="outline-revision-input"
                  type="text"
                  value={revisionNote}
                  onChange={(e) => setRevisionNote(e.target.value)}
                  disabled={isBusy}
                  placeholder="e.g., Skip basic syntax, swap AWS for GCP, go deeper on consensus & storage..."
                  className="flex-1 px-3.5 py-2 text-sm bg-white border border-hairline rounded-md text-ink placeholder:text-ink-muted focus:border-lapis focus:outline-none disabled:bg-surface"
                />
                <button
                  type="submit"
                  disabled={isBusy || !revisionNote.trim()}
                  className="px-4 py-2 text-xs font-medium text-ink bg-white border border-hairline-strong hover:border-lapis hover:text-lapis disabled:opacity-40 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {phaseState === 'revising' ? 'Revising...' : 'Revise Outline'}
                </button>
              </div>
            </form>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 bg-red-50 border border-red-200 rounded-md flex items-start gap-2.5 text-xs sm:text-sm text-red-900"
            >
              <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Progressive Build State or Primary Action */}
          {phaseState === 'expanding' ? (
            <div className="p-4 sm:p-5 bg-white border border-hairline rounded-md space-y-2.5">
              <p className="text-sm font-medium text-lapis">
                Building Full Syllabus for {outline.title}
              </p>
              {liveStageLabel && (
                <p className="text-xs text-ink-secondary">{liveStageLabel}</p>
              )}
              <ol className="space-y-2 text-xs">
                {EXPAND_STEPS.map((label, idx) => {
                  const done = idx < expandStep;
                  const active = idx === expandStep;
                  return (
                    <li
                      key={label}
                      className={`flex items-center gap-2.5 ${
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
                        <span className="w-3.5 h-3.5 inline-flex items-center justify-center font-mono text-[10px]">
                          ·
                        </span>
                      )}
                      <span>{label}</span>
                    </li>
                  );
                })}
              </ol>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
              <p className="text-xs text-ink-muted">
                You can also refine any single phase later without losing progress.
              </p>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleExpandRoadmap()}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-lapis hover:bg-lapis-hover active:scale-[0.99] disabled:opacity-50 rounded-md transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Build Full Roadmap</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
