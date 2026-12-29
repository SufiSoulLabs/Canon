import { useRef } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Loader2,
  Upload,
} from 'lucide-react';
import { ProfessionRoadmap } from '../types/roadmap';
import { useRoadmapBuilder } from '../hooks/useRoadmapBuilder';
import { OutlineReviewPanel } from './OutlineReviewPanel';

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

export function FreshBlueprintLanding({
  onCreatedCustomRoadmap,
  onImportBackup,
}: FreshBlueprintLandingProps) {
  const {
    professionInput,
    setProfessionInput,
    outline,
    revisionNote,
    setRevisionNote,
    phaseState,
    expandStep,
    liveStageLabel,
    outlineUsedFallback,
    outlineFallbackModel,
    errorMsg,
    isBusy,
    totalOutlineHours,
    resetOutline,
    handleDraftOutline,
    handleReviseOutline,
    handleExpandRoadmap,
  } = useRoadmapBuilder(onCreatedCustomRoadmap);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
        <OutlineReviewPanel
          outline={outline}
          totalOutlineHours={totalOutlineHours}
          outlineUsedFallback={outlineUsedFallback}
          outlineFallbackModel={outlineFallbackModel}
          revisionNote={revisionNote}
          onChangeRevisionNote={setRevisionNote}
          phaseState={phaseState}
          expandStep={expandStep}
          liveStageLabel={liveStageLabel}
          errorMsg={errorMsg}
          isBusy={isBusy}
          onReset={resetOutline}
          onRevise={handleReviseOutline}
          onExpand={() => void handleExpandRoadmap()}
          revisionInputId="outline-revision-input"
        />
      )}
    </div>
  );
}
