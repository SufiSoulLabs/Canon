import {
  ArtifactAuditResult,
  CapabilityDimensionRating,
  CapabilityRatingLevel,
  CuratedResource,
  FoundationModule,
  GateExamQuestion,
  GateExamQuestionFeedback,
  GateExamResult,
  GateQuestionType,
  ProfessionRoadmap,
  ProjectSpineItem,
  ProofArtifact,
  RoadmapPhase,
  StudyProgressState,
} from '../types/roadmap';

/**
 * Allows only safe external http(s) URLs and rejects search/redirect stubs or dangerous schemes.
 */
export function sanitizeExternalUrl(raw?: string | null): string {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    const lower = trimmed.toLowerCase();
    if (
      lower.includes('google.com/search') ||
      lower.includes('bing.com/search') ||
      lower.includes('duckduckgo.com/?q=') ||
      lower.includes('vertexaisearch.cloud.google.com')
    ) {
      return '';
    }
    return trimmed;
  } catch {
    return '';
  }
}

/**
 * Strips optional markdown code fences and parses model JSON safely without crashing the caller.
 */
export function safeParseModelJson<T>(rawText: string | undefined | null, fallback: T): T {
  if (!rawText || typeof rawText !== 'string') return fallback;
  let cleaned = rawText.trim();
  if (!cleaned) return fallback;

  const fenceMatch = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

function normalizeMatchKey(text: string): string {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Carries over existing IDs from `previousPhase` into `refinedPhase` ONLY on exact normalized
 * title/statement matches (never by index), so refining a phase preserves checked progress and
 * proof notes for kept items without falsely marking newly added items complete.
 */
export function preserveRefinedPhaseIds(
  previousPhase: RoadmapPhase | null | undefined,
  refinedPhase: RoadmapPhase
): RoadmapPhase {
  if (!previousPhase) return refinedPhase;

  const prevModByTitle = new Map<string, FoundationModule>();
  const prevTopicIdByLabel = new Map<string, string>();
  const prevResIdByTitle = new Map<string, string>();

  for (const mod of previousPhase.modules || []) {
    const modKey = normalizeMatchKey(mod.title);
    if (modKey && !prevModByTitle.has(modKey)) {
      prevModByTitle.set(modKey, mod);
    }
    for (const topic of mod.topics || []) {
      const tKey = normalizeMatchKey(topic.label);
      if (tKey && !prevTopicIdByLabel.has(tKey)) {
        prevTopicIdByLabel.set(tKey, topic.id);
      }
    }
    for (const res of mod.resources || []) {
      const rKey = normalizeMatchKey(res.title);
      if (rKey && !prevResIdByTitle.has(rKey)) {
        prevResIdByTitle.set(rKey, res.id);
      }
    }
  }

  const prevProjIdByTitle = new Map<string, string>();
  for (const proj of previousPhase.projects || []) {
    const pKey = normalizeMatchKey(proj.title);
    if (pKey && !prevProjIdByTitle.has(pKey)) {
      prevProjIdByTitle.set(pKey, proj.id);
    }
  }

  const prevGateIdByStmt = new Map<string, string>();
  for (const gate of previousPhase.competenceGate || []) {
    const gKey = normalizeMatchKey(gate.statement);
    if (gKey && !prevGateIdByStmt.has(gKey)) {
      prevGateIdByStmt.set(gKey, gate.id);
    }
  }

  const usedIds = new Set<string>();
  const claimId = (candidate: string | undefined, fallbackId: string): string => {
    if (candidate && !usedIds.has(candidate)) {
      usedIds.add(candidate);
      return candidate;
    }
    usedIds.add(fallbackId);
    return fallbackId;
  };

  return {
    ...refinedPhase,
    modules: (refinedPhase.modules || []).map((mod) => {
      const matchedPrevMod = prevModByTitle.get(normalizeMatchKey(mod.title));
      return {
        ...mod,
        id: claimId(matchedPrevMod?.id, mod.id),
        topics: (mod.topics || []).map((topic) => ({
          ...topic,
          id: claimId(prevTopicIdByLabel.get(normalizeMatchKey(topic.label)), topic.id),
        })),
        resources: (mod.resources || []).map((res) => ({
          ...res,
          id: claimId(prevResIdByTitle.get(normalizeMatchKey(res.title)), res.id),
        })),
      };
    }),
    projects: (refinedPhase.projects || []).map((proj) => ({
      ...proj,
      id: claimId(prevProjIdByTitle.get(normalizeMatchKey(proj.title)), proj.id),
    })),
    competenceGate: (refinedPhase.competenceGate || []).map((gate) => ({
      ...gate,
      id: claimId(prevGateIdByStmt.get(normalizeMatchKey(gate.statement)), gate.id),
    })),
  };
}

function normalizeImportedResource(raw: any, fallbackId: string): CuratedResource | null {
  if (!raw || typeof raw !== 'object' || typeof raw.title !== 'string' || !raw.title.trim()) {
    return null;
  }
  const format =
    raw.format === 'Book' ||
    raw.format === 'Documentation' ||
    raw.format === 'Course' ||
    raw.format === 'Practice'
      ? raw.format
      : 'Documentation';
  const url = sanitizeExternalUrl(raw.url);
  const linkStatus: CuratedResource['linkStatus'] =
    raw.linkStatus === 'verified' && url ? 'verified' : 'unchecked';

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id : fallbackId,
    title: raw.title.trim(),
    authorOrSource:
      typeof raw.authorOrSource === 'string' && raw.authorOrSource.trim()
        ? raw.authorOrSource.trim()
        : 'Official Source',
    format,
    lengthNote:
      typeof raw.lengthNote === 'string' && raw.lengthNote.trim()
        ? raw.lengthNote.trim()
        : undefined,
    isFree: Boolean(raw.isFree),
    costNote:
      typeof raw.costNote === 'string' && raw.costNote.trim()
        ? raw.costNote.trim()
        : raw.isFree
          ? 'Free'
          : 'Paid',
    estimatedHours: Math.max(1, Math.round(Number(raw.estimatedHours) || 10)),
    url,
    whyThisResource: typeof raw.whyThisResource === 'string' ? raw.whyThisResource.trim() : '',
    linkStatus,
  };
}

function normalizeImportedRoadmap(raw: any): ProfessionRoadmap | null {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.id !== 'string' || !raw.id.trim()) return null;
  if (typeof raw.title !== 'string' || !raw.title.trim()) return null;
  if (!Array.isArray(raw.phases) || raw.phases.length === 0) return null;

  const phases: RoadmapPhase[] = [];
  for (let pIdx = 0; pIdx < raw.phases.length; pIdx++) {
    const p = raw.phases[pIdx];
    if (!p || typeof p !== 'object') continue;
    const phaseId = typeof p.id === 'string' && p.id.trim() ? p.id : `${raw.id}-p${pIdx + 1}`;
    const index = Number.isInteger(Number(p.index)) && Number(p.index) > 0 ? Number(p.index) : pIdx + 1;

    const modules: FoundationModule[] = Array.isArray(p.modules)
      ? p.modules
          .filter((m: any) => m && typeof m === 'object')
          .map((m: any, mIdx: number) => {
            const modId =
              typeof m.id === 'string' && m.id.trim() ? m.id : `${phaseId}-m${mIdx + 1}`;
            return {
              id: modId,
              title:
                typeof m.title === 'string' && m.title.trim()
                  ? m.title.trim()
                  : `Module ${mIdx + 1}`,
              summary: typeof m.summary === 'string' ? m.summary : '',
              misconceptionTrap:
                typeof m.misconceptionTrap === 'string' && m.misconceptionTrap.trim()
                  ? m.misconceptionTrap.trim()
                  : undefined,
              topics: Array.isArray(m.topics)
                ? m.topics
                    .filter((t: any) => t && typeof t === 'object' && typeof t.label === 'string')
                    .map((t: any, tIdx: number) => ({
                      id:
                        typeof t.id === 'string' && t.id.trim()
                          ? t.id
                          : `${modId}-t${tIdx + 1}`,
                      label: t.label.trim(),
                      detail: typeof t.detail === 'string' ? t.detail : '',
                    }))
                : [],
              resources: Array.isArray(m.resources)
                ? m.resources
                    .map((r: any, rIdx: number) =>
                      normalizeImportedResource(r, `${modId}-r${rIdx + 1}`)
                    )
                    .filter((r: CuratedResource | null): r is CuratedResource => Boolean(r))
                : [],
            };
          })
      : [];

    const projects = Array.isArray(p.projects)
      ? p.projects
          .filter((proj: any) => proj && typeof proj === 'object' && typeof proj.title === 'string')
          .map((proj: any, projIdx: number) => ({
            id:
              typeof proj.id === 'string' && proj.id.trim()
                ? proj.id
                : `${phaseId}-proj${projIdx + 1}`,
            title: proj.title.trim(),
            brief: typeof proj.brief === 'string' ? proj.brief : '',
            deliverables: Array.isArray(proj.deliverables) ? proj.deliverables.map(String) : [],
            skillsProven: Array.isArray(proj.skillsProven) ? proj.skillsProven.map(String) : [],
          }))
      : [];

    const competenceGate = Array.isArray(p.competenceGate)
      ? p.competenceGate
          .filter((g: any) => g && typeof g === 'object' && typeof g.statement === 'string')
          .map((g: any, gIdx: number) => ({
            id: typeof g.id === 'string' && g.id.trim() ? g.id : `${phaseId}-g${gIdx + 1}`,
            statement: g.statement.trim(),
          }))
      : [];

    phases.push({
      id: phaseId,
      index,
      title:
        typeof p.title === 'string' && p.title.trim() ? p.title.trim() : `Phase ${index}`,
      subtitle: typeof p.subtitle === 'string' ? p.subtitle : '',
      objective: typeof p.objective === 'string' ? p.objective : '',
      prerequisitePhaseNumbers: Array.isArray(p.prerequisitePhaseNumbers)
        ? p.prerequisitePhaseNumbers
            .map(Number)
            .filter((n: number) => Number.isInteger(n) && n >= 1)
        : undefined,
      baselineHours: Math.max(10, Math.round(Number(p.baselineHours) || 120)),
      modules,
      projects,
      competenceGate,
    });
  }

  if (phases.length === 0) return null;

  const projectSpine: ProjectSpineItem[] | undefined = Array.isArray(raw.projectSpine)
    ? raw.projectSpine
        .filter((s: any) => s && typeof s === 'object' && typeof s.artifactName === 'string')
        .map((s: any) => ({
          artifactName: s.artifactName.trim(),
          arcSummary: typeof s.arcSummary === 'string' ? s.arcSummary.trim() : '',
          phaseMilestones: Array.isArray(s.phaseMilestones)
            ? s.phaseMilestones.map((m: unknown) => String(m || '').trim()).filter(Boolean)
            : [],
        }))
        .filter((s: ProjectSpineItem) => Boolean(s.artifactName))
    : undefined;

  return {
    id: raw.id.trim(),
    title: raw.title.trim(),
    domain: typeof raw.domain === 'string' && raw.domain.trim() ? raw.domain.trim() : 'Custom Discipline',
    tagline: typeof raw.tagline === 'string' ? raw.tagline : '',
    competenceOutcome: typeof raw.competenceOutcome === 'string' ? raw.competenceOutcome : '',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : undefined,
    baselineHours: Math.max(
      10,
      Math.round(Number(raw.baselineHours) || phases.reduce((acc, p) => acc + p.baselineHours, 0))
    ),
    projectSpine: projectSpine && projectSpine.length > 0 ? projectSpine : undefined,
    groundingUnavailable: Boolean(raw.groundingUnavailable) || undefined,
    fallbackPhaseNumbers: Array.isArray(raw.fallbackPhaseNumbers)
      ? raw.fallbackPhaseNumbers.map(Number).filter((n: number) => Number.isInteger(n))
      : undefined,
    fallbackModel:
      typeof raw.fallbackModel === 'string' && raw.fallbackModel.trim()
        ? raw.fallbackModel.trim()
        : undefined,
    phases,
  };
}

function sanitizeProofArtifactsMap(
  raw: unknown
): Record<string, Record<string, ProofArtifact>> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, Record<string, ProofArtifact>> = {};
  for (const [rmId, items] of Object.entries(raw as Record<string, unknown>)) {
    if (!items || typeof items !== 'object' || Array.isArray(items)) continue;
    const cleanItems: Record<string, ProofArtifact> = {};
    for (const [itemId, artifact] of Object.entries(items as Record<string, any>)) {
      if (!artifact || typeof artifact !== 'object') continue;
      const safeUrl = sanitizeExternalUrl(artifact.url);
      cleanItems[itemId] = {
        url: safeUrl || undefined,
        summary: typeof artifact.summary === 'string' ? artifact.summary : '',
        updatedAt:
          typeof artifact.updatedAt === 'string'
            ? artifact.updatedAt
            : new Date().toISOString(),
      };
    }
    result[rmId] = cleanItems;
  }
  return result;
}

function sanitizeCompletedItemsMap(
  raw: unknown
): Record<string, Record<string, boolean>> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, Record<string, boolean>> = {};
  for (const [rmId, items] of Object.entries(raw as Record<string, unknown>)) {
    if (!items || typeof items !== 'object' || Array.isArray(items)) continue;
    const cleanItems: Record<string, boolean> = {};
    for (const [itemId, done] of Object.entries(items as Record<string, unknown>)) {
      if (typeof done === 'boolean') {
        cleanItems[itemId] = done;
      }
    }
    result[rmId] = cleanItems;
  }
  return result;
}

const VALID_QUESTION_TYPES = new Set<GateQuestionType>([
  'Understanding',
  'Diagnosis',
  'Judgment',
  'Transfer',
  'Debugging',
  'Architecture',
  'First-Principles',
]);

const VALID_DIMENSIONS = new Set<CapabilityDimensionRating['dimension']>([
  'Understanding',
  'Execution',
  'Diagnosis',
  'Judgment',
  'Transfer & Adaptability',
]);

const VALID_LEVELS = new Set<CapabilityRatingLevel>([
  'Emerging',
  'Developing',
  'Capable',
  'Resilient',
]);

function sanitizeGateExamResult(raw: any, fallbackPhaseId: string): GateExamResult | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (!Array.isArray(raw.questions) || !Array.isArray(raw.feedback)) return null;

  const seenQuestionIds = new Set<string>();
  const questions: GateExamQuestion[] = raw.questions
    .filter((q: any) => q && typeof q === 'object' && typeof q.prompt === 'string' && q.prompt.trim())
    .map((q: any, idx: number) => {
      const candidateId = typeof q.id === 'string' && q.id.trim() ? q.id.trim() : `q${idx + 1}`;
      let id = candidateId;
      let suffix = 2;
      while (seenQuestionIds.has(id)) {
        id = `${candidateId}-${suffix++}`;
      }
      seenQuestionIds.add(id);
      return {
        id,
        type: VALID_QUESTION_TYPES.has(q.type) ? q.type : 'Understanding',
        prompt: q.prompt,
        whatGoodLooksLike: typeof q.whatGoodLooksLike === 'string' ? q.whatGoodLooksLike : '',
      };
    });

  if (questions.length === 0) return null;

  const feedback: GateExamQuestionFeedback[] = raw.feedback
    .filter((f: any) => f && typeof f === 'object')
    .map((f: any, idx: number) => ({
      questionId:
        typeof f.questionId === 'string' && f.questionId.trim()
          ? f.questionId
          : questions[idx]?.id || `q${idx + 1}`,
      verdict:
        f.verdict === 'Pass' || f.verdict === 'Borderline' || f.verdict === 'Needs Work'
          ? f.verdict
          : 'Needs Work',
      strengths: typeof f.strengths === 'string' ? f.strengths : '',
      blindSpots: typeof f.blindSpots === 'string' ? f.blindSpots : '',
      modelInsight: typeof f.modelInsight === 'string' ? f.modelInsight : '',
    }));

  const answers: Record<string, string> = {};
  if (raw.answers && typeof raw.answers === 'object' && !Array.isArray(raw.answers)) {
    for (const [k, v] of Object.entries(raw.answers as Record<string, unknown>)) {
      if (typeof v === 'string') answers[k] = v;
    }
  }

  const seenDimensions = new Set<string>();
  const dimensionRatings: CapabilityDimensionRating[] | undefined = Array.isArray(
    raw.dimensionRatings
  )
    ? raw.dimensionRatings
        .filter((d: any) => d && typeof d === 'object')
        .map((d: any) => ({
          dimension: VALID_DIMENSIONS.has(d.dimension) ? d.dimension : 'Understanding',
          level: VALID_LEVELS.has(d.level) ? d.level : 'Developing',
          evidence: typeof d.evidence === 'string' ? d.evidence : '',
        }))
        .filter((d: CapabilityDimensionRating) => {
          if (seenDimensions.has(d.dimension)) return false;
          seenDimensions.add(d.dimension);
          return true;
        })
        .slice(0, 5)
    : undefined;

  const artifactAudit: ArtifactAuditResult | undefined =
    raw.artifactAudit && typeof raw.artifactAudit === 'object' && !Array.isArray(raw.artifactAudit)
      ? {
          verdict:
            raw.artifactAudit.verdict === 'Strong' ||
            raw.artifactAudit.verdict === 'Acceptable' ||
            raw.artifactAudit.verdict === 'Needs Refactor'
              ? raw.artifactAudit.verdict
              : 'Acceptable',
          summary: typeof raw.artifactAudit.summary === 'string' ? raw.artifactAudit.summary : '',
          criticalFlaws: Array.isArray(raw.artifactAudit.criticalFlaws)
            ? raw.artifactAudit.criticalFlaws.map(String)
            : [],
          strongPatterns: Array.isArray(raw.artifactAudit.strongPatterns)
            ? raw.artifactAudit.strongPatterns.map(String)
            : [],
          nextRefactor:
            typeof raw.artifactAudit.nextRefactor === 'string'
              ? raw.artifactAudit.nextRefactor
              : '',
        }
      : undefined;

  const submittedArtifact =
    raw.submittedArtifact &&
    typeof raw.submittedArtifact === 'object' &&
    typeof raw.submittedArtifact.content === 'string'
      ? {
          label:
            typeof raw.submittedArtifact.label === 'string' && raw.submittedArtifact.label.trim()
              ? raw.submittedArtifact.label.trim()
              : undefined,
          content: raw.submittedArtifact.content,
        }
      : undefined;

  return {
    phaseId:
      typeof raw.phaseId === 'string' && raw.phaseId.trim() ? raw.phaseId : fallbackPhaseId,
    takenAt: typeof raw.takenAt === 'string' ? raw.takenAt : new Date().toISOString(),
    evaluationMode: raw.evaluationMode === 'collaborative' ? 'collaborative' : 'unassisted',
    passed: Boolean(raw.passed),
    overallVerdict: typeof raw.overallVerdict === 'string' ? raw.overallVerdict : '',
    primaryLimitingFactor:
      typeof raw.primaryLimitingFactor === 'string' && raw.primaryLimitingFactor.trim()
        ? raw.primaryLimitingFactor
        : undefined,
    recommendedIntervention:
      typeof raw.recommendedIntervention === 'string' && raw.recommendedIntervention.trim()
        ? raw.recommendedIntervention
        : undefined,
    dimensionRatings:
      dimensionRatings && dimensionRatings.length > 0 ? dimensionRatings : undefined,
    questions,
    answers,
    feedback,
    submittedArtifact,
    artifactAudit,
  };
}

function sanitizeGateExamsMap(
  raw: unknown
): Record<string, Record<string, GateExamResult>> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, Record<string, GateExamResult>> = {};
  for (const [rmId, exams] of Object.entries(raw as Record<string, unknown>)) {
    if (!exams || typeof exams !== 'object' || Array.isArray(exams)) continue;
    const cleanExams: Record<string, GateExamResult> = {};
    for (const [phaseId, exam] of Object.entries(exams as Record<string, unknown>)) {
      const sanitized = sanitizeGateExamResult(exam, phaseId);
      if (sanitized) {
        cleanExams[phaseId] = sanitized;
      }
    }
    if (Object.keys(cleanExams).length > 0) {
      result[rmId] = cleanExams;
    }
  }
  return result;
}

function sanitizeLastActivityMap(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, string> = {};
  for (const [rmId, ts] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof ts === 'string' && ts.trim()) {
      result[rmId] = ts;
    }
  }
  return result;
}

/**
 * Validates and sanitizes persisted or imported StudyProgressState so malformed backups
 * never crash React rendering or poison localStorage.
 */
export function validateAndNormalizeBackup(raw: unknown): StudyProgressState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, any>;
  if (!obj.pace || typeof obj.pace !== 'object') return null;

  const rawRoadmaps = Array.isArray(obj.customRoadmaps) ? obj.customRoadmaps : [];
  const customRoadmaps = rawRoadmaps
    .map(normalizeImportedRoadmap)
    .filter((rm): rm is ProfessionRoadmap => Boolean(rm));

  // Reject backups that declared roadmaps where every single entry was structurally invalid
  if (rawRoadmaps.length > 0 && customRoadmaps.length === 0) {
    return null;
  }

  const savedActiveId =
    typeof obj.activeProfessionId === 'string' ? obj.activeProfessionId : '';
  const activeProfessionId = customRoadmaps.some((r) => r.id === savedActiveId)
    ? savedActiveId
    : customRoadmaps[0]?.id || '';

  const rawHours = Number(obj.pace.hoursPerDay);
  const hoursPerDay = Number.isFinite(rawHours) ? Math.min(10, Math.max(1, rawHours)) : 6;
  const rawDays = Number(obj.pace.daysPerWeek);
  const daysPerWeek = Number.isFinite(rawDays) ? Math.min(6, Math.max(1, Math.round(rawDays))) : 5;

  return {
    activeProfessionId,
    pace: { hoursPerDay, daysPerWeek },
    completedItems: sanitizeCompletedItemsMap(obj.completedItems),
    proofArtifacts: sanitizeProofArtifactsMap(obj.proofArtifacts),
    gateExams: sanitizeGateExamsMap(obj.gateExams),
    lastActivityAt: sanitizeLastActivityMap(obj.lastActivityAt),
    customRoadmaps,
  };
}
