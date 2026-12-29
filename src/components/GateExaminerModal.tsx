import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  CapabilityRatingLevel,
  GateExamQuestion,
  GateExamResult,
  ProfessionRoadmap,
  RoadmapPhase,
  formatPhaseNum,
} from '../types/roadmap';

interface GateExaminerModalProps {
  isOpen: boolean;
  roadmap: ProfessionRoadmap;
  phase: RoadmapPhase | null;
  existingResult?: GateExamResult;
  onClose: () => void;
  onSaveResult: (phaseId: string, result: GateExamResult) => void;
  onVerifyAllPhaseGates: (phase: RoadmapPhase) => void;
}

type EvaluationMode = 'unassisted' | 'collaborative';

interface GateExamDraft {
  evaluationMode: EvaluationMode;
  questions: GateExamQuestion[];
  answers: Record<string, string>;
  artifactLabel: string;
  artifactContent: string;
  usedFallback?: boolean;
  fallbackModel?: string;
}

function getGateDraftKey(roadmapId: string, phaseId: string): string {
  return `canon_gate_draft_v1:${roadmapId}:${phaseId}`;
}

function readGateDraft(key: string): GateExamDraft | null {
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.questions) || parsed.questions.length === 0) {
      return null;
    }
    return {
      evaluationMode: parsed.evaluationMode === 'collaborative' ? 'collaborative' : 'unassisted',
      questions: parsed.questions,
      answers: parsed.answers && typeof parsed.answers === 'object' ? parsed.answers : {},
      artifactLabel: typeof parsed.artifactLabel === 'string' ? parsed.artifactLabel : '',
      artifactContent: typeof parsed.artifactContent === 'string' ? parsed.artifactContent : '',
      usedFallback: Boolean(parsed.usedFallback),
      fallbackModel:
        typeof parsed.fallbackModel === 'string' && parsed.fallbackModel
          ? parsed.fallbackModel
          : undefined,
    };
  } catch {
    return null;
  }
}

function writeGateDraft(key: string, draft: GateExamDraft) {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(draft));
  } catch {
    // Ignore storage quota / private mode issues quietly
  }
}

export function clearGateDraftsForRoadmap(roadmapId?: string, phaseId?: string) {
  try {
    if (roadmapId && phaseId) {
      window.sessionStorage.removeItem(getGateDraftKey(roadmapId, phaseId));
      return;
    }
    const prefix = roadmapId ? `canon_gate_draft_v1:${roadmapId}:` : 'canon_gate_draft_v1:';
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const key = window.sessionStorage.key(i);
      if (key && key.startsWith(prefix)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore quietly
  }
}

function ratingLevelColor(level: CapabilityRatingLevel): string {
  if (level === 'Resilient') return 'text-forest font-semibold';
  if (level === 'Capable') return 'text-lapis font-semibold';
  if (level === 'Developing') return 'text-ink font-medium';
  return 'text-red-700 font-medium';
}

export function GateExaminerModal({
  isOpen,
  roadmap,
  phase,
  existingResult,
  onClose,
  onSaveResult,
  onVerifyAllPhaseGates,
}: GateExaminerModalProps) {
  const [evaluationMode, setEvaluationMode] = useState<EvaluationMode>('unassisted');
  const [questions, setQuestions] = useState<GateExamQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [artifactLabel, setArtifactLabel] = useState('');
  const [artifactContent, setArtifactContent] = useState('');
  const [result, setResult] = useState<GateExamResult | null>(null);
  const [loadingExam, setLoadingExam] = useState(false);
  const [grading, setGrading] = useState(false);
  const [usedFallback, setUsedFallback] = useState(false);
  const [fallbackModel, setFallbackModel] = useState<string | undefined>(undefined);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);

  const cancelInFlight = () => {
    requestSeqRef.current += 1;
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  };

  useEffect(() => {
    if (!isOpen || !phase) {
      cancelInFlight();
      setLoadingExam(false);
      setGrading(false);
      return;
    }
    setErrorMsg(null);
    setUsedFallback(false);
    setFallbackModel(undefined);
    const savedDraft = readGateDraft(getGateDraftKey(roadmap.id, phase.id));
    if (savedDraft) {
      cancelInFlight();
      setLoadingExam(false);
      setGrading(false);
      setEvaluationMode(savedDraft.evaluationMode);
      setQuestions(savedDraft.questions);
      setAnswers(savedDraft.answers);
      setArtifactLabel(savedDraft.artifactLabel);
      setArtifactContent(savedDraft.artifactContent);
      setUsedFallback(Boolean(savedDraft.usedFallback));
      setFallbackModel(savedDraft.fallbackModel);
      setResult(null);
    } else if (existingResult) {
      cancelInFlight();
      setLoadingExam(false);
      setGrading(false);
      setEvaluationMode(existingResult.evaluationMode || 'unassisted');
      setQuestions(existingResult.questions);
      setAnswers(existingResult.answers);
      setArtifactLabel(existingResult.submittedArtifact?.label || '');
      setArtifactContent(existingResult.submittedArtifact?.content || '');
      setResult(existingResult);
    } else {
      setEvaluationMode('unassisted');
      setQuestions([]);
      setAnswers({});
      setArtifactLabel('');
      setArtifactContent('');
      setResult(null);
      void startNewExam(phase, 'unassisted');
    }

    return () => {
      cancelInFlight();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, phase?.id]);

  // Persist in-progress probes and typed answers so closing/reopening the modal never loses work
  useEffect(() => {
    if (!isOpen || !phase || result || loadingExam || questions.length === 0) return;
    writeGateDraft(getGateDraftKey(roadmap.id, phase.id), {
      evaluationMode,
      questions,
      answers,
      artifactLabel,
      artifactContent,
      usedFallback,
      fallbackModel,
    });
  }, [
    isOpen,
    roadmap.id,
    phase,
    result,
    loadingExam,
    evaluationMode,
    questions,
    answers,
    artifactLabel,
    artifactContent,
    usedFallback,
    fallbackModel,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !grading) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, grading, onClose]);

  const startNewExam = async (
    targetPhase: RoadmapPhase,
    mode: EvaluationMode = evaluationMode
  ) => {
    cancelInFlight();
    clearGateDraftsForRoadmap(roadmap.id, targetPhase.id);
    const seq = requestSeqRef.current;
    const controller = new AbortController();
    abortRef.current = controller;

    setErrorMsg(null);
    setResult(null);
    setQuestions([]);
    setAnswers({});
    setArtifactLabel('');
    setArtifactContent('');
    setEvaluationMode(mode);
    setLoadingExam(true);

    try {
      const response = await fetch('/api/gate/examine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          profession: roadmap.title,
          phaseTitle: targetPhase.title,
          phaseObjective: targetPhase.objective,
          evaluationMode: mode,
          modules: targetPhase.modules.map((m) => ({
            title: m.title,
            topics: m.topics.map((t) => t.label),
          })),
          competenceGate: targetPhase.competenceGate.map((g) => g.statement),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (requestSeqRef.current !== seq) return;
      if (!response.ok || !Array.isArray(data?.questions) || data.questions.length === 0) {
        throw new Error(data?.error || 'Could not generate evaluation probes.');
      }
      setQuestions(data.questions as GateExamQuestion[]);
      setUsedFallback(Boolean(data.usedFallback));
      setFallbackModel(
        typeof data.fallbackModel === 'string' && data.fallbackModel
          ? data.fallbackModel
          : undefined
      );
    } catch (err: any) {
      if (err?.name === 'AbortError' || requestSeqRef.current !== seq) return;
      setErrorMsg(err?.message || 'Unable to launch the Capability Evaluator.');
    } finally {
      if (requestSeqRef.current === seq) {
        abortRef.current = null;
        setLoadingExam(false);
      }
    }
  };

  const handleSubmitAnswers = async (e: FormEvent) => {
    e.preventDefault();
    if (!phase || questions.length === 0) return;

    const unanswered = questions.some((q) => !(answers[q.id] || '').trim());
    if (unanswered) {
      setErrorMsg(
        `Answer all ${questions.length} capability probes before submitting for evaluation.`
      );
      return;
    }

    cancelInFlight();
    const seq = requestSeqRef.current;
    const controller = new AbortController();
    abortRef.current = controller;

    setErrorMsg(null);
    setGrading(true);

    const trimmedArtifact = artifactContent.trim();

    try {
      const response = await fetch('/api/gate/grade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          profession: roadmap.title,
          phaseTitle: phase.title,
          evaluationMode,
          questions,
          answers,
          artifact:
            trimmedArtifact.length >= 20
              ? {
                  label: artifactLabel.trim() || undefined,
                  content: trimmedArtifact,
                }
              : undefined,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (requestSeqRef.current !== seq) return;
      if (!response.ok || !Array.isArray(data?.feedback)) {
        throw new Error(data?.error || 'Could not evaluate your responses.');
      }

      const examResult: GateExamResult = {
        phaseId: phase.id,
        takenAt: new Date().toISOString(),
        evaluationMode,
        passed: Boolean(data.passed),
        overallVerdict: String(data.overallVerdict || ''),
        primaryLimitingFactor: data.primaryLimitingFactor
          ? String(data.primaryLimitingFactor)
          : undefined,
        recommendedIntervention: data.recommendedIntervention
          ? String(data.recommendedIntervention)
          : undefined,
        dimensionRatings: Array.isArray(data.dimensionRatings)
          ? data.dimensionRatings
          : undefined,
        questions,
        answers: { ...answers },
        feedback: data.feedback,
        submittedArtifact:
          trimmedArtifact.length >= 20
            ? {
                label: artifactLabel.trim() || undefined,
                content: trimmedArtifact,
              }
            : undefined,
        artifactAudit: data.artifactAudit || undefined,
      };

      clearGateDraftsForRoadmap(roadmap.id, phase.id);
      setResult(examResult);
      setUsedFallback((prev) => prev || Boolean(data.usedFallback));
      if (typeof data.fallbackModel === 'string' && data.fallbackModel) {
        setFallbackModel(data.fallbackModel);
      }
      onSaveResult(phase.id, examResult);
    } catch (err: any) {
      if (err?.name === 'AbortError' || requestSeqRef.current !== seq) return;
      setErrorMsg(err?.message || 'Evaluation failed. Please try again.');
    } finally {
      if (requestSeqRef.current === seq) {
        abortRef.current = null;
        setGrading(false);
      }
    }
  };

  if (!isOpen || !phase) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gate-examiner-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-ink/45 backdrop-blur-[2px]"
      onClick={() => {
        if (!grading) onClose();
      }}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-white border border-hairline rounded-md shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-hairline flex items-start justify-between gap-4">
          <div className="space-y-2">
            <div>
              <p className="text-xs font-mono tabular-nums text-lapis font-medium">
                Capability Evaluator · Phase {formatPhaseNum(phase.index)}
              </p>
              <h2
                id="gate-examiner-title"
                className="mt-1 font-serif text-2xl font-normal text-ink"
              >
                {phase.title}
              </h2>
              <p className="mt-1 text-xs text-ink-secondary">
                4 diagnostic probes (Understanding, Diagnosis, Judgment, Unfamiliar Transfer) rated across 5 capability dimensions—identifying your primary limiting factor and next intervention.
              </p>
            </div>

            {/* Selective Evaluation Mode Toggle */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <div
                role="group"
                aria-label="Evaluation mode"
                className="inline-flex items-center p-0.5 bg-surface border border-hairline rounded-md"
              >
                <button
                  type="button"
                  disabled={loadingExam || grading}
                  onClick={() => {
                    if (evaluationMode !== 'unassisted' || result) {
                      void startNewExam(phase, 'unassisted');
                    }
                  }}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                    evaluationMode === 'unassisted'
                      ? 'bg-lapis text-white'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  Unassisted Check
                </button>
                <button
                  type="button"
                  disabled={loadingExam || grading}
                  onClick={() => {
                    if (evaluationMode !== 'collaborative' || result) {
                      void startNewExam(phase, 'collaborative');
                    }
                  }}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                    evaluationMode === 'collaborative'
                      ? 'bg-lapis text-white'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  AI-Collaborative Audit
                </button>
              </div>
              <span className="text-[11px] text-ink-muted">
                {evaluationMode === 'unassisted'
                  ? 'Selectively measures internalized mental models & transfer without tools.'
                  : 'Tests problem formulation, output verification & diagnosis alongside AI.'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={grading}
            aria-label="Close Capability Evaluator"
            className="p-2 text-ink-muted hover:text-ink disabled:opacity-40 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 bg-red-50 border border-red-200 rounded-md flex items-start gap-2.5 text-xs sm:text-sm text-red-900"
            >
              <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {usedFallback && !errorMsg && (
            <div
              role="note"
              className="px-3.5 py-2 bg-amber-50/70 border border-amber-200 rounded-md text-xs text-amber-950"
            >
              Primary model hit API quota — this evaluation used the lighter fallback model
              {fallbackModel ? (
                <>
                  {' '}(<span className="font-mono">{fallbackModel}</span>)
                </>
              ) : null}
              .
            </div>
          )}

          {loadingExam && (
            <div className="py-12 text-center space-y-2">
              <Loader2 className="w-5 h-5 animate-spin text-lapis mx-auto" />
              <p className="text-sm font-medium text-ink">
                Preparing 4 {evaluationMode === 'unassisted' ? 'unassisted' : 'AI-collaborative'} capability probes for Phase {formatPhaseNum(phase.index)}...
              </p>
              <p className="text-xs text-ink-secondary">
                Crafting Understanding, Diagnosis, Judgment, and Unfamiliar Transfer checks grounded in this phase’s core skills and projects.
              </p>
            </div>
          )}

          {!loadingExam && questions.length === 0 && !result && (
            <div className="py-6 text-center">
              <button
                type="button"
                onClick={() => void startNewExam(phase, evaluationMode)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-lapis text-white hover:bg-lapis/90 rounded-md transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Try Again
              </button>
            </div>
          )}

          {/* Evaluation Form (Before Grading) */}
          {!loadingExam && questions.length > 0 && !result && (
            <form onSubmit={handleSubmitAnswers} className="space-y-6">
              {questions.map((q, idx) => (
                <div
                  key={q.id}
                  className="p-4 sm:p-5 bg-surface border border-hairline rounded-md space-y-3"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-mono tabular-nums text-lapis font-medium">
                      Probe 0{idx + 1} · {q.type}
                      {q.type === 'Transfer' ? ' (Unfamiliar Context)' : ''}
                    </span>
                  </div>
                  <p className="text-sm sm:text-[15px] text-ink leading-relaxed font-medium">
                    {q.prompt}
                  </p>
                  <textarea
                    rows={4}
                    disabled={grading}
                    value={answers[q.id] || ''}
                    onChange={(e) =>
                      setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                    }
                    placeholder={
                      evaluationMode === 'unassisted'
                        ? 'Write your unassisted reasoning, diagnosis, or adaptation clearly...'
                        : 'Write your problem framing, verification logic, and trade-off judgment...'
                    }
                    className="w-full p-3 text-sm bg-white border border-hairline rounded-md text-ink placeholder:text-ink-muted focus:border-lapis focus:outline-none resize-y disabled:bg-surface"
                  />
                </div>
              ))}

              {/* Optional Work Artifact Verification Input */}
              <div className="p-4 sm:p-5 bg-white border border-hairline rounded-md space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-xs font-mono text-lapis font-medium">
                    Work Artifact Verification (Recommended)
                  </span>
                  <span className="text-[11px] text-ink-muted">
                    Audited for bugs, edge cases &amp; execution quality
                  </span>
                </div>
                <p className="text-xs text-ink-secondary leading-relaxed">
                  Paste real work from your Phase {formatPhaseNum(phase.index)} project—core implementation, analysis, design spec, or written critique—for a candid practitioner audit.
                </p>
                <input
                  type="text"
                  disabled={grading}
                  value={artifactLabel}
                  onChange={(e) => setArtifactLabel(e.target.value)}
                  placeholder="Artifact label (e.g., module, design-spec, financial-model, case-analysis)"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-surface border border-hairline rounded-md text-ink placeholder:text-ink-muted focus:border-lapis focus:outline-none disabled:opacity-60"
                />
                <textarea
                  rows={5}
                  disabled={grading}
                  value={artifactContent}
                  onChange={(e) => setArtifactContent(e.target.value)}
                  placeholder="Paste your work excerpt, design rationale, calculations, or code here (optional, min 20 chars)..."
                  className="w-full p-3 text-xs font-mono bg-surface border border-hairline rounded-md text-ink placeholder:text-ink-muted focus:border-lapis focus:outline-none resize-y disabled:opacity-60"
                />
              </div>

              <div className="flex items-center justify-between gap-4 pt-2 border-t border-hairline">
                <button
                  type="button"
                  disabled={grading}
                  onClick={() => void startNewExam(phase, evaluationMode)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary hover:text-ink disabled:opacity-40 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Generate Fresh Probes</span>
                </button>

                <button
                  type="submit"
                  disabled={grading}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-lapis hover:bg-lapis-hover rounded-md transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {grading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Evaluating Capability Profile...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <span>Evaluate Capability Profile</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* Graded Capability Profile Sheet */}
          {!loadingExam && result && (
            <div className="space-y-6">
              {/* Overall Profile Summary */}
              <div
                className={`p-5 rounded-md border ${
                  result.passed
                    ? 'bg-forest-tint border-forest/30'
                    : 'bg-surface border-hairline-strong'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <CheckCircle2
                      className={`w-5 h-5 ${
                        result.passed ? 'text-forest' : 'text-ink-muted'
                      }`}
                    />
                    <h3 className="font-serif text-lg font-semibold text-ink">
                      {result.passed
                        ? 'Phase Capabilities Verified'
                        : 'Capability Profile Diagnosed — Targeted Work Needed'}
                    </h3>
                  </div>
                  <span className="font-mono tabular-nums text-xs text-ink-muted">
                    {(result.evaluationMode || 'unassisted') === 'unassisted'
                      ? 'Unassisted Check'
                      : 'AI-Collaborative Audit'}{' '}
                    · {new Date(result.takenAt).toLocaleDateString()}
                  </span>
                </div>
                <p className="mt-2 text-sm text-ink leading-relaxed">
                  {result.overallVerdict}
                </p>

                {result.passed && (
                  <div className="mt-4 pt-3 border-t border-forest/20 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-forest font-medium">
                      Solid capability demonstrated across core dimensions and unfamiliar transfer.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onVerifyAllPhaseGates(phase);
                        onClose();
                      }}
                      className="px-4 py-2 text-xs font-medium text-white bg-forest hover:opacity-90 rounded-md transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Mark Phase {formatPhaseNum(phase.index)} Capabilities Verified
                    </button>
                  </div>
                )}
              </div>

              {/* Primary Gap & Next Step Callout */}
              {(result.primaryLimitingFactor || result.recommendedIntervention) && (
                <div className="p-4 sm:p-5 bg-lapis-tint/40 border border-lapis/25 rounded-md space-y-2.5">
                  <p className="text-xs font-mono text-lapis font-medium">
                    Primary Gap &amp; Recommended Next Step
                  </p>
                  {result.primaryLimitingFactor && (
                    <p className="text-sm text-ink leading-relaxed">
                      <span className="font-semibold">Primary Limiting Factor: </span>
                      {result.primaryLimitingFactor}
                    </p>
                  )}
                  {result.recommendedIntervention && (
                    <p className="text-sm text-ink-secondary leading-relaxed">
                      <span className="font-semibold text-forest">
                        Recommended Next Step:{' '}
                      </span>
                      {result.recommendedIntervention}
                    </p>
                  )}
                </div>
              )}

              {/* 5-Dimension Capability Profile */}
              {result.dimensionRatings && result.dimensionRatings.length > 0 && (
                <div className="space-y-3">
                  <p className="text-xs font-medium text-ink-muted">
                    5-Dimension Capability Profile (Emerging → Developing → Capable → Resilient)
                  </p>
                  <div className="divide-y divide-hairline border border-hairline rounded-md bg-white">
                    {result.dimensionRatings.map((dim) => (
                      <div
                        key={dim.dimension}
                        className="p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-2">
                            <span className="text-sm font-semibold text-ink">
                              {dim.dimension}
                            </span>
                            <span
                              className={`text-xs font-mono ${ratingLevelColor(dim.level)}`}
                            >
                              {dim.level}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-ink-secondary leading-relaxed">
                            {dim.evidence}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Artifact Review Audit Card */}
              {result.artifactAudit && (
                <div className="p-4 sm:p-5 bg-surface border border-hairline rounded-md space-y-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b border-hairline">
                    <p className="text-xs font-mono text-lapis font-medium">
                      Work Artifact Review
                      {result.submittedArtifact?.label
                        ? ` · ${result.submittedArtifact.label}`
                        : ''}
                    </p>
                    <span
                      className={`text-xs font-semibold ${
                        result.artifactAudit.verdict === 'Strong'
                          ? 'text-forest'
                          : result.artifactAudit.verdict === 'Acceptable'
                            ? 'text-lapis'
                            : 'text-red-700'
                      }`}
                    >
                      Verdict: {result.artifactAudit.verdict}
                    </span>
                  </div>

                  <p className="text-sm text-ink leading-relaxed">
                    {result.artifactAudit.summary}
                  </p>

                  {result.artifactAudit.criticalFlaws.length > 0 && (
                    <div>
                      <p className="text-xs font-medium text-red-800 mb-1">
                        Flaws, Edge Cases &amp; Risks Caught
                      </p>
                      <ul className="space-y-1 text-xs sm:text-sm text-ink">
                        {result.artifactAudit.criticalFlaws.map((flaw, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <span className="text-red-700 select-none">–</span>
                            <span>{flaw}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {result.artifactAudit.strongPatterns.length > 0 && (
                    <div>
                      <p className="text-xs font-medium text-forest mb-1">
                        Sound Patterns Observed
                      </p>
                      <ul className="space-y-1 text-xs sm:text-sm text-ink-secondary">
                        {result.artifactAudit.strongPatterns.map((pat, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <span className="text-forest select-none">✓</span>
                            <span>{pat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {result.artifactAudit.nextRefactor && (
                    <p className="pt-2 border-t border-hairline text-xs sm:text-sm text-ink">
                      <span className="font-medium text-lapis">Highest-Leverage Next Refactor: </span>
                      {result.artifactAudit.nextRefactor}
                    </p>
                  )}
                </div>
              )}

              {/* Per-Probe Honest Critique */}
              <div className="space-y-4">
                {result.questions.map((q, idx) => {
                  const fb =
                    result.feedback.find((f) => f.questionId === q.id) ||
                    result.feedback[idx];
                  const verdictColor =
                    fb?.verdict === 'Pass'
                      ? 'text-forest'
                      : fb?.verdict === 'Borderline'
                        ? 'text-lapis'
                        : 'text-red-700';

                  return (
                    <div
                      key={q.id}
                      className="p-4 sm:p-5 bg-white border border-hairline rounded-md space-y-3"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-xs font-mono tabular-nums text-ink-muted">
                          0{idx + 1}. {q.type}
                        </span>
                        <span className={`text-xs font-semibold ${verdictColor}`}>
                          Verdict: {fb?.verdict || 'Reviewed'}
                        </span>
                      </div>

                      <p className="text-sm font-medium text-ink leading-relaxed">
                        {q.prompt}
                      </p>

                      <div className="p-3 bg-surface border border-hairline rounded text-xs text-ink-secondary">
                        <span className="font-medium text-ink">Your response: </span>
                        {result.answers[q.id] || '—'}
                      </div>

                      {fb && (
                        <dl className="space-y-2 text-xs sm:text-sm pt-1">
                          <div>
                            <dt className="font-medium text-ink inline">Strengths: </dt>
                            <dd className="text-ink-secondary inline">{fb.strengths}</dd>
                          </div>
                          <div>
                            <dt className="font-medium text-ink inline">Blind Spots: </dt>
                            <dd className="text-ink-secondary inline">{fb.blindSpots}</dd>
                          </div>
                          <div className="pt-1 border-t border-hairline">
                            <dt className="font-medium text-lapis inline">
                              Reference Reasoning:{' '}
                            </dt>
                            <dd className="text-ink inline">{fb.modelInsight}</dd>
                          </div>
                        </dl>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-4 pt-3 border-t border-hairline">
                <button
                  type="button"
                  onClick={() => void startNewExam(phase, evaluationMode)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-ink bg-white border border-hairline hover:border-hairline-strong rounded-md transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Re-Evaluate With Fresh Probes</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-white bg-ink hover:opacity-90 rounded-md cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
