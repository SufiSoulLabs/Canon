import { FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Loader2,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { RoadmapOutline, formatPhaseNum } from '../types/roadmap';
import { BuilderPhaseState, EXPAND_STEPS } from '../hooks/useRoadmapBuilder';

interface OutlineReviewPanelProps {
  outline: RoadmapOutline;
  totalOutlineHours: number;
  outlineUsedFallback: boolean;
  outlineFallbackModel?: string;
  revisionNote: string;
  onChangeRevisionNote: (value: string) => void;
  phaseState: BuilderPhaseState;
  expandStep: number;
  liveStageLabel: string;
  errorMsg: string | null;
  isBusy: boolean;
  onReset: () => void;
  onRevise: (e: FormEvent) => void;
  onExpand: () => void;
  revisionInputId: string;
  compact?: boolean;
}

export function OutlineReviewPanel({
  outline,
  totalOutlineHours,
  outlineUsedFallback,
  outlineFallbackModel,
  revisionNote,
  onChangeRevisionNote,
  phaseState,
  expandStep,
  liveStageLabel,
  errorMsg,
  isBusy,
  onReset,
  onRevise,
  onExpand,
  revisionInputId,
  compact = false,
}: OutlineReviewPanelProps) {
  return (
    <div
      className={
        compact
          ? 'space-y-4'
          : 'bg-surface border border-hairline rounded-md p-6 sm:p-8 space-y-6'
      }
    >
      {/* Outline Header */}
      <div
        className={
          compact
            ? 'flex flex-wrap items-start justify-between gap-3'
            : 'flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-hairline'
        }
      >
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-mono tabular-nums text-lapis">
            {compact ? 'Review Outline' : 'Step 2 of 2 · Review Outline'} ·{' '}
            {outline.phases.length} phases · ~{totalOutlineHours.toLocaleString()} hrs
          </p>
          {compact ? (
            <h3 className="font-serif text-xl font-normal text-ink">{outline.title}</h3>
          ) : (
            <h2 className="font-serif text-2xl font-normal text-ink leading-snug">
              {outline.title}
            </h2>
          )}
          {!compact && (
            <p className="text-sm text-ink-secondary max-w-prose">{outline.tagline}</p>
          )}
        </div>

        <button
          type="button"
          disabled={isBusy}
          onClick={onReset}
          className="inline-flex items-center gap-1.5 text-xs text-ink-muted hover:text-ink disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Start over</span>
        </button>
      </div>

      {outlineUsedFallback && (
        <div
          role="note"
          className={
            compact
              ? 'px-3 py-2 bg-amber-50/70 border border-amber-200 rounded-md text-xs text-amber-950 leading-relaxed'
              : 'px-3.5 py-2.5 bg-amber-50/70 border border-amber-200 rounded-md text-xs text-amber-950 leading-relaxed'
          }
        >
          Primary model hit API quota — this outline was drafted with the lighter fallback model
          {outlineFallbackModel ? (
            <>
              {' '}
              (<span className="font-mono">{outlineFallbackModel}</span>)
            </>
          ) : null}
          . You can revise it below or rebuild later when quota resets.
        </div>
      )}

      {outline.groundingUnavailable && (
        <div
          role="note"
          className={
            compact
              ? 'px-3 py-2 bg-amber-50/70 border border-amber-200 rounded-md text-xs text-amber-950 leading-relaxed'
              : 'px-3.5 py-2.5 bg-amber-50/70 border border-amber-200 rounded-md text-xs text-amber-950 leading-relaxed'
          }
        >
          Live web grounding was unavailable — this outline was drafted from model memory alone without current-year search verification.
        </div>
      )}

      {outline.projectSpine && outline.projectSpine.length > 0 && (
        <div
          className={
            compact
              ? 'px-3.5 py-2.5 bg-surface border border-hairline rounded-md space-y-1'
              : 'px-4 py-3 bg-white border border-hairline rounded-md space-y-1.5'
          }
        >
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
      <ol
        className={
          compact
            ? 'divide-y divide-hairline border border-hairline rounded-md bg-surface px-4 max-h-60 overflow-y-auto'
            : 'divide-y divide-hairline border-y border-hairline bg-white rounded-md px-4 sm:px-5'
        }
      >
        {outline.phases.map((phase) => {
          const prereqText =
            phase.prerequisitePhaseNumbers.length > 0
              ? `After ${phase.prerequisitePhaseNumbers.map(formatPhaseNum).join(', ')}`
              : compact
                ? 'Entry'
                : 'Entry point';
          return (
            <li
              key={phase.phaseNumber}
              className={compact ? 'py-3 space-y-1' : 'py-4 space-y-1.5'}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                {compact ? (
                  <span className="text-xs sm:text-sm font-semibold text-ink">
                    <span className="font-mono tabular-nums font-normal text-ink-muted mr-1.5">
                      {formatPhaseNum(phase.phaseNumber)}.
                    </span>
                    {phase.title}
                  </span>
                ) : (
                  <h3 className="text-sm sm:text-[15px] font-semibold text-ink">
                    <span className="font-mono tabular-nums text-ink-muted font-normal mr-2">
                      {formatPhaseNum(phase.phaseNumber)}.
                    </span>
                    {phase.title}
                  </h3>
                )}
                <span className="text-xs font-mono tabular-nums text-ink-muted whitespace-nowrap shrink-0">
                  {prereqText} · ~{phase.baselineHours}
                  {compact ? 'h' : ' hrs'}
                </span>
              </div>
              <p className="text-xs text-ink-secondary leading-relaxed">
                {phase.plannedModules.map((m) => m.title).join(' · ')}
              </p>
            </li>
          );
        })}
      </ol>

      {/* Optional 1-Line Calibration Tweak */}
      {phaseState !== 'expanding' && (
        <form onSubmit={onRevise} className={compact ? 'space-y-1.5' : 'space-y-2'}>
          <label
            htmlFor={revisionInputId}
            className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-ink-muted" />
            <span>
              {compact
                ? 'Optional tweak before expanding'
                : 'Optional calibration before expanding'}
            </span>
          </label>
          <div className={compact ? 'flex gap-2' : 'flex flex-col sm:flex-row gap-2.5'}>
            <input
              id={revisionInputId}
              type="text"
              value={revisionNote}
              onChange={(e) => onChangeRevisionNote(e.target.value)}
              disabled={isBusy}
              placeholder={
                compact
                  ? 'e.g., Skip basics, go deeper on Kubernetes & telemetry...'
                  : 'e.g., Skip basic syntax, swap AWS for GCP, go deeper on consensus & storage...'
              }
              className={
                compact
                  ? 'flex-1 px-3 py-2 text-xs sm:text-sm bg-white border border-hairline rounded-md text-ink placeholder:text-ink-muted focus:border-lapis focus:outline-none disabled:bg-surface'
                  : 'flex-1 px-3.5 py-2 text-sm bg-white border border-hairline rounded-md text-ink placeholder:text-ink-muted focus:border-lapis focus:outline-none disabled:bg-surface'
              }
            />
            <button
              type="submit"
              disabled={isBusy || !revisionNote.trim()}
              className={
                compact
                  ? 'px-3.5 py-2 text-xs font-medium text-ink bg-white border border-hairline-strong hover:border-lapis hover:text-lapis disabled:opacity-40 rounded-md whitespace-nowrap shrink-0 cursor-pointer'
                  : 'px-4 py-2 text-xs font-medium text-ink bg-white border border-hairline-strong hover:border-lapis hover:text-lapis disabled:opacity-40 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer'
              }
            >
              {phaseState === 'revising'
                ? 'Revising...'
                : compact
                  ? 'Revise'
                  : 'Revise Outline'}
            </button>
          </div>
        </form>
      )}

      {errorMsg && (
        <div
          role="alert"
          className={
            compact
              ? 'p-3 bg-red-50 border border-red-200 rounded-md flex items-start gap-2 text-xs text-red-900'
              : 'p-3.5 bg-red-50 border border-red-200 rounded-md flex items-start gap-2.5 text-xs sm:text-sm text-red-900'
          }
        >
          <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Progressive Build State or Primary Action */}
      {phaseState === 'expanding' ? (
        <div
          className={
            compact
              ? 'p-4 bg-surface border border-hairline rounded-md space-y-2'
              : 'p-4 sm:p-5 bg-white border border-hairline rounded-md space-y-2.5'
          }
        >
          <p className={compact ? 'text-xs font-medium text-lapis' : 'text-sm font-medium text-lapis'}>
            {compact
              ? `Expanding full roadmap for ${outline.title}...`
              : `Building Full Syllabus for ${outline.title}`}
          </p>
          {liveStageLabel && <p className="text-xs text-ink-secondary">{liveStageLabel}</p>}
          <ol className={compact ? 'space-y-1.5 text-xs' : 'space-y-2 text-xs'}>
            {EXPAND_STEPS.map((label, idx) => {
              const done = idx < expandStep;
              const active = idx === expandStep;
              return (
                <li
                  key={label}
                  className={`flex items-center gap-2 ${
                    done ? 'text-forest' : active ? 'text-ink font-medium' : 'text-ink-muted'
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
      ) : compact ? (
        <div className="flex justify-end">
          <button
            type="button"
            disabled={isBusy}
            onClick={onExpand}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-lapis hover:bg-lapis-hover disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Build Full Roadmap</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <p className="text-xs text-ink-muted">
            You can also refine any single phase later without losing progress.
          </p>
          <button
            type="button"
            disabled={isBusy}
            onClick={onExpand}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-lapis hover:bg-lapis-hover active:scale-[0.99] disabled:opacity-50 rounded-md transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Build Full Roadmap</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
