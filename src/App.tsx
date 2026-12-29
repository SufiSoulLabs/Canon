import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActiveView,
  GateExamResult,
  PaceConfig,
  ProfessionRoadmap,
  ProofArtifact,
  RoadmapPhase,
  StudyProgressState,
  computeRoadmapStats,
  formatPhaseNum,
} from './types/roadmap';
import { TopBar } from './components/TopBar';
import { DossierHeader } from './components/DossierHeader';
import { MarginRail } from './components/MarginRail';
import { RoadmapView } from './components/RoadmapView';
import { ResourcesView } from './components/ResourcesView';
import { PrinciplesView } from './components/PrinciplesView';
import { ProfessionStudioModal } from './components/ProfessionStudioModal';
import {
  GateExaminerModal,
  clearGateDraftsForRoadmap,
} from './components/GateExaminerModal';
import { FreshBlueprintLanding } from './components/FreshBlueprintLanding';
import { exportRoadmapToPdf } from './utils/exportRoadmapPdf';
import { runRoadmapJob } from './utils/roadmapJobs';
import { validateAndNormalizeBackup } from './utils/safeState';

const STORAGE_KEY = 'canon_study_state_v1';

interface ToastNotice {
  id: number;
  message: string;
  undoLabel?: string;
  onUndo?: () => void;
}

const DEFAULT_STATE: StudyProgressState = {
  activeProfessionId: '',
  pace: {
    hoursPerDay: 6,
    daysPerWeek: 5,
  },
  completedItems: {},
  proofArtifacts: {},
  gateExams: {},
  lastActivityAt: {},
  customRoadmaps: [],
};

function loadInitialState(): StudyProgressState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw);
    return validateAndNormalizeBackup(parsed) || DEFAULT_STATE;
  } catch {
    return DEFAULT_STATE;
  }
}

export default function App() {
  const [state, setState] = useState<StudyProgressState>(loadInitialState);
  const [activeView, setActiveView] = useState<ActiveView>('roadmap');
  const [roadmapViewMode, setRoadmapViewMode] = useState<'detailed' | 'overview'>('detailed');
  const [expandedPhasesByRoadmap, setExpandedPhasesByRoadmap] = useState<
    Record<string, Record<string, boolean>>
  >({});
  const [studioOpen, setStudioOpen] = useState(false);
  const [examPhaseId, setExamPhaseId] = useState<string | null>(null);
  const [focusPhaseId, setFocusPhaseId] = useState<string | null>(null);
  const [visiblePhaseId, setVisiblePhaseId] = useState<string | null>(null);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [isVerifyingLinks, setIsVerifyingLinks] = useState(false);
  const [refiningPhaseId, setRefiningPhaseId] = useState<string | null>(null);
  const [notice, setNotice] = useState<ToastNotice | null>(null);
  const quotaWarnedRef = useRef(false);
  const activeProfessionIdRef = useRef(state.activeProfessionId);
  activeProfessionIdRef.current = state.activeProfessionId;

  const showNotice = (message: string, undo?: { label?: string; action: () => void }) => {
    setNotice({
      id: Date.now(),
      message,
      undoLabel: undo?.label || (undo ? 'Undo' : undefined),
      onUndo: undo?.action,
    });
  };

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      quotaWarnedRef.current = false;
    } catch {
      if (!quotaWarnedRef.current) {
        quotaWarnedRef.current = true;
        showNotice(
          'Browser storage is full — export a JSON backup and remove unused blueprints so progress keeps saving.'
        );
      }
    }
  }, [state]);

  useEffect(() => {
    if (!notice) return;
    const duration = notice.onUndo ? 6000 : notice.message.length > 85 ? 5500 : 3400;
    const timer = window.setTimeout(() => setNotice(null), duration);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // Global Cmd/Ctrl+K shortcut to open Blueprints Studio quickly
  useEffect(() => {
    const handleGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (state.customRoadmaps.length === 0 || examPhaseId) return;
        e.preventDefault();
        setStudioOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, [state.customRoadmaps.length, examPhaseId]);

  const allRoadmaps = state.customRoadmaps;

  const activeRoadmap = useMemo<ProfessionRoadmap | null>(() => {
    if (allRoadmaps.length === 0) return null;
    return (
      allRoadmaps.find((r) => r.id === state.activeProfessionId) || allRoadmaps[0]
    );
  }, [allRoadmaps, state.activeProfessionId]);

  const examPhase = useMemo<RoadmapPhase | null>(() => {
    if (!examPhaseId || !activeRoadmap) return null;
    return activeRoadmap.phases.find((p) => p.id === examPhaseId) || null;
  }, [activeRoadmap, examPhaseId]);

  const activeId = activeRoadmap?.id || '';
  const activeCompletedMap = activeId ? state.completedItems[activeId] || {} : {};
  const activeProofsMap = activeId ? state.proofArtifacts[activeId] || {} : {};
  const activeGateExams = activeId ? state.gateExams[activeId] || {} : {};
  const activeLastActivity = activeId ? state.lastActivityAt?.[activeId] : undefined;

  const stats = useMemo(
    () =>
      activeRoadmap
        ? computeRoadmapStats(activeRoadmap, state.pace, activeCompletedMap)
        : null,
    [activeRoadmap, state.pace, activeCompletedMap]
  );

  const handleChangePace = (pace: PaceConfig) => {
    setState((prev) => ({ ...prev, pace }));
  };

  const handleToggleItem = (
    itemId: string,
    options?: { withUndo?: boolean; label?: string }
  ) => {
    if (!activeRoadmap) return;
    const roadmapId = activeRoadmap.id;
    const wasDone = Boolean(state.completedItems[roadmapId]?.[itemId]);

    setState((prev) => {
      const current = prev.completedItems[roadmapId] || {};
      return {
        ...prev,
        completedItems: {
          ...prev.completedItems,
          [roadmapId]: {
            ...current,
            [itemId]: !current[itemId],
          },
        },
        lastActivityAt: {
          ...(prev.lastActivityAt || {}),
          [roadmapId]: new Date().toISOString(),
        },
      };
    });

    if (options?.withUndo && !wasDone) {
      const shortLabel = options.label
        ? options.label.length > 42
          ? `${options.label.slice(0, 40)}...`
          : options.label
        : 'Item';
      showNotice(`Completed "${shortLabel}"`, {
        action: () => {
          setState((prev) => ({
            ...prev,
            completedItems: {
              ...prev.completedItems,
              [roadmapId]: {
                ...(prev.completedItems[roadmapId] || {}),
                [itemId]: false,
              },
            },
          }));
        },
      });
    }
  };

  const handleSaveProof = (
    itemId: string,
    artifact: ProofArtifact,
    markVerified: boolean
  ) => {
    if (!activeRoadmap) return;
    const roadmapId = activeRoadmap.id;
    setState((prev) => {
      const currentProofs = prev.proofArtifacts[roadmapId] || {};
      const currentCompleted = prev.completedItems[roadmapId] || {};
      return {
        ...prev,
        proofArtifacts: {
          ...prev.proofArtifacts,
          [roadmapId]: {
            ...currentProofs,
            [itemId]: artifact,
          },
        },
        completedItems: markVerified
          ? {
              ...prev.completedItems,
              [roadmapId]: {
                ...currentCompleted,
                [itemId]: true,
              },
            }
          : prev.completedItems,
        lastActivityAt: {
          ...(prev.lastActivityAt || {}),
          [roadmapId]: new Date().toISOString(),
        },
      };
    });
    showNotice('Project notes saved.');
  };

  const handleSaveGateExamResult = (phaseId: string, result: GateExamResult) => {
    if (!activeRoadmap) return;
    const roadmapId = activeRoadmap.id;
    setState((prev) => {
      const existing = prev.gateExams[roadmapId] || {};
      return {
        ...prev,
        gateExams: {
          ...prev.gateExams,
          [roadmapId]: {
            ...existing,
            [phaseId]: result,
          },
        },
        lastActivityAt: {
          ...(prev.lastActivityAt || {}),
          [roadmapId]: new Date().toISOString(),
        },
      };
    });
  };

  const handleVerifyAllPhaseGates = (phase: RoadmapPhase) => {
    if (!activeRoadmap) return;
    const roadmapId = activeRoadmap.id;
    setState((prev) => {
      const currentCompleted = { ...(prev.completedItems[roadmapId] || {}) };
      for (const gate of phase.competenceGate) {
        currentCompleted[gate.id] = true;
      }
      return {
        ...prev,
        completedItems: {
          ...prev.completedItems,
          [roadmapId]: currentCompleted,
        },
        lastActivityAt: {
          ...(prev.lastActivityAt || {}),
          [roadmapId]: new Date().toISOString(),
        },
      };
    });
    showNotice(`Phase ${formatPhaseNum(phase.index)} capabilities verified.`);
  };

  const handleSelectProfession = (roadmapId: string) => {
    setState((prev) => ({ ...prev, activeProfessionId: roadmapId }));
    setExamPhaseId(null);
    setFocusPhaseId(null);
    setVisiblePhaseId(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCreatedCustomRoadmap = (
    roadmap: ProfessionRoadmap,
    usedFallback?: boolean
  ) => {
    setState((prev) => ({
      ...prev,
      activeProfessionId: roadmap.id,
      customRoadmaps: [roadmap, ...prev.customRoadmaps],
      lastActivityAt: {
        ...(prev.lastActivityAt || {}),
        [roadmap.id]: new Date().toISOString(),
      },
    }));
    setActiveView('roadmap');
    setFocusPhaseId(null);
    setVisiblePhaseId(roadmap.phases[0]?.id || null);
    const fallbackDetail =
      roadmap.fallbackPhaseNumbers && roadmap.fallbackPhaseNumbers.length > 0
        ? ` (Phases ${roadmap.fallbackPhaseNumbers.map(formatPhaseNum).join(', ')})`
        : '';
    showNotice(
      usedFallback
        ? `Built ${roadmap.title} (${roadmap.phases.length} phases) with lighter fallback model${fallbackDetail} — you can refine any phase anytime.`
        : `Built mastery roadmap for ${roadmap.title} (${roadmap.phases.length} phases).`
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteCustomProfession = (roadmapId: string) => {
    const removed = state.customRoadmaps.find((r) => r.id === roadmapId);
    if (!removed) return;
    const previousActiveId = state.activeProfessionId;
    const removedCompleted = state.completedItems[roadmapId];
    const removedProofs = state.proofArtifacts[roadmapId];
    const removedExams = state.gateExams[roadmapId];
    const removedActivity = state.lastActivityAt?.[roadmapId];

    clearGateDraftsForRoadmap(roadmapId);
    if (state.activeProfessionId === roadmapId) {
      setExamPhaseId(null);
    }
    if (
      state.customRoadmaps.filter((r) => r.id !== roadmapId).length === 0 &&
      activeView === 'resources'
    ) {
      setActiveView('roadmap');
    }

    setState((prev) => {
      const remainingCustom = prev.customRoadmaps.filter((r) => r.id !== roadmapId);
      const nextActive =
        prev.activeProfessionId === roadmapId
          ? remainingCustom[0]?.id || ''
          : prev.activeProfessionId;
      const nextCompleted = { ...prev.completedItems };
      delete nextCompleted[roadmapId];
      const nextProofs = { ...prev.proofArtifacts };
      delete nextProofs[roadmapId];
      const nextExams = { ...prev.gateExams };
      delete nextExams[roadmapId];
      const nextActivity = { ...(prev.lastActivityAt || {}) };
      delete nextActivity[roadmapId];
      return {
        ...prev,
        activeProfessionId: nextActive,
        completedItems: nextCompleted,
        proofArtifacts: nextProofs,
        gateExams: nextExams,
        lastActivityAt: nextActivity,
        customRoadmaps: remainingCustom,
      };
    });

    showNotice(`Removed "${removed.title}".`, {
      action: () => {
        setState((prev) => ({
          ...prev,
          activeProfessionId: previousActiveId || removed.id,
          completedItems: removedCompleted
            ? { ...prev.completedItems, [roadmapId]: removedCompleted }
            : prev.completedItems,
          proofArtifacts: removedProofs
            ? { ...prev.proofArtifacts, [roadmapId]: removedProofs }
            : prev.proofArtifacts,
          gateExams: removedExams
            ? { ...prev.gateExams, [roadmapId]: removedExams }
            : prev.gateExams,
          lastActivityAt: removedActivity
            ? { ...(prev.lastActivityAt || {}), [roadmapId]: removedActivity }
            : prev.lastActivityAt,
          customRoadmaps: [removed, ...prev.customRoadmaps.filter((r) => r.id !== removed.id)],
        }));
      },
    });
  };

  const handleRefinePhase = async (
    phase: RoadmapPhase,
    instruction: string
  ): Promise<boolean> => {
    if (!activeRoadmap || refiningPhaseId) return false;
    const roadmapId = activeRoadmap.id;
    const previousExam = state.gateExams[roadmapId]?.[phase.id];
    const previousFallbackPhases = activeRoadmap.fallbackPhaseNumbers;
    const previousFallbackModel = activeRoadmap.fallbackModel;
    setRefiningPhaseId(phase.id);

    try {
      const response = await fetch('/api/roadmap/refine-phase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profession: activeRoadmap.title,
          phase,
          instruction,
          fullPhaseTitles: activeRoadmap.phases.map(
            (p) => `Phase ${p.index}: ${p.title}`
          ),
          projectSpine: activeRoadmap.projectSpine,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.phase) {
        throw new Error(data?.error || 'Could not refine this phase right now.');
      }
      clearGateDraftsForRoadmap(roadmapId, phase.id);
      const updatedPhase = data.phase as RoadmapPhase;
      const previousPhase = phase;
      const usedFallback = Boolean(data.usedFallback);
      const responseFallbackModel =
        typeof data.fallbackModel === 'string' && data.fallbackModel
          ? data.fallbackModel
          : undefined;

      setState((prev) => {
        const nextGateExams = { ...prev.gateExams };
        if (nextGateExams[roadmapId]?.[phase.id]) {
          const updatedRoadmapExams = { ...nextGateExams[roadmapId] };
          delete updatedRoadmapExams[phase.id];
          nextGateExams[roadmapId] = updatedRoadmapExams;
        }
        return {
          ...prev,
          gateExams: nextGateExams,
          customRoadmaps: prev.customRoadmaps.map((rm) => {
            if (rm.id !== roadmapId) return rm;
            const nextPhases = rm.phases.map((p) =>
              p.id === phase.id ? updatedPhase : p
            );
            const nextBaseline = nextPhases.reduce((acc, p) => acc + p.baselineHours, 0);
            const currentFallbacks = rm.fallbackPhaseNumbers || [];
            const nextFallbackPhases = usedFallback
              ? Array.from(new Set([...currentFallbacks, phase.index])).sort((a, b) => a - b)
              : currentFallbacks.filter((num) => num !== phase.index);
            return {
              ...rm,
              baselineHours: nextBaseline,
              phases: nextPhases,
              fallbackPhaseNumbers:
                nextFallbackPhases.length > 0 ? nextFallbackPhases : undefined,
              fallbackModel:
                nextFallbackPhases.length > 0
                  ? responseFallbackModel || rm.fallbackModel
                  : undefined,
            };
          }),
        };
      });

      showNotice(
        usedFallback
          ? `Refined Phase ${formatPhaseNum(phase.index)} using the lighter fallback model (primary model hit API quota).`
          : `Refined Phase ${formatPhaseNum(phase.index)}: ${updatedPhase.title}.`,
        {
          action: () => {
            setState((prev) => ({
              ...prev,
              gateExams: previousExam
                ? {
                    ...prev.gateExams,
                    [roadmapId]: {
                      ...(prev.gateExams[roadmapId] || {}),
                      [phase.id]: previousExam,
                    },
                  }
                : prev.gateExams,
              customRoadmaps: prev.customRoadmaps.map((rm) => {
                if (rm.id !== roadmapId) return rm;
                const restored = rm.phases.map((p) =>
                  p.id === phase.id ? previousPhase : p
                );
                return {
                  ...rm,
                  baselineHours: restored.reduce((acc, p) => acc + p.baselineHours, 0),
                  phases: restored,
                  fallbackPhaseNumbers: previousFallbackPhases,
                  fallbackModel: previousFallbackModel,
                };
              }),
            }));
          },
        }
      );
      return true;
    } catch (err: any) {
      showNotice(err?.message || 'Unable to refine this phase right now.');
      return false;
    } finally {
      setRefiningPhaseId(null);
    }
  };

  const handleRegenerateActiveRoadmap = async () => {
    if (!activeRoadmap || isRegenerating) return;
    const previousRoadmap = activeRoadmap;
    const oldId = previousRoadmap.id;
    const prevCompleted = state.completedItems[oldId];
    const prevProofs = state.proofArtifacts[oldId];
    const prevExams = state.gateExams[oldId];
    const prevActivity = state.lastActivityAt?.[oldId];

    setIsRegenerating(true);
    showNotice(`Rebuilding ${previousRoadmap.title} afresh...`);
    try {
      const data = await runRoadmapJob(
        {
          kind: 'generate',
          profession: previousRoadmap.title,
        },
        (stageLabel) => {
          showNotice(`${previousRoadmap.title}: ${stageLabel}`);
        }
      );
      if (!data?.roadmap) {
        throw new Error('Could not regenerate blueprint. Please try again.');
      }
      const fresh = data.roadmap;
      clearGateDraftsForRoadmap(oldId);
      const stillViewingOld = activeProfessionIdRef.current === oldId;
      setState((prev) => {
        const nextCompleted = { ...prev.completedItems };
        delete nextCompleted[oldId];
        const nextProofs = { ...prev.proofArtifacts };
        delete nextProofs[oldId];
        const nextExams = { ...prev.gateExams };
        delete nextExams[oldId];
        const nextActivity = { ...(prev.lastActivityAt || {}) };
        delete nextActivity[oldId];
        const viewingOldAtCommit = prev.activeProfessionId === oldId;
        return {
          ...prev,
          activeProfessionId: viewingOldAtCommit ? fresh.id : prev.activeProfessionId,
          completedItems: nextCompleted,
          proofArtifacts: nextProofs,
          gateExams: nextExams,
          lastActivityAt: {
            ...nextActivity,
            [fresh.id]: new Date().toISOString(),
          },
          customRoadmaps: [fresh, ...prev.customRoadmaps.filter((r) => r.id !== oldId)],
        };
      });
      if (stillViewingOld) {
        setExamPhaseId(null);
        setFocusPhaseId(null);
      }
      showNotice(
        data.usedFallback
          ? `Rebuilt ${fresh.title} (${fresh.phases.length} phases) using the lighter fallback model (primary model hit API quota).`
          : `Rebuilt ${fresh.title} across ${fresh.phases.length} phases.`,
        {
          action: () => {
            setState((prev) => {
              const nextActivity = { ...(prev.lastActivityAt || {}) };
              delete nextActivity[fresh.id];
              if (prevActivity) {
                nextActivity[oldId] = prevActivity;
              }
              return {
                ...prev,
                activeProfessionId:
                  prev.activeProfessionId === fresh.id ? oldId : prev.activeProfessionId,
                completedItems: prevCompleted
                  ? { ...prev.completedItems, [oldId]: prevCompleted }
                  : prev.completedItems,
                proofArtifacts: prevProofs
                  ? { ...prev.proofArtifacts, [oldId]: prevProofs }
                  : prev.proofArtifacts,
                gateExams: prevExams
                  ? { ...prev.gateExams, [oldId]: prevExams }
                  : prev.gateExams,
                lastActivityAt: nextActivity,
                customRoadmaps: [
                  previousRoadmap,
                  ...prev.customRoadmaps.filter(
                    (r) => r.id !== fresh.id && r.id !== oldId
                  ),
                ],
              };
            });
          },
        }
      );
      if (stillViewingOld) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (err: any) {
      showNotice(err?.message || 'Unable to regenerate blueprint right now.');
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleSelectPhaseFromRail = (phaseId: string) => {
    setActiveView('roadmap');
    setFocusPhaseId(null);
    window.requestAnimationFrame(() => setFocusPhaseId(phaseId));
  };

  const handleVerifyResources = async () => {
    if (!activeRoadmap || isVerifyingLinks) return;
    const flatResources: {
      id: string;
      title: string;
      authorOrSource: string;
      format: string;
      url: string;
    }[] = [];
    for (const phase of activeRoadmap.phases) {
      for (const mod of phase.modules) {
        for (const res of mod.resources) {
          flatResources.push({
            id: res.id,
            title: res.title,
            authorOrSource: res.authorOrSource,
            format: res.format,
            url: res.url,
          });
        }
      }
    }
    if (flatResources.length === 0) return;

    const targetRoadmapId = activeRoadmap.id;
    const previousPhases = activeRoadmap.phases;

    setIsVerifyingLinks(true);
    try {
      const response = await fetch('/api/resources/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resources: flatResources }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.results) {
        throw new Error('Could not verify resource links right now.');
      }

      const results = data.results as Record<
        string,
        { url: string; linkStatus: 'verified' | 'unchecked' }
      >;
      let verifiedCount = 0;
      let uncheckedCount = 0;
      for (const item of flatResources) {
        const updated = results[item.id];
        if (!updated) continue;
        if (updated.linkStatus === 'verified') verifiedCount++;
        else uncheckedCount++;
      }

      setState((prev) => ({
        ...prev,
        customRoadmaps: prev.customRoadmaps.map((rm) => {
          if (rm.id !== targetRoadmapId) return rm;
          return {
            ...rm,
            phases: rm.phases.map((phase) => ({
              ...phase,
              modules: phase.modules.map((mod) => ({
                ...mod,
                resources: mod.resources.map((res) => {
                  const updated = results[res.id];
                  if (!updated) return res;
                  return {
                    ...res,
                    url: updated.url,
                    linkStatus: updated.linkStatus,
                  };
                }),
              })),
            })),
          };
        }),
      }));

      showNotice(
        uncheckedCount > 0
          ? `Verified ${verifiedCount} live links · ${uncheckedCount} could not be verified (kept as unverified).`
          : `All ${verifiedCount} resource links verified live.`,
        {
          action: () => {
            setState((prev) => ({
              ...prev,
              customRoadmaps: prev.customRoadmaps.map((rm) =>
                rm.id === targetRoadmapId ? { ...rm, phases: previousPhases } : rm
              ),
            }));
          },
        }
      );
    } catch (err: any) {
      showNotice(err?.message || 'Unable to verify resource links right now.');
    } finally {
      setIsVerifyingLinks(false);
    }
  };

  const handleResetProfessionProgress = () => {
    if (!activeRoadmap) return;
    const roadmapId = activeRoadmap.id;
    const prevCompleted = state.completedItems[roadmapId];
    const prevProofs = state.proofArtifacts[roadmapId];
    const prevExams = state.gateExams[roadmapId];
    const prevActivity = state.lastActivityAt?.[roadmapId];

    clearGateDraftsForRoadmap(roadmapId);
    setState((prev) => {
      const nextCompleted = { ...prev.completedItems };
      delete nextCompleted[roadmapId];
      const nextProofs = { ...prev.proofArtifacts };
      delete nextProofs[roadmapId];
      const nextExams = { ...prev.gateExams };
      delete nextExams[roadmapId];
      const nextActivity = { ...(prev.lastActivityAt || {}) };
      delete nextActivity[roadmapId];
      return {
        ...prev,
        completedItems: nextCompleted,
        proofArtifacts: nextProofs,
        gateExams: nextExams,
        lastActivityAt: nextActivity,
      };
    });

    showNotice(`Reset progress for ${activeRoadmap.title}.`, {
      action: () => {
        setState((prev) => ({
          ...prev,
          completedItems: prevCompleted
            ? { ...prev.completedItems, [roadmapId]: prevCompleted }
            : prev.completedItems,
          proofArtifacts: prevProofs
            ? { ...prev.proofArtifacts, [roadmapId]: prevProofs }
            : prev.proofArtifacts,
          gateExams: prevExams
            ? { ...prev.gateExams, [roadmapId]: prevExams }
            : prev.gateExams,
          lastActivityAt: prevActivity
            ? { ...(prev.lastActivityAt || {}), [roadmapId]: prevActivity }
            : prev.lastActivityAt,
        }));
      },
    });
  };

  const handleExportBackup = () => {
    const payload = JSON.stringify(state, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `canon-roadmap-backup-${dateStamp}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showNotice('Exported blueprints and progress to JSON.');
  };

  const handleImportBackup = (file: File) => {
    const previousState = state;
    const reader = new FileReader();
    reader.onerror = () => {
      showNotice('Could not read the selected file — please try again.');
    };
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const validated = validateAndNormalizeBackup(parsed);
        if (!validated) {
          throw new Error('Invalid backup format');
        }

        clearGateDraftsForRoadmap();
        setState(validated);
        setExamPhaseId(null);
        setFocusPhaseId(null);
        setVisiblePhaseId(null);
        setExpandedPhasesByRoadmap({});
        setActiveView('roadmap');
        showNotice(
          validated.customRoadmaps.length > 0
            ? 'Imported blueprints and study progress.'
            : 'Backup imported, but it contained no saved blueprints.',
          {
            action: () => {
              setState(previousState);
              setExamPhaseId(null);
              setFocusPhaseId(null);
              setVisiblePhaseId(null);
              setExpandedPhasesByRoadmap({});
            },
          }
        );
      } catch {
        showNotice('Could not import file — please select a valid Canon JSON backup.');
      }
    };
    reader.readAsText(file);
  };

  const handleDownloadPdf = () => {
    if (!activeRoadmap || !stats) return;
    try {
      const filename = exportRoadmapToPdf(
        activeRoadmap,
        stats,
        state.pace,
        activeCompletedMap
      );
      showNotice(`Downloaded ${filename}`);
    } catch {
      showNotice('Could not generate the PDF right now. Please try again.');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-ink">
      <TopBar
        activeView={activeView}
        hasActiveBlueprint={Boolean(activeRoadmap)}
        onSelectView={setActiveView}
        onOpenProfessionStudio={() => setStudioOpen(true)}
      />

      {/* Profession Dossier & Collapsible Pace Calibration ONLY on Roadmap tab */}
      {activeRoadmap && stats && activeView === 'roadmap' && (
        <DossierHeader
          roadmap={activeRoadmap}
          pace={state.pace}
          stats={stats}
          isRegenerating={isRegenerating}
          onChangePace={handleChangePace}
          onRegenerateRoadmap={() => void handleRegenerateActiveRoadmap()}
          onDownloadPdf={handleDownloadPdf}
        />
      )}

      {/* Main Content */}
      {activeView === 'principles' && (
        <main className="flex-1 max-w-4xl w-full mx-auto px-5 sm:px-8 py-8 sm:py-10">
          <PrinciplesView activeRoadmapTitle={activeRoadmap?.title} />
        </main>
      )}

      {activeRoadmap && stats ? (
        activeView === 'roadmap' ? (
          <main className="flex-1 max-w-[1320px] w-full mx-auto px-5 sm:px-8 py-8 sm:py-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
              <div className="lg:col-span-8 min-w-0">
                <RoadmapView
                  roadmap={activeRoadmap}
                  stats={stats}
                  completedMap={activeCompletedMap}
                  proofArtifacts={activeProofsMap}
                  gateExams={activeGateExams}
                  lastActivityIso={activeLastActivity}
                  refiningPhaseId={refiningPhaseId}
                  viewMode={roadmapViewMode}
                  onChangeViewMode={setRoadmapViewMode}
                  expandedPhases={expandedPhasesByRoadmap[activeRoadmap.id]}
                  onChangeExpandedPhases={(next) =>
                    setExpandedPhasesByRoadmap((prev) => ({
                      ...prev,
                      [activeRoadmap.id]: next,
                    }))
                  }
                  onToggleItem={handleToggleItem}
                  onSaveProof={handleSaveProof}
                  onOpenGateExam={(phase) => setExamPhaseId(phase.id)}
                  onRefinePhase={handleRefinePhase}
                  onVisiblePhaseChange={setVisiblePhaseId}
                  focusPhaseId={focusPhaseId}
                />
              </div>

              <div className="lg:col-span-4 min-w-0">
                <MarginRail
                  activeRoadmap={activeRoadmap}
                  stats={stats}
                  visiblePhaseId={visiblePhaseId}
                  onSelectPhase={handleSelectPhaseFromRail}
                />
              </div>
            </div>
          </main>
        ) : activeView === 'resources' ? (
          <main className="flex-1 max-w-4xl w-full mx-auto px-5 sm:px-8 py-8 sm:py-10">
            <ResourcesView
              roadmap={activeRoadmap}
              completedMap={activeCompletedMap}
              isVerifyingLinks={isVerifyingLinks}
              onToggleItem={handleToggleItem}
              onVerifyLinks={() => void handleVerifyResources()}
            />
          </main>
        ) : null
      ) : (
        <main
          className={activeView === 'principles' ? 'hidden' : 'flex-1 w-full'}
          aria-hidden={activeView === 'principles'}
        >
          <FreshBlueprintLanding
            onCreatedCustomRoadmap={handleCreatedCustomRoadmap}
            onImportBackup={handleImportBackup}
          />
        </main>
      )}

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-hairline bg-surface">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-ink-muted">
          <p>
            <span className="font-serif font-semibold text-ink">Canon</span> — Prerequisite-ordered mastery syllabi, live-verified resources, and capability checks. Saves locally.
          </p>
          <button
            type="button"
            onClick={() =>
              activeRoadmap ? setStudioOpen(true) : setActiveView('roadmap')
            }
            className="hover:text-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Blueprints &amp; Backup {activeRoadmap ? '(⌘K)' : ''}
          </button>
        </div>
      </footer>

      {/* Profession Studio Modal */}
      <ProfessionStudioModal
        isOpen={studioOpen}
        onClose={() => setStudioOpen(false)}
        allRoadmaps={allRoadmaps}
        activeRoadmapId={activeRoadmap?.id || null}
        pace={state.pace}
        onSelectProfession={handleSelectProfession}
        onCreatedCustomRoadmap={handleCreatedCustomRoadmap}
        onDeleteCustomProfession={handleDeleteCustomProfession}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        onResetProfessionProgress={handleResetProfessionProgress}
      />

      {/* Capability Evaluator Modal */}
      {activeRoadmap && (
        <GateExaminerModal
          isOpen={Boolean(examPhase)}
          roadmap={activeRoadmap}
          phase={examPhase}
          existingResult={examPhase ? activeGateExams[examPhase.id] : undefined}
          onClose={() => setExamPhaseId(null)}
          onSaveResult={handleSaveGateExamResult}
          onVerifyAllPhaseGates={handleVerifyAllPhaseGates}
        />
      )}

      {/* Quiet Transient Notice with Optional Undo */}
      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-[60] max-w-sm px-4 py-3 bg-ink text-white text-xs sm:text-sm rounded-md shadow-lg flex items-center justify-between gap-4"
        >
          <span>{notice.message}</span>
          {notice.onUndo && (
            <button
              type="button"
              onClick={() => {
                notice.onUndo?.();
                setNotice(null);
              }}
              className="font-medium text-blue-200 hover:text-white underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {notice.undoLabel || 'Undo'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
