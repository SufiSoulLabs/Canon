import { useState } from 'react';
import { Download, Loader2, RefreshCw, RotateCcw, SlidersHorizontal } from 'lucide-react';
import {
  PaceConfig,
  ProfessionRoadmap,
  RoadmapStats,
  formatDurationRangeLabel,
  formatPhaseNum,
} from '../types/roadmap';

interface DossierHeaderProps {
  roadmap: ProfessionRoadmap;
  pace: PaceConfig;
  stats: RoadmapStats;
  isRegenerating: boolean;
  onChangePace: (next: PaceConfig) => void;
  onRegenerateRoadmap: () => void;
  onDownloadPdf: () => void;
}

const DAY_OPTIONS = [3, 4, 5, 6];

export function DossierHeader({
  roadmap,
  pace,
  stats,
  isRegenerating,
  onChangePace,
  onRegenerateRoadmap,
  onDownloadPdf,
}: DossierHeaderProps) {
  const [paceOpen, setPaceOpen] = useState(false);
  const isDefaultPace = pace.hoursPerDay === 6 && pace.daysPerWeek === 5;

  return (
    <section className="border-b border-hairline bg-white">
      <div className="max-w-[1320px] mx-auto px-5 sm:px-8 pt-8 pb-6">
        {/* Quiet unboxed editorial metadata line */}
        <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-ink-muted">
          <div className="flex flex-wrap items-center gap-2">
            <span>{roadmap.domain}</span>
            <span aria-hidden="true">·</span>
            <span>{roadmap.phases.length} Phases</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {stats.totalTopics} topics · {stats.totalProjects} projects
            </span>
          </div>
          <div className="flex items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={onDownloadPdf}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary hover:text-lapis transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              disabled={isRegenerating}
              onClick={onRegenerateRoadmap}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary hover:text-lapis disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isRegenerating ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-lapis" />
                  <span className="text-lapis">Rebuilding...</span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Regenerate</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Display Headline & Outcome */}
        <div className="mt-3.5 max-w-4xl">
          <h1 className="font-serif text-[clamp(2rem,3.4vw,2.95rem)] leading-[1.12] font-normal tracking-tight text-ink">
            {roadmap.title}
          </h1>
          <p className="mt-2.5 text-base leading-relaxed text-ink-secondary max-w-3xl">
            {roadmap.tagline}
          </p>
          {roadmap.competenceOutcome && (
            <p className="mt-2 text-sm leading-relaxed text-ink max-w-3xl">
              <span className="text-ink-muted font-medium">Outcome: </span>
              {roadmap.competenceOutcome}
            </p>
          )}
        </div>

        {/* Subtle transparency notices for fallback model or unavailable live grounding */}
        {roadmap.fallbackPhaseNumbers && roadmap.fallbackPhaseNumbers.length > 0 && (
          <div
            role="note"
            className="mt-4 px-3.5 py-2 bg-amber-50/70 border border-amber-200 rounded-md text-xs text-amber-950"
          >
            Phases {roadmap.fallbackPhaseNumbers.map(formatPhaseNum).join(', ')} used the lighter fallback model
            {roadmap.fallbackModel ? (
              <>
                {' '}(<span className="font-mono">{roadmap.fallbackModel}</span>)
              </>
            ) : null}{' '}
            during generation. Use <span className="font-medium">Refine phase</span> on any phase if you want to deepen it.
          </div>
        )}
        {roadmap.groundingUnavailable && (
          <div
            role="note"
            className="mt-3 px-3.5 py-2 bg-amber-50/70 border border-amber-200 rounded-md text-xs text-amber-950"
          >
            Live web grounding was unavailable during generation — this roadmap was built from model memory alone. Consider regenerating later for current-year verification.
          </div>
        )}

        {/* 3-Column Quantitative Strip + Inline Pace Toggle */}
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 border-y border-hairline divide-y sm:divide-y-0 sm:divide-x divide-hairline">
          <div className="py-3.5 sm:pr-5">
            <p className="text-xs text-ink-muted">Total Mastery Effort</p>
            <p className="mt-1 font-mono tabular-nums text-xl sm:text-2xl font-medium text-ink">
              {stats.totalScaledHours.toLocaleString()} hrs
            </p>
            <p className="mt-0.5 text-xs text-ink-secondary font-mono tabular-nums">
              {stats.remainingHours.toLocaleString()} hrs remaining
            </p>
          </div>

          <div className="py-3.5 sm:px-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-ink-muted">Realistic Timeline (1.0×–1.35×)</p>
              <button
                type="button"
                aria-expanded={paceOpen}
                onClick={() => setPaceOpen((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-medium text-lapis hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>{paceOpen ? 'Hide pace' : `${stats.hoursPerWeek}h/wk · Pace`}</span>
              </button>
            </div>
            <p className="mt-1 font-mono tabular-nums text-xl sm:text-2xl font-medium text-ink">
              {formatDurationRangeLabel(stats.totalMonths, stats.realisticMonths)}
            </p>
            <p className="mt-0.5 text-xs text-ink-secondary font-mono tabular-nums">
              {stats.totalWeeks}–{Math.ceil(stats.totalWeeks * 1.35)} wks · Target {stats.projectedDateLabel}
            </p>
          </div>

          <div className="py-3.5 sm:pl-5">
            <p className="text-xs text-ink-muted">Progress &amp; Verification</p>
            <p className="mt-1 font-mono tabular-nums text-xl sm:text-2xl font-medium text-lapis">
              {stats.completionPercent}%
            </p>
            <p className="mt-0.5 text-xs text-ink-secondary font-mono tabular-nums">
              {stats.completedProjects}/{stats.totalProjects} projects · {stats.passedGates}/{stats.totalGates} verified
            </p>
          </div>
        </div>

        {/* Collapsible Pace Calibration Bar (keeps roadmap higher above the fold) */}
        {paceOpen && (
          <div className="mt-4 bg-surface border border-hairline rounded-md p-4">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
              <div className="flex-1 min-w-[220px]">
                <div className="flex items-center justify-between text-xs mb-2">
                  <label htmlFor="hours-per-day" className="font-medium text-ink">
                    Daily Study Commitment
                  </label>
                  <span className="font-mono tabular-nums font-medium text-lapis">
                    {pace.hoursPerDay} hrs/day ({stats.hoursPerWeek} hrs/wk)
                  </span>
                </div>
                <input
                  id="hours-per-day"
                  type="range"
                  min={1}
                  max={10}
                  step={0.5}
                  value={pace.hoursPerDay}
                  onChange={(e) =>
                    onChangePace({ ...pace, hoursPerDay: Number(e.target.value) })
                  }
                  className="w-full accent-[#1E3A8A] cursor-pointer"
                />
                <div className="flex justify-between text-[11px] font-mono tabular-nums text-ink-muted mt-1">
                  <span>1 hr</span>
                  <span>4 hrs</span>
                  <span>6 hrs</span>
                  <span>10 hrs</span>
                </div>
              </div>

              <div className="shrink-0">
                <p className="text-xs font-medium text-ink mb-2">Days per Week</p>
                <div
                  role="group"
                  aria-label="Study days per week"
                  className="inline-flex items-center p-0.5 bg-white border border-hairline rounded-md"
                >
                  {DAY_OPTIONS.map((days) => {
                    const active = pace.daysPerWeek === days;
                    return (
                      <button
                        key={days}
                        type="button"
                        onClick={() => onChangePace({ ...pace, daysPerWeek: days })}
                        className={`px-3 py-1.5 text-xs font-mono tabular-nums font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-lapis text-white'
                            : 'text-ink-secondary hover:text-ink'
                        }`}
                      >
                        {days}d
                      </button>
                    );
                  })}
                </div>
              </div>

              {!isDefaultPace && (
                <div className="shrink-0 lg:self-end">
                  <button
                    type="button"
                    onClick={() =>
                      onChangePace({
                        hoursPerDay: 6,
                        daysPerWeek: 5,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-ink-secondary hover:text-ink border border-hairline bg-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset 6h/day</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
