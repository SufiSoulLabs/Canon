import { FormEvent, useEffect, useRef, useState } from 'react';
import { ProfessionRoadmap, RoadmapOutline } from '../types/roadmap';
import { runRoadmapJob } from '../utils/roadmapJobs';

export const EXPAND_STEPS = [
  'Curriculum outline & project spine locked',
  'Expanding concrete topics, canonical resources & projects',
  'Live-verifying reference URLs & auditing coherence',
];

export type BuilderPhaseState = 'idle' | 'drafting' | 'revising' | 'expanding';

function deriveExpandStepFromStage(label: string): number {
  if (/verifying|repairing|complete verified|auditing|refining/i.test(label)) {
    return 2;
  }
  return 1;
}

export function useRoadmapBuilder(
  onCreatedCustomRoadmap: (roadmap: ProfessionRoadmap, usedFallback?: boolean) => void,
  onCompleted?: () => void
) {
  const [professionInput, setProfessionInput] = useState('');
  const [outline, setOutline] = useState<RoadmapOutline | null>(null);
  const [revisionNote, setRevisionNote] = useState('');
  const [phaseState, setPhaseState] = useState<BuilderPhaseState>('idle');
  const [expandStep, setExpandStep] = useState(1);
  const [liveStageLabel, setLiveStageLabel] = useState('');
  const [outlineUsedFallback, setOutlineUsedFallback] = useState(false);
  const [outlineFallbackModel, setOutlineFallbackModel] = useState<string | undefined>(
    undefined
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  const startController = () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    return controller;
  };

  const isBusy = phaseState !== 'idle';

  const resetOutline = () => {
    setOutline(null);
    setOutlineUsedFallback(false);
    setOutlineFallbackModel(undefined);
    setRevisionNote('');
    setErrorMsg(null);
    setLiveStageLabel('');
    setExpandStep(1);
  };

  const handleDraftOutline = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = professionInput.trim();
    if (cleaned.length < 2) {
      setErrorMsg('Enter a target profession (at least 2 characters).');
      return;
    }

    const controller = startController();
    setErrorMsg(null);
    setPhaseState('drafting');
    setLiveStageLabel('');

    try {
      const data = await runRoadmapJob(
        { kind: 'outline', profession: cleaned },
        setLiveStageLabel,
        controller.signal
      );
      if (controller.signal.aborted) return;
      if (!data?.outline) {
        throw new Error('Could not draft outline. Please try again.');
      }
      setOutline(data.outline);
      setOutlineUsedFallback(Boolean(data.usedFallback));
      setOutlineFallbackModel(data.fallbackModel || data.outline.fallbackModel);
      setRevisionNote('');
    } catch (err: any) {
      if (err?.name === 'AbortError' || controller.signal.aborted) return;
      setErrorMsg(err?.message || 'Unexpected error while drafting outline.');
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setPhaseState('idle');
        setLiveStageLabel('');
      }
    }
  };

  const handleReviseOutline = async (e: FormEvent) => {
    e.preventDefault();
    if (!outline || !revisionNote.trim()) return;

    const controller = startController();
    setErrorMsg(null);
    setPhaseState('revising');
    setLiveStageLabel('');

    try {
      const data = await runRoadmapJob(
        {
          kind: 'outline',
          profession: outline.title,
          previousOutline: outline,
          revisionNote: revisionNote.trim(),
        },
        setLiveStageLabel,
        controller.signal
      );
      if (controller.signal.aborted) return;
      if (!data?.outline) {
        throw new Error('Could not revise outline. Please try again.');
      }
      setOutline(data.outline);
      setOutlineUsedFallback(Boolean(data.usedFallback));
      setOutlineFallbackModel(data.fallbackModel || data.outline.fallbackModel);
      setRevisionNote('');
    } catch (err: any) {
      if (err?.name === 'AbortError' || controller.signal.aborted) return;
      setErrorMsg(err?.message || 'Unexpected error while revising outline.');
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setPhaseState('idle');
        setLiveStageLabel('');
      }
    }
  };

  const handleExpandRoadmap = async () => {
    if (!outline) return;
    const controller = startController();
    setErrorMsg(null);
    setPhaseState('expanding');
    setExpandStep(1);
    setLiveStageLabel('Expanding phases in parallel with intuition checks & canonical sources...');

    try {
      const data = await runRoadmapJob(
        { kind: 'expand', outline },
        (label) => {
          setLiveStageLabel(label);
          setExpandStep(deriveExpandStepFromStage(label));
        },
        controller.signal
      );
      if (controller.signal.aborted) return;
      if (!data?.roadmap) {
        throw new Error('Could not build full roadmap. Please try again.');
      }
      onCreatedCustomRoadmap(
        data.roadmap,
        Boolean(outlineUsedFallback || data.usedFallback)
      );
      resetOutline();
      setProfessionInput('');
      onCompleted?.();
    } catch (err: any) {
      if (err?.name === 'AbortError' || controller.signal.aborted) return;
      setErrorMsg(err?.message || 'Unexpected error while expanding roadmap.');
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setPhaseState('idle');
        setLiveStageLabel('');
      }
    }
  };

  const totalOutlineHours = outline
    ? outline.phases.reduce((acc, p) => acc + p.baselineHours, 0)
    : 0;

  return {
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
  };
}
