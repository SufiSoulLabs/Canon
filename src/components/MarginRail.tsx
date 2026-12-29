import { ProfessionRoadmap, RoadmapStats, formatPhaseNum } from '../types/roadmap';

interface MarginRailProps {
  activeRoadmap: ProfessionRoadmap;
  stats: RoadmapStats;
  visiblePhaseId?: string | null;
  onSelectPhase: (phaseId: string) => void;
}

/**
 * Slim Roadmap-only Phase Table of Contents with active scroll-spy tracking.
 */
export function MarginRail({
  activeRoadmap,
  stats,
  visiblePhaseId,
  onSelectPhase,
}: MarginRailProps) {
  const currentWorkPhase = activeRoadmap.phases.find(
    (p) => (stats.phases[p.id]?.completionPercent ?? 0) < 100
  );

  return (
    <aside className="lg:sticky lg:top-24">
      <div className="bg-surface border border-hairline rounded-md p-5 lg:max-h-[calc(100vh-7.5rem)] lg:overflow-y-auto">
        <div className="flex items-baseline justify-between gap-2 mb-1">
          <h2 className="font-serif text-base font-semibold text-ink">
            Roadmap Contents
          </h2>
          <span className="font-mono tabular-nums text-xs text-ink-muted">
            {stats.completionPercent}% done
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-ink-muted mb-4">
          <span>{activeRoadmap.phases.length} phases</span>
          {currentWorkPhase && (
            <button
              type="button"
              onClick={() => onSelectPhase(currentWorkPhase.id)}
              className="font-sans font-medium text-lapis hover:underline cursor-pointer"
            >
              Active: Phase {formatPhaseNum(currentWorkPhase.index)}
            </button>
          )}
        </div>

        <ol className="space-y-2.5">
          {activeRoadmap.phases.map((phase) => {
            const pStat = stats.phases[phase.id];
            const isVisible = visiblePhaseId === phase.id;
            const isComplete = (pStat?.completionPercent ?? 0) === 100;
            return (
              <li key={phase.id}>
                <button
                  type="button"
                  onClick={() => onSelectPhase(phase.id)}
                  className={`w-full text-left group cursor-pointer rounded px-2.5 py-2 -mx-2.5 transition-colors ${
                    isVisible ? 'bg-white' : 'hover:bg-white/60'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span
                      className={`text-sm font-medium leading-snug transition-colors ${
                        isVisible
                          ? 'text-lapis'
                          : isComplete
                            ? 'text-ink-secondary group-hover:text-lapis'
                            : 'text-ink group-hover:text-lapis'
                      }`}
                    >
                      <span className="font-mono tabular-nums text-ink-muted mr-1.5">
                        {formatPhaseNum(phase.index)}.
                      </span>
                      {phase.title}
                    </span>
                    <span
                      className={`font-mono tabular-nums text-xs shrink-0 ${
                        isComplete ? 'text-forest font-medium' : 'text-ink-muted'
                      }`}
                    >
                      {pStat?.completionPercent ?? 0}%
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-xs font-mono tabular-nums text-ink-muted">
                    <span>
                      Wks {pStat?.startWeek}–{pStat?.endWeek}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{pStat?.scaledHours} hrs</span>
                  </div>
                  <div className="mt-2 h-[2px] w-full bg-hairline overflow-hidden">
                    <div
                      className={`h-full transition-transform duration-200 origin-left ${
                        isComplete ? 'bg-forest' : 'bg-lapis'
                      }`}
                      style={{
                        transform: `scaleX(${(pStat?.completionPercent ?? 0) / 100})`,
                      }}
                    />
                  </div>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </aside>
  );
}
