export type ResourceFormat = 'Book' | 'Documentation' | 'Course' | 'Practice';

export type ActiveView = 'roadmap' | 'resources' | 'principles';

export interface PaceConfig {
  hoursPerDay: number;
  daysPerWeek: number;
}

export interface RoadmapOutlineModule {
  title: string;
  coreScope: string;
}

export interface RoadmapOutlinePhase {
  phaseNumber: number;
  title: string;
  subtitle: string;
  objective: string;
  prerequisitePhaseNumbers: number[];
  baselineHours: number;
  plannedModules: RoadmapOutlineModule[];
  projectDirection: string;
}

export interface ProjectSpineItem {
  artifactName: string;
  arcSummary: string;
  phaseMilestones: string[];
}

export interface FieldLandscapeChecklist {
  year: number;
  foundationalPillars: string[];
  coreSoloPractice: string[];
  orgScaleOrSpecialized: string[];
  supersededApproaches: string[];
}

export interface RoadmapOutline {
  title: string;
  domain: string;
  tagline: string;
  competenceOutcome: string;
  projectSpine?: ProjectSpineItem[];
  landscapeChecklist?: FieldLandscapeChecklist;
  groundingUnavailable?: boolean;
  fallbackModel?: string;
  phases: RoadmapOutlinePhase[];
}

export interface CuratedResource {
  id: string;
  title: string;
  authorOrSource: string;
  format: ResourceFormat;
  lengthNote?: string;
  isFree: boolean;
  costNote: string;
  estimatedHours: number;
  url: string;
  whyThisResource: string;
  linkStatus?: 'verified' | 'unchecked';
}

export interface FoundationTopic {
  id: string;
  label: string;
  detail: string;
}

export interface FoundationModule {
  id: string;
  title: string;
  summary: string;
  misconceptionTrap?: string;
  topics: FoundationTopic[];
  resources: CuratedResource[];
}

export interface CapstoneProject {
  id: string;
  title: string;
  brief: string;
  deliverables: string[];
  skillsProven: string[];
}

export interface CompetenceGateCriterion {
  id: string;
  statement: string;
}

export interface RoadmapPhase {
  id: string;
  index: number;
  title: string;
  subtitle: string;
  objective: string;
  prerequisitePhaseNumbers?: number[];
  baselineHours: number;
  modules: FoundationModule[];
  projects: CapstoneProject[];
  competenceGate: CompetenceGateCriterion[];
}

export interface ProofArtifact {
  url?: string;
  summary: string;
  updatedAt: string;
}

export type GateQuestionType =
  | 'Understanding'
  | 'Diagnosis'
  | 'Judgment'
  | 'Transfer'
  | 'Debugging'
  | 'Architecture'
  | 'First-Principles';

export interface GateExamQuestion {
  id: string;
  type: GateQuestionType;
  prompt: string;
  whatGoodLooksLike: string;
}

export interface GateExamQuestionFeedback {
  questionId: string;
  verdict: 'Pass' | 'Borderline' | 'Needs Work';
  strengths: string;
  blindSpots: string;
  modelInsight: string;
}

export type CapabilityRatingLevel =
  | 'Emerging'
  | 'Developing'
  | 'Capable'
  | 'Resilient';

export interface CapabilityDimensionRating {
  dimension:
    | 'Understanding'
    | 'Execution'
    | 'Diagnosis'
    | 'Judgment'
    | 'Transfer & Adaptability';
  level: CapabilityRatingLevel;
  evidence: string;
}

export interface ArtifactAuditResult {
  verdict: 'Strong' | 'Acceptable' | 'Needs Refactor';
  summary: string;
  criticalFlaws: string[];
  strongPatterns: string[];
  nextRefactor: string;
}

export interface GateExamResult {
  phaseId: string;
  takenAt: string;
  evaluationMode?: 'unassisted' | 'collaborative';
  passed: boolean;
  overallVerdict: string;
  primaryLimitingFactor?: string;
  recommendedIntervention?: string;
  dimensionRatings?: CapabilityDimensionRating[];
  questions: GateExamQuestion[];
  answers: Record<string, string>;
  feedback: GateExamQuestionFeedback[];
  submittedArtifact?: {
    label?: string;
    content: string;
  };
  artifactAudit?: ArtifactAuditResult;
}

export interface ProfessionRoadmap {
  id: string;
  title: string;
  domain: string;
  tagline: string;
  competenceOutcome: string;
  createdAt?: string;
  baselineHours: number;
  projectSpine?: ProjectSpineItem[];
  groundingUnavailable?: boolean;
  fallbackPhaseNumbers?: number[];
  fallbackModel?: string;
  phases: RoadmapPhase[];
}

export interface StudyProgressState {
  activeProfessionId: string;
  pace: PaceConfig;
  completedItems: Record<string, Record<string, boolean>>;
  proofArtifacts: Record<string, Record<string, ProofArtifact>>;
  gateExams: Record<string, Record<string, GateExamResult>>;
  lastActivityAt?: Record<string, string>;
  customRoadmaps: ProfessionRoadmap[];
}

export interface NextStudyAction {
  kind: 'topic' | 'project' | 'gate';
  phase: RoadmapPhase;
  itemId: string;
  label: string;
  contextLabel: string;
  detail?: string;
}

export interface PhaseStats {
  scaledHours: number;
  startWeek: number;
  endWeek: number;
  totalCheckable: number;
  completedCheckable: number;
  completionPercent: number;
  gateTotal: number;
  gatePassed: number;
  projectsTotal: number;
  projectsDone: number;
}

export interface RoadmapStats {
  totalScaledHours: number;
  remainingHours: number;
  hoursPerWeek: number;
  totalWeeks: number;
  totalMonths: number;
  realisticMonths: number;
  projectedDateLabel: string;
  completionPercent: number;
  totalTopics: number;
  totalProjects: number;
  completedProjects: number;
  totalGates: number;
  passedGates: number;
  phases: Record<string, PhaseStats>;
}

export function formatPhaseNum(index: number): string {
  return String(index).padStart(2, '0');
}

export function formatDurationRangeLabel(minMonths: number, maxMonths: number): string {
  if (maxMonths >= 24 && minMonths >= 24) {
    return `${(minMonths / 12).toFixed(1)}–${(maxMonths / 12).toFixed(1)} yrs`;
  }
  if (maxMonths >= 24) {
    return `${minMonths.toFixed(1)} mo–${(maxMonths / 12).toFixed(1)} yrs`;
  }
  return `${minMonths.toFixed(1)}–${maxMonths.toFixed(1)} mo`;
}

export function formatRelativeActivity(iso?: string): string | null {
  if (!iso) return null;
  const time = new Date(iso).getTime();
  if (!Number.isFinite(time)) return null;
  const diffMs = Math.max(0, Date.now() - time);
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(time).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function getNextStudyAction(
  roadmap: ProfessionRoadmap,
  completedMap: Record<string, boolean> = {}
): NextStudyAction | null {
  for (const phase of roadmap.phases) {
    for (let mIdx = 0; mIdx < phase.modules.length; mIdx++) {
      const mod = phase.modules[mIdx];
      for (const topic of mod.topics) {
        if (!completedMap[topic.id]) {
          return {
            kind: 'topic',
            phase,
            itemId: topic.id,
            label: topic.label,
            contextLabel: `Phase ${formatPhaseNum(phase.index)} · Module ${phase.index}.${mIdx + 1} · ${mod.title}`,
            detail: topic.detail,
          };
        }
      }
    }

    for (const proj of phase.projects) {
      if (!completedMap[proj.id]) {
        return {
          kind: 'project',
          phase,
          itemId: proj.id,
          label: proj.title,
          contextLabel: `Phase ${formatPhaseNum(phase.index)} · Realistic Project`,
          detail: proj.brief,
        };
      }
    }

    for (const gate of phase.competenceGate) {
      if (!completedMap[gate.id]) {
        return {
          kind: 'gate',
          phase,
          itemId: gate.id,
          label: `Phase ${formatPhaseNum(phase.index)} Capability Evaluation`,
          contextLabel: `Phase ${formatPhaseNum(phase.index)} · Ready to verify`,
          detail: gate.statement,
        };
      }
    }
  }
  return null;
}

export function getPhaseCheckableIds(phase: RoadmapPhase): {
  topicIds: string[];
  projectIds: string[];
  gateIds: string[];
} {
  const topicIds: string[] = [];
  for (const mod of phase.modules) {
    for (const t of mod.topics) topicIds.push(t.id);
  }
  const projectIds = phase.projects.map((p) => p.id);
  const gateIds = phase.competenceGate.map((g) => g.id);
  return { topicIds, projectIds, gateIds };
}

export function computeRoadmapStats(
  roadmap: ProfessionRoadmap,
  pace: PaceConfig,
  completedMap: Record<string, boolean> = {}
): RoadmapStats {
  const effectiveDaysPerWeek = Math.min(6, Math.max(1, pace.daysPerWeek));
  const hoursPerWeek = Math.max(1, pace.hoursPerDay * effectiveDaysPerWeek);

  let cumulativeWeeks = 0;
  let totalScaledHours = 0;
  let completedHours = 0;
  let totalTopics = 0;
  let completedTopics = 0;
  let totalProjects = 0;
  let completedProjects = 0;
  let totalGates = 0;
  let passedGates = 0;

  const phases: Record<string, PhaseStats> = {};

  for (const phase of roadmap.phases) {
    const scaledHours = Math.max(10, Math.round(phase.baselineHours / 10) * 10);
    const durationWeeks = Math.max(1, Math.round(scaledHours / hoursPerWeek));
    const startWeek = cumulativeWeeks + 1;
    const endWeek = cumulativeWeeks + durationWeeks;
    cumulativeWeeks = endWeek;

    const { topicIds, projectIds, gateIds } = getPhaseCheckableIds(phase);
    const doneTopics = topicIds.filter((id) => Boolean(completedMap[id])).length;
    const doneProjects = projectIds.filter((id) => Boolean(completedMap[id])).length;
    const doneGates = gateIds.filter((id) => Boolean(completedMap[id])).length;

    const totalCheckable = topicIds.length + projectIds.length + gateIds.length;
    const completedCheckable = doneTopics + doneProjects + doneGates;
    const ratio = totalCheckable > 0 ? completedCheckable / totalCheckable : 0;

    const phaseCompletedHours = Math.round(scaledHours * ratio);

    phases[phase.id] = {
      scaledHours,
      startWeek,
      endWeek,
      totalCheckable,
      completedCheckable,
      completionPercent: Math.round(ratio * 100),
      gateTotal: gateIds.length,
      gatePassed: doneGates,
      projectsTotal: projectIds.length,
      projectsDone: doneProjects,
    };

    totalScaledHours += scaledHours;
    completedHours += phaseCompletedHours;
    totalTopics += topicIds.length;
    completedTopics += doneTopics;
    totalProjects += projectIds.length;
    completedProjects += doneProjects;
    totalGates += gateIds.length;
    passedGates += doneGates;
  }

  const remainingHours = Math.max(0, totalScaledHours - completedHours);
  const totalWeeks = Math.max(1, Math.ceil(totalScaledHours / hoursPerWeek));
  const remainingWeeks = Math.ceil(remainingHours / hoursPerWeek);
  const totalMonths = Number((totalWeeks / 4.345).toFixed(1));
  const realisticMonths = Number((totalMonths * 1.35).toFixed(1));

  const targetDate = new Date();
  targetDate.setDate(targetDate.getDate() + Math.ceil(remainingWeeks * 1.35) * 7);
  const projectedDateLabel =
    remainingHours === 0
      ? 'Completed'
      : targetDate.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });

  const overallTotal = totalTopics + totalProjects + totalGates;
  const overallDone = completedTopics + completedProjects + passedGates;

  return {
    totalScaledHours,
    remainingHours,
    hoursPerWeek,
    totalWeeks,
    totalMonths,
    realisticMonths,
    projectedDateLabel,
    completionPercent: overallTotal > 0 ? Math.round((overallDone / overallTotal) * 100) : 0,
    totalTopics,
    totalProjects,
    completedProjects,
    totalGates,
    passedGates,
    phases,
  };
}
