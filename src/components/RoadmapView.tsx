import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Loader2,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import {
  GateExamResult,
  ProfessionRoadmap,
  ProofArtifact,
  RoadmapPhase,
  RoadmapStats,
  formatPhaseNum,
  formatRelativeActivity,
  getNextStudyAction,
} from '../types/roadmap';
import { ProofArtifactInline } from './ProofArtifactInline';
import { sanitizeExternalUrl } from '../utils/safeState';

interface RoadmapViewProps {
  roadmap: ProfessionRoadmap;
  stats: RoadmapStats;
  completedMap: Record<string, boolean>;
  proofArtifacts: Record<string, ProofArtifact>;
  gateExams: Record<string, GateExamResult>;
  lastActivityIso?: string;
  refiningPhaseId: string | null;
  viewMode: 'detailed' | 'overview';
  onChangeViewMode: (mode: 'detailed' | 'overview') => void;
  expandedPhases?: Record<string, boolean>;
  onChangeExpandedPhases: (next: Record<string, boolean>) => void;
  onToggleItem: (itemId: string, options?: { withUndo?: boolean; label?: string }) => void;
  onSaveProof: (itemId: string, artifact: ProofArtifact, markVerified: boolean) => void;
  onOpenGateExam: (phase: RoadmapPhase) => void;
  onRefinePhase: (phase: RoadmapPhase, instruction: string) => Promise<boolean>;
  onVisiblePhaseChange?: (phaseId: string) => void;
  focusPhaseId: string | null;
}

function getInitialExpandedPhases(
  roadmap: ProfessionRoadmap,
  stats: RoadmapStats
): Record<string, boolean> {
  const next: Record<string, boolean> = {};
  const firstActive =
    roadmap.phases.find((p) => (stats.phases[p.id]?.completionPercent ?? 0) < 100) ||
    roadmap.phases[0];
  for (const phase of roadmap.phases) {
    next[phase.id] = Boolean(firstActive && phase.id === firstActive.id);
  }
  return next;
}

export function RoadmapView({
  roadmap,
  stats,
  completedMap,
  proofArtifacts,
  gateExams,
  lastActivityIso,
  refiningPhaseId,
  viewMode,
  onChangeViewMode,
  expandedPhases: controlledExpandedPhases,
  onChangeExpandedPhases,
  onToggleItem,
  onSaveProof,
  onOpenGateExam,
  onRefinePhase,
  onVisiblePhaseChange,
  focusPhaseId,
}: RoadmapViewProps) {
  const [initialExpandedByRoadmap, setInitialExpandedByRoadmap] = useState<{
    roadmapId: string;
    map: Record<string, boolean>;
  }>(() => ({
    roadmapId: roadmap.id,
    map: getInitialExpandedPhases(roadmap, stats),
  }));

  useEffect(() => {
    if (initialExpandedByRoadmap.roadmapId !== roadmap.id) {
      setInitialExpandedByRoadmap({
        roadmapId: roadmap.id,
        map: getInitialExpandedPhases(roadmap, stats),
      });
    }
    // Seed initial expanded phase once per roadmap so checking off the last item never collapses it mid-view
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roadmap.id]);

  const defaultExpandedPhases =
    initialExpandedByRoadmap.roadmapId === roadmap.id
      ? initialExpandedByRoadmap.map
      : getInitialExpandedPhases(roadmap, stats);
  const expandedPhases = controlledExpandedPhases ?? defaultExpandedPhases;

  const setExpandedPhases = (
    updater:
      | Record<string, boolean>
      | ((prev: Record<string, boolean>) => Record<string, boolean>)
  ) => {
    const next = typeof updater === 'function' ? updater(expandedPhases) : updater;
    onChangeExpandedPhases(next);
  };

  const [highlightedItemId, setHighlightedItemId] = useState<string | null>(null);
  const [openRefinePhaseId, setOpenRefinePhaseId] = useState<string | null>(null);
  const [refineInstruction, setRefineInstruction] = useState('');

  const nextAction = useMemo(
    () => getNextStudyAction(roadmap, completedMap),
    [roadmap, completedMap]
  );

  const relativeActivity = useMemo(
    () => formatRelativeActivity(lastActivityIso),
    [lastActivityIso]
  );

  useEffect(() => {
    setOpenRefinePhaseId(null);
    setRefineInstruction('');
  }, [roadmap.id]);

  // Subtle highlight fade after jumping to a specific item
  useEffect(() => {
    if (!highlightedItemId) return;
    const timer = window.setTimeout(() => setHighlightedItemId(null), 1800);
    return () => window.clearTimeout(timer);
  }, [highlightedItemId]);

  // Editorial scroll-spy so MarginRail tracks the visible phase cleanly
  useEffect(() => {
    if (viewMode !== 'detailed' || !onVisiblePhaseChange) return;
    const elements = roadmap.phases
      .map((p) => document.getElementById(p.id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target?.id) {
          onVisiblePhaseChange(visible[0].target.id);
        }
      },
      { rootMargin: '-96px 0px -60% 0px', threshold: 0.01 }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [roadmap.phases, viewMode, onVisiblePhaseChange]);

  const jumpToPhaseInDetail = (phaseId: string) => {
    onChangeViewMode('detailed');
    setExpandedPhases((prev) => ({ ...prev, [phaseId]: true }));
    window.setTimeout(() => {
      const el = document.getElementById(phaseId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 60);
  };

  const jumpToItem = (phaseId: string, itemId: string) => {
    onChangeViewMode('detailed');
    setExpandedPhases((prev) => ({ ...prev, [phaseId]: true }));
    setHighlightedItemId(itemId);
    window.setTimeout(() => {
      const el = document.getElementById(`item-${itemId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        document.getElementById(phaseId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 80);
  };

  useEffect(() => {
    if (!focusPhaseId) return;
    onChangeViewMode('detailed');
    onChangeExpandedPhases({ ...expandedPhases, [focusPhaseId]: true });
    const timer = window.setTimeout(() => {
      const el = document.getElementById(focusPhaseId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 60);
    return () => window.clearTimeout(timer);
    // Only respond to explicit focus requests
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusPhaseId]);

  const allExpanded = roadmap.phases.every((p) => expandedPhases[p.id]);

  const toggleAll = () => {
    const nextState = !allExpanded;
    const next: Record<string, boolean> = {};
    roadmap.phases.forEach((p) => {
      next[p.id] = nextState;
    });
    setExpandedPhases(next);
  };

  const handleSubmitRefine = async (e: FormEvent, phase: RoadmapPhase) => {
    e.preventDefault();
    const cleaned = refineInstruction.trim();
    if (cleaned.length < 3 || refiningPhaseId) return;
    const ok = await onRefinePhase(phase, cleaned);
    if (ok) {
      setOpenRefinePhaseId(null);
      setRefineInstruction('');
    }
  };

  return (
    <div className="space-y-8">
      {/* Instant Re-Entry Anchor ("Up Next") */}
      {nextAction ? (
        <section
          aria-label="Continue studying"
          className="p-5 bg-surface border border-hairline rounded-md space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums text-lapis font-medium">
              <span>Up next</span>
              <span aria-hidden="true" className="text-ink-muted font-normal">
                ·
              </span>
              <span className="font-sans font-normal text-ink-secondary">
                {nextAction.contextLabel}
              </span>
            </div>
            {relativeActivity && (
              <span className="text-ink-muted font-mono tabular-nums">
                Last active {relativeActivity}
              </span>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <h2 className="font-serif text-lg sm:text-xl font-normal text-ink leading-snug">
                {nextAction.label}
              </h2>
              {nextAction.detail && (
                <p className="text-xs sm:text-sm text-ink-secondary line-clamp-2 max-w-prose">
                  {nextAction.detail}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {nextAction.kind === 'gate' ? (
                <button
                  type="button"
                  onClick={() => onOpenGateExam(nextAction.phase)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-lapis hover:bg-lapis-hover active:scale-[0.98] rounded-md transition-all whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Run Evaluator</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      onToggleItem(nextAction.itemId, {
                        withUndo: true,
                        label: nextAction.label,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-ink bg-white border border-hairline-strong hover:border-lapis hover:text-lapis active:scale-[0.98] rounded-md transition-all whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Mark done</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => jumpToItem(nextAction.phase.id, nextAction.itemId)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-lapis hover:bg-lapis-hover active:scale-[0.98] rounded-md transition-all whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Jump to item</span>
                    <ArrowDownRight className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>
        </section>
      ) : (
        <section className="p-5 bg-forest-tint border border-forest/25 rounded-md flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-mono text-forest font-medium">Syllabus Complete</p>
            <p className="mt-0.5 text-sm text-ink">
              Every topic, project, and readiness criterion in {roadmap.title} is checked off.
            </p>
          </div>
          <span className="font-mono tabular-nums text-sm font-medium text-forest">
            100%
          </span>
        </section>
      )}

      {/* Section Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-3.5 border-b border-hairline">
        <h2 className="font-serif text-2xl font-normal text-ink">Mastery Roadmap</h2>

        <div className="flex items-center gap-3 shrink-0">
          <div
            role="group"
            aria-label="Roadmap display mode"
            className="inline-flex items-center p-0.5 bg-surface border border-hairline rounded-md"
          >
            <button
              type="button"
              onClick={() => onChangeViewMode('detailed')}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'detailed'
                  ? 'bg-lapis text-white'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              Full Detail
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('overview')}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'overview'
                  ? 'bg-lapis text-white'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              Overview
            </button>
          </div>

          {viewMode === 'detailed' && (
            <button
              type="button"
              onClick={toggleAll}
              className="text-xs font-medium text-lapis hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              {allExpanded ? 'Collapse all' : 'Expand all'}
            </button>
          )}
        </div>
      </div>

      {/* Bird's-Eye Overview */}
      {viewMode === 'overview' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {roadmap.phases.map((phase) => {
            const pStat = stats.phases[phase.id];
            const gateAllPassed =
              pStat && pStat.gateTotal > 0 && pStat.gatePassed === pStat.gateTotal;
            const prereqText =
              phase.prerequisitePhaseNumbers && phase.prerequisitePhaseNumbers.length > 0
                ? `After Phases ${phase.prerequisitePhaseNumbers.map(formatPhaseNum).join(', ')}`
                : 'Entry point';

            return (
              <div
                key={phase.id}
                className="p-5 bg-white border border-hairline rounded-md flex flex-col justify-between gap-4 hover:border-hairline-strong transition-colors"
              >
                <div className="space-y-4">
                  <div className="pb-3 border-b border-hairline">
                    <div className="flex items-baseline justify-between gap-2 text-xs font-mono tabular-nums text-ink-muted">
                      <span>
                        Phase {formatPhaseNum(phase.index)} · {pStat?.scaledHours} hrs · {prereqText}
                      </span>
                      <span className="text-lapis font-medium">
                        {pStat?.completionPercent ?? 0}%
                      </span>
                    </div>
                    <h3 className="mt-1.5 font-serif text-lg font-normal text-ink leading-snug">
                      {phase.title}
                    </h3>
                    <p className="mt-1 text-xs text-ink-secondary leading-relaxed">
                      {phase.subtitle}
                    </p>
                  </div>

                  <div>
                    <p className="text-[11px] font-medium text-ink-muted mb-1.5">
                      Modules
                    </p>
                    <ul className="space-y-1.5 text-xs sm:text-sm text-ink">
                      {phase.modules.map((mod, mIdx) => {
                        const doneTopics = mod.topics.filter((t) => completedMap[t.id]).length;
                        return (
                          <li
                            key={mod.id}
                            className="flex items-baseline justify-between gap-2"
                          >
                            <span className="min-w-0">
                              <span className="font-mono tabular-nums text-xs text-ink-muted mr-1.5">
                                {phase.index}.{mIdx + 1}
                              </span>
                              {mod.title}
                            </span>
                            <span className="font-mono tabular-nums text-[11px] text-ink-muted shrink-0">
                              {doneTopics}/{mod.topics.length}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  <div>
                    <p className="text-[11px] font-medium text-ink-muted mb-1.5">
                      Projects
                    </p>
                    <ul className="space-y-1 text-xs text-ink-secondary">
                      {phase.projects.map((proj) => (
                        <li key={proj.id} className="flex items-start gap-1.5">
                          <span className="text-ink-muted select-none">–</span>
                          <span
                            className={
                              completedMap[proj.id]
                                ? 'line-through text-ink-muted'
                                : 'text-ink'
                            }
                          >
                            {proj.title}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="pt-3 border-t border-hairline flex items-center justify-between gap-2">
                  <span
                    className={`text-xs font-mono tabular-nums ${
                      gateAllPassed ? 'text-forest font-medium' : 'text-ink-muted'
                    }`}
                  >
                    Checks: {pStat?.gatePassed ?? 0}/{pStat?.gateTotal ?? 0}
                  </span>
                  <button
                    type="button"
                    onClick={() => jumpToPhaseInDetail(phase.id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-lapis hover:underline cursor-pointer"
                  >
                    <span>Open Phase {formatPhaseNum(phase.index)}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-10">
          {roadmap.phases.map((phase) => {
            const pStat = stats.phases[phase.id];
            const isOpen = Boolean(expandedPhases[phase.id]);
            const isRefining = refiningPhaseId === phase.id;
            const isRefineFormOpen = openRefinePhaseId === phase.id;
            const gateAllPassed =
              pStat && pStat.gateTotal > 0 && pStat.gatePassed === pStat.gateTotal;
            const prereqLabel =
              phase.prerequisitePhaseNumbers && phase.prerequisitePhaseNumbers.length > 0
                ? `After Phases ${phase.prerequisitePhaseNumbers.map(formatPhaseNum).join(', ')}`
                : 'Entry point';

            return (
              <article
                key={phase.id}
                id={phase.id}
                className="scroll-mt-24 pb-8 border-b border-hairline last:border-b-0"
              >
                {/* Phase Header */}
                <button
                  type="button"
                  onClick={() =>
                    setExpandedPhases((prev) => ({ ...prev, [phase.id]: !prev[phase.id] }))
                  }
                  aria-expanded={isOpen}
                  className="w-full text-left group cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-6">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-ink-muted">
                        <span>Phase {formatPhaseNum(phase.index)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{prereqLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          ~{pStat?.scaledHours} hrs (Wks {pStat?.startWeek}–{pStat?.endWeek})
                        </span>
                        {!isOpen && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              {pStat?.completedCheckable ?? 0}/{pStat?.totalCheckable ?? 0} done
                            </span>
                          </>
                        )}
                        {gateAllPassed && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-sans font-medium text-forest">
                              Verified
                            </span>
                          </>
                        )}
                      </div>

                      <h3 className="mt-1.5 font-serif text-[23px] sm:text-[25px] leading-snug font-normal text-ink group-hover:text-lapis transition-colors">
                        {formatPhaseNum(phase.index)}. {phase.title}
                      </h3>
                      <p className="mt-1 text-sm text-ink-secondary">{phase.subtitle}</p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 pt-1">
                      <span
                        className={`font-mono tabular-nums text-sm font-medium ${
                          pStat?.completionPercent === 100 ? 'text-forest' : 'text-lapis'
                        }`}
                      >
                        {pStat?.completionPercent ?? 0}%
                      </span>
                      <span className="p-1.5 rounded border border-hairline text-ink-secondary group-hover:text-ink group-hover:border-hairline-strong transition-colors">
                        {isOpen ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </span>
                    </div>
                  </div>
                </button>

                {/* Phase Body */}
                {isOpen && (
                  <div className="mt-5 space-y-9">
                    {/* Phase Editorial Lead + Quiet Surgical Refine Action */}
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      {phase.objective ? (
                        <p className="text-sm sm:text-[15px] leading-relaxed text-ink max-w-prose">
                          {phase.objective}
                        </p>
                      ) : (
                        <span />
                      )}

                      <button
                        type="button"
                        disabled={Boolean(refiningPhaseId)}
                        onClick={() => {
                          if (isRefineFormOpen) {
                            setOpenRefinePhaseId(null);
                            setRefineInstruction('');
                          } else {
                            setOpenRefinePhaseId(phase.id);
                            setRefineInstruction('');
                          }
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-lapis disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span>{isRefineFormOpen ? 'Cancel refine' : 'Refine phase'}</span>
                      </button>
                    </div>

                    {/* Inline Per-Phase Surgical Refinement Bar */}
                    {isRefineFormOpen && (
                      <form
                        onSubmit={(e) => void handleSubmitRefine(e, phase)}
                        className="p-4 bg-surface border border-hairline rounded-md space-y-2.5"
                      >
                        <label
                          htmlFor={`refine-input-${phase.id}`}
                          className="block text-xs font-medium text-ink"
                        >
                          Refine Phase {formatPhaseNum(phase.index)} in place (keeps all other phases &amp; progress intact)
                        </label>
                        <div className="flex flex-col sm:flex-row gap-2.5">
                          <input
                            id={`refine-input-${phase.id}`}
                            type="text"
                            autoFocus
                            value={refineInstruction}
                            onChange={(e) => setRefineInstruction(e.target.value)}
                            disabled={isRefining}
                            placeholder="e.g., Go deeper on Raft consensus & WAL recovery, swap AWS for GCP..."
                            className="flex-1 px-3 py-2 text-sm bg-white border border-hairline-strong rounded-md text-ink placeholder:text-ink-muted focus:border-lapis focus:outline-none disabled:bg-surface"
                          />
                          <button
                            type="submit"
                            disabled={isRefining || refineInstruction.trim().length < 3}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-lapis hover:bg-lapis-hover disabled:opacity-40 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {isRefining ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Refining...</span>
                              </>
                            ) : (
                              <span>Apply Refinement</span>
                            )}
                          </button>
                        </div>
                      </form>
                    )}

                    {/* In-Place Refining State */}
                    {isRefining && !isRefineFormOpen && (
                      <div className="p-4 bg-surface border border-hairline rounded-md flex items-center gap-2.5 text-sm text-lapis">
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        <span>
                          Refining Phase {formatPhaseNum(phase.index)} &amp; verifying live links...
                        </span>
                      </div>
                    )}

                    {/* Concrete Modules */}
                    <div
                      className={`space-y-9 transition-opacity duration-200 ${
                        isRefining ? 'opacity-50 pointer-events-none' : 'opacity-100'
                      }`}
                    >
                      {phase.modules.map((mod, modIdx) => (
                        <div
                          key={mod.id}
                          id={mod.id}
                          className="scroll-mt-24 space-y-5"
                        >
                          <div>
                            <p className="text-xs font-mono tabular-nums text-ink-muted">
                              Module {phase.index}.{modIdx + 1}
                            </p>
                            <h4 className="mt-1 font-serif text-xl font-normal text-ink">
                              {mod.title}
                            </h4>
                            <p className="mt-1.5 text-[15px] leading-relaxed text-ink-secondary max-w-prose">
                              {mod.summary}
                            </p>
                            {mod.misconceptionTrap && (
                              <p className="mt-2.5 pl-3.5 py-0.5 border-l-2 border-lapis/35 text-[13.5px] leading-relaxed text-ink-secondary max-w-prose">
                                <span className="font-medium text-ink">Intuition check: </span>
                                {mod.misconceptionTrap}
                              </p>
                            )}
                          </div>

                          {/* Granular Topics Checklist */}
                          <div>
                            <p className="text-xs font-medium text-ink-muted mb-2.5">
                              Core Topics &amp; Skills
                            </p>
                            <ul className="divide-y divide-hairline border-y border-hairline">
                              {mod.topics.map((topic) => {
                                const checked = Boolean(completedMap[topic.id]);
                                const isHighlighted = highlightedItemId === topic.id;
                                return (
                                  <li
                                    key={topic.id}
                                    id={`item-${topic.id}`}
                                    className={`transition-colors duration-300 ${
                                      isHighlighted ? 'bg-lapis-tint -mx-3 px-3 rounded' : ''
                                    }`}
                                  >
                                    <label className="flex items-start gap-3.5 py-3.5 cursor-pointer group">
                                      <span className="pt-0.5 shrink-0">
                                        <input
                                          type="checkbox"
                                          checked={checked}
                                          onChange={() => onToggleItem(topic.id)}
                                          className="sr-only"
                                        />
                                        <span
                                          aria-hidden="true"
                                          className={`w-5 h-5 rounded flex items-center justify-center border transition-all duration-150 group-active:scale-90 ${
                                            checked
                                              ? 'bg-lapis border-lapis text-white'
                                              : 'bg-white border-hairline-strong group-hover:border-lapis'
                                          }`}
                                        >
                                          {checked && (
                                            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                                          )}
                                        </span>
                                      </span>
                                      <span className="min-w-0 flex-1">
                                        <span
                                          className={`block text-sm font-medium transition-colors ${
                                            checked
                                              ? 'line-through text-ink-muted'
                                              : 'text-ink group-hover:text-lapis'
                                          }`}
                                        >
                                          {topic.label}
                                        </span>
                                        <span className="block mt-0.5 text-xs sm:text-sm text-ink-secondary leading-relaxed">
                                          {topic.detail}
                                        </span>
                                      </span>
                                    </label>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>

                          {/* Curated Resources */}
                          {mod.resources.length > 0 && (
                            <div>
                              <p className="text-xs font-medium text-ink-muted mb-2.5">
                                Curated Resources
                              </p>
                              <div className="space-y-3">
                                {mod.resources.map((res) => {
                                  const done = Boolean(completedMap[res.id]);
                                  const safeHref = sanitizeExternalUrl(res.url);
                                  const hasLiveHref = Boolean(safeHref);
                                  return (
                                    <div
                                      key={res.id}
                                      className="p-4 border border-hairline rounded-md bg-white hover:border-hairline-strong transition-colors"
                                    >
                                      <div className="flex items-start gap-3 min-w-0">
                                        <button
                                          type="button"
                                          aria-label={`Mark ${res.title} as studied`}
                                          onClick={() => onToggleItem(res.id)}
                                          className={`mt-0.5 w-5 h-5 rounded flex items-center justify-center border shrink-0 transition-all duration-150 active:scale-90 cursor-pointer ${
                                            done
                                              ? 'bg-lapis border-lapis text-white'
                                              : 'bg-white border-hairline-strong hover:border-lapis'
                                          }`}
                                        >
                                          {done && (
                                            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                                          )}
                                        </button>
                                        <div className="min-w-0 flex-1">
                                          {hasLiveHref ? (
                                            <a
                                              href={safeHref}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              className={`inline-flex items-center gap-1.5 text-sm font-semibold hover:text-lapis transition-colors ${
                                                done
                                                  ? 'line-through text-ink-muted'
                                                  : 'text-ink'
                                              }`}
                                            >
                                              <span>{res.title}</span>
                                              <ExternalLink className="w-3.5 h-3.5 shrink-0 text-ink-muted" />
                                            </a>
                                          ) : (
                                            <span
                                              className={`inline-flex items-center gap-1.5 text-sm font-semibold ${
                                                done
                                                  ? 'line-through text-ink-muted'
                                                  : 'text-ink'
                                              }`}
                                            >
                                              {res.title}
                                            </span>
                                          )}
                                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                                            <span>{res.authorOrSource}</span>
                                            <span aria-hidden="true">·</span>
                                            <span>
                                              {res.format === 'Book'
                                                ? 'Book / Paper'
                                                : res.format}
                                            </span>
                                            {res.lengthNote && (
                                              <>
                                                <span aria-hidden="true">·</span>
                                                <span className="text-ink-secondary font-medium">
                                                  {res.lengthNote}
                                                </span>
                                              </>
                                            )}
                                            <span aria-hidden="true">·</span>
                                            <span>{res.costNote}</span>
                                            <span aria-hidden="true">·</span>
                                            <span className="font-mono tabular-nums">
                                              ~{res.estimatedHours} hrs
                                            </span>
                                            {res.linkStatus === 'verified' && hasLiveHref && (
                                              <>
                                                <span aria-hidden="true">·</span>
                                                <span className="text-forest font-medium">
                                                  Verified live
                                                </span>
                                              </>
                                            )}
                                            {res.linkStatus === 'unchecked' && hasLiveHref && (
                                              <>
                                                <span aria-hidden="true">·</span>
                                                <span className="text-ink-muted">
                                                  Unverified link
                                                </span>
                                              </>
                                            )}
                                            {!hasLiveHref && (
                                              <>
                                                <span aria-hidden="true">·</span>
                                                <span className="text-ink-muted">
                                                  Link unavailable
                                                </span>
                                              </>
                                            )}
                                          </div>
                                          {res.whyThisResource && (
                                            <p className="mt-2 text-xs sm:text-sm text-ink-secondary leading-relaxed">
                                              {res.whyThisResource}
                                            </p>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      ))}

                      {/* Realistic Projects */}
                      <div className="pt-1">
                        <div className="flex items-baseline justify-between mb-3.5">
                          <h4 className="font-serif text-lg font-semibold text-ink">
                            Realistic Projects
                          </h4>
                          <span className="font-mono tabular-nums text-xs text-ink-muted">
                            {pStat?.projectsDone ?? 0} of {pStat?.projectsTotal ?? 0} shipped
                          </span>
                        </div>

                        <div className="space-y-4">
                          {phase.projects.map((proj) => {
                            const done = Boolean(completedMap[proj.id]);
                            const isHighlighted = highlightedItemId === proj.id;
                            return (
                              <div
                                key={proj.id}
                                id={`item-${proj.id}`}
                                className={`p-5 rounded-md border transition-colors duration-300 ${
                                  isHighlighted
                                    ? 'bg-lapis-tint border-lapis'
                                    : 'bg-surface border-hairline'
                                }`}
                              >
                                <div className="flex items-start gap-3.5">
                                  <button
                                    type="button"
                                    aria-label={`Mark project ${proj.title} complete`}
                                    onClick={() => onToggleItem(proj.id)}
                                    className={`mt-0.5 w-5 h-5 rounded flex items-center justify-center border shrink-0 transition-all duration-150 active:scale-90 cursor-pointer ${
                                      done
                                        ? 'bg-lapis border-lapis text-white'
                                        : 'bg-white border-hairline-strong hover:border-lapis'
                                    }`}
                                  >
                                    {done && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                                  </button>
                                  <div className="flex-1 min-w-0">
                                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                                      <h5
                                        className={`text-base font-semibold ${
                                          done ? 'line-through text-ink-muted' : 'text-ink'
                                        }`}
                                      >
                                        {proj.title}
                                      </h5>
                                      {done && (
                                        <span className="text-xs font-medium text-forest">
                                          Shipped
                                        </span>
                                      )}
                                    </div>
                                    <p className="mt-1.5 text-sm text-ink-secondary leading-relaxed">
                                      {proj.brief}
                                    </p>

                                    <div className="mt-3">
                                      <p className="text-xs font-medium text-ink-muted mb-1">
                                        Deliverables
                                      </p>
                                      <ul className="space-y-1 text-sm text-ink">
                                        {proj.deliverables.map((deliv, i) => (
                                          <li key={i} className="flex items-start gap-2">
                                            <span className="text-ink-muted select-none">–</span>
                                            <span>{deliv}</span>
                                          </li>
                                        ))}
                                      </ul>
                                    </div>

                                    {proj.skillsProven.length > 0 && (
                                      <p className="mt-3 text-xs text-ink-muted">
                                        <span className="font-medium text-ink-secondary">
                                          Proves:{' '}
                                        </span>
                                        {proj.skillsProven.join(' · ')}
                                      </p>
                                    )}

                                    <ProofArtifactInline
                                      itemId={proj.id}
                                      artifact={proofArtifacts[proj.id]}
                                      onSaveProof={onSaveProof}
                                    />
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Capability Evaluation */}
                      {(() => {
                        const examResult = gateExams[phase.id];
                        return (
                          <div
                            className={`p-5 rounded-md border ${
                              gateAllPassed
                                ? 'bg-forest-tint border-forest/25'
                                : 'bg-white border-hairline'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                              <div className="flex items-center gap-2">
                                <ShieldCheck
                                  className={`w-4 h-4 ${
                                    gateAllPassed ? 'text-forest' : 'text-lapis'
                                  }`}
                                />
                                <h4 className="font-serif text-base font-semibold text-ink">
                                  Phase {formatPhaseNum(phase.index)} Capability Evaluation
                                </h4>
                              </div>

                              <div className="flex flex-wrap items-center gap-3">
                                <span
                                  className={`text-xs font-medium font-mono tabular-nums ${
                                    gateAllPassed ? 'text-forest' : 'text-ink-muted'
                                  }`}
                                >
                                  {gateAllPassed
                                    ? 'Verified'
                                    : `${pStat?.gatePassed ?? 0}/${pStat?.gateTotal ?? 0} verified`}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onOpenGateExam(phase)}
                                  className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                    examResult?.passed
                                      ? 'bg-forest text-white border-forest hover:opacity-90'
                                      : 'bg-lapis text-white border-lapis hover:bg-lapis-hover'
                                  }`}
                                >
                                  {examResult?.passed
                                    ? 'Evaluation Passed · Review'
                                    : examResult
                                      ? 'Review / Re-Evaluate'
                                      : 'Run Capability Evaluator'}
                                </button>
                              </div>
                            </div>

                            {examResult?.primaryLimitingFactor && (
                              <div className="mb-3 p-3 bg-surface border border-hairline rounded text-xs text-ink space-y-1">
                                <p>
                                  <span className="font-medium text-lapis">
                                    Key Gap Identified:{' '}
                                  </span>
                                  {examResult.primaryLimitingFactor}
                                </p>
                                {examResult.recommendedIntervention && (
                                  <p className="text-ink-secondary">
                                    <span className="font-medium text-forest">
                                      Recommended Next Step:{' '}
                                    </span>
                                    {examResult.recommendedIntervention}
                                  </p>
                                )}
                              </div>
                            )}

                            <p className="text-xs text-ink-secondary mb-3">
                              Test debugging, diagnosis, judgment, and unfamiliar-context transfer with the Capability Evaluator, or check off each criterion directly:
                            </p>
                            <ul className="space-y-2.5">
                              {phase.competenceGate.map((gate) => {
                                const passed = Boolean(completedMap[gate.id]);
                                return (
                                  <li key={gate.id} id={`item-${gate.id}`}>
                                    <label className="flex items-start gap-3 cursor-pointer group">
                                      <span className="pt-0.5 shrink-0">
                                        <input
                                          type="checkbox"
                                          checked={passed}
                                          onChange={() => onToggleItem(gate.id)}
                                          className="sr-only"
                                        />
                                        <span
                                          aria-hidden="true"
                                          className={`w-5 h-5 rounded flex items-center justify-center border transition-all duration-150 group-active:scale-90 ${
                                            passed
                                              ? 'bg-forest border-forest text-white'
                                              : 'bg-white border-hairline-strong group-hover:border-lapis'
                                          }`}
                                        >
                                          {passed && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                                        </span>
                                      </span>
                                      <span
                                        className={`text-sm leading-relaxed flex-1 ${
                                          passed
                                            ? 'text-ink-secondary line-through'
                                            : 'text-ink group-hover:text-lapis transition-colors'
                                        }`}
                                      >
                                        {gate.statement}
                                      </span>
                                    </label>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
