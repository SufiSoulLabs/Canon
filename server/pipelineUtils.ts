import net from 'node:net';
import { sanitizeExternalUrl } from '../src/utils/safeState.ts';

export function normalizeQuestionType(
  raw: string
): 'Understanding' | 'Diagnosis' | 'Judgment' | 'Transfer' {
  const lower = (raw || '').toLowerCase();
  if (lower.includes('trans')) return 'Transfer';
  if (lower.includes('diag') || lower.includes('debug')) return 'Diagnosis';
  if (lower.includes('judg') || lower.includes('arch')) return 'Judgment';
  return 'Understanding';
}

export function normalizeDimensionName(
  raw: string
): 'Understanding' | 'Execution' | 'Diagnosis' | 'Judgment' | 'Transfer & Adaptability' {
  const lower = (raw || '').toLowerCase();
  if (lower.includes('exec') || lower.includes('perf')) return 'Execution';
  if (lower.includes('diag') || lower.includes('debug')) return 'Diagnosis';
  if (lower.includes('judg') || lower.includes('eval')) return 'Judgment';
  if (lower.includes('trans') || lower.includes('adapt')) return 'Transfer & Adaptability';
  return 'Understanding';
}

export function normalizeRatingLevel(
  raw: string
): 'Emerging' | 'Developing' | 'Capable' | 'Resilient' {
  const lower = (raw || '').toLowerCase();
  if (lower.includes('resil')) return 'Resilient';
  if (lower.includes('capab')) return 'Capable';
  if (lower.includes('devel')) return 'Developing';
  return 'Emerging';
}

export function normalizeGradeVerdict(raw: string): 'Pass' | 'Borderline' | 'Needs Work' {
  const lower = (raw || '').toLowerCase();
  if (lower.includes('pass')) return 'Pass';
  if (lower.includes('border')) return 'Borderline';
  return 'Needs Work';
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

export function normalizeFormat(raw: string): 'Book' | 'Documentation' | 'Course' | 'Practice' {
  const lower = (raw || '').toLowerCase();
  if (lower.includes('book') || lower.includes('paper') || lower.includes('text')) return 'Book';
  if (lower.includes('doc') || lower.includes('manual') || lower.includes('spec')) {
    return 'Documentation';
  }
  if (lower.includes('practice') || lower.includes('lab') || lower.includes('exercise')) {
    return 'Practice';
  }
  return 'Course';
}

export function normalizeArtifactVerdict(raw: string): 'Strong' | 'Acceptable' | 'Needs Refactor' {
  const lower = (raw || '').toLowerCase();
  if (lower.includes('strong')) return 'Strong';
  if (lower.includes('accept')) return 'Acceptable';
  return 'Needs Refactor';
}

export const COMMON_TITLE_STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'of', 'for', 'in', 'on', 'to', 'with', 'from', 'into', 'by',
  'guide', 'guides', 'introduction', 'book', 'edition', 'ed', 'second', 'third', 'fourth',
  'handbook', 'manual', 'principles', 'official', 'documentation', 'docs',
]);

export function significantWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !COMMON_TITLE_STOPWORDS.has(w));
}

export function titlesMatchStrictly(requestedTitle: string, candidateTitle: string): boolean {
  const reqWords = significantWords(requestedTitle);
  const candSet = new Set(significantWords(candidateTitle));
  if (reqWords.length === 0 || candSet.size === 0) return false;
  const matched = reqWords.filter((w) => candSet.has(w)).length;
  return matched / reqWords.length >= 0.75;
}

export function normalizeTitleCacheKey(title: string): string {
  return significantWords(title).sort().join(' ');
}

export function isDisallowedSearchOrRedirectUrl(rawUrl: string): boolean {
  return !sanitizeExternalUrl(rawUrl);
}

export function isVerifiedResource(r: any): boolean {
  return r?.linkStatus === 'verified' && typeof r.url === 'string' && Boolean(sanitizeExternalUrl(r.url));
}

export const GENERIC_PUBLISHER_AUTHOR_RE =
  /o'reilly|press|springer|wiley|mit|google|official|foundation|project/i;

export function authorMatches(requestedAuthor: string, candidateAuthors: string[]): boolean {
  const primaryAuthor = requestedAuthor
    .split(/[,&;/]| and /i)[0]
    .replace(/\(.*?\)/g, '')
    .trim();
  const reqSurname = primaryAuthor.split(/\s+/).pop()?.toLowerCase();
  if (!reqSurname || reqSurname.length < 3) return true;
  if (GENERIC_PUBLISHER_AUTHOR_RE.test(primaryAuthor)) {
    return true;
  }
  if (candidateAuthors.length === 0) return false;
  return candidateAuthors.some((a) => a.toLowerCase().includes(reqSurname));
}

export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!ip) return true;

  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1 or ::ffff:7f00:1
  if (ip.startsWith('::ffff:')) {
    const mapped = ip.slice(7);
    if (net.isIPv4(mapped)) {
      return isPrivateOrReservedIp(mapped);
    }
    const hexParts = mapped.split(':');
    if (hexParts.length === 2) {
      const hi = parseInt(hexParts[0], 16);
      const lo = parseInt(hexParts[1], 16);
      if (Number.isFinite(hi) && Number.isFinite(lo)) {
        const v4 = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
        return isPrivateOrReservedIp(v4);
      }
    }
    return true;
  }

  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    if (a === 169 && b === 254) return true; // Link-local / cloud metadata 169.254.0.0/16
    if (a === 172 && b >= 16 && b <= 31) return true; // Private 172.16.0.0/12
    if (a === 192 && b === 168) return true; // Private 192.168.0.0/16
    if (a === 192 && b === 0) return true; // IETF protocol / TEST-NET
    if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
    if (a >= 224) return true; // Multicast & reserved
    return false;
  }

  if (net.isIPv6(ip)) {
    if (ip === '::' || ip === '::1') return true;
    const firstHextet = parseInt(ip.split(':')[0] || '0', 16);
    if (!Number.isFinite(firstHextet)) return true;
    if ((firstHextet & 0xfe00) === 0xfc00) return true; // Unique local fc00::/7
    if ((firstHextet & 0xffc0) === 0xfe80) return true; // Link-local fe80::/10
    if ((firstHextet & 0xff00) === 0xff00) return true; // Multicast ff00::/8
    return false;
  }

  return true;
}

export function pageTitleMatchesResource(pageTitle: string, expectedTitle: string): boolean {
  const reqWords = significantWords(expectedTitle);
  const pageWords = new Set(significantWords(pageTitle));
  if (reqWords.length === 0 || pageWords.size === 0) return false;
  const matched = reqWords.filter((w) => pageWords.has(w)).length;
  return matched >= 2 || (reqWords.length <= 2 && matched >= 1) || matched / reqWords.length >= 0.5;
}

export function isQuotaExhaustedError(err: any): boolean {
  const status = Number(err?.status || err?.code);
  const msg = String(err?.message || '').toLowerCase();
  return (
    status === 429 ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota') ||
    msg.includes('rate limit')
  );
}

// Only skip retries when the API explicitly reports an exhausted DAILY or zero-limit quota.
// Transient per-minute (RPM) 429s also include "exceeded your current quota", so we MUST retry those.
export function isHardDailyQuotaError(err: any): boolean {
  const status = Number(err?.status || err?.code);
  const msg = String(err?.message || '').toLowerCase();
  return (
    status === 402 ||
    msg.includes('prepayment credits') ||
    msg.includes('perday') ||
    msg.includes('per day') ||
    msg.includes('requestsperday') ||
    msg.includes('limit: 0')
  );
}

export function extractRetryDelayMs(err: any, attempt: number): number {
  const msg = String(err?.message || '');
  const jitter = Math.floor(Math.random() * 600);
  const match = msg.match(/retry\s+(?:in\s+)?(\d+(?:\.\d+)?)\s*s/i);
  if (match) {
    const parsedMs = Math.ceil(Number(match[1]) * 1000) + 300 + jitter;
    if (Number.isFinite(parsedMs) && parsedMs > 0) {
      return Math.min(7000, Math.max(1500, parsedMs));
    }
  }
  return Math.min(7000, 1800 * Math.pow(1.6, attempt) + jitter);
}

export interface FieldLandscapeChecklist {
  year: number;
  foundationalPillars: string[];
  coreSoloPractice: string[];
  orgScaleOrSpecialized: string[];
  supersededApproaches: string[];
}

export function cleanChecklistItems(items: unknown, maxItems = 8): string[] {
  if (!Array.isArray(items)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const cleaned = String(raw || '')
      .replace(/^[-*•\d.)\s]+/, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned.length < 3) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned.slice(0, 180));
    if (out.length >= maxItems) break;
  }
  return out;
}

export function normalizeLandscapeChecklist(raw: any): FieldLandscapeChecklist | null {
  if (!raw || typeof raw !== 'object') return null;
  const year = Number.isInteger(Number(raw.year)) ? Number(raw.year) : new Date().getFullYear();
  const foundationalPillars = cleanChecklistItems(raw.foundationalPillars, 9);
  const coreSoloPractice = cleanChecklistItems(raw.coreSoloPractice, 9);
  const orgScaleOrSpecialized = cleanChecklistItems(raw.orgScaleOrSpecialized, 8);
  const supersededApproaches = cleanChecklistItems(raw.supersededApproaches, 8);
  if (foundationalPillars.length + coreSoloPractice.length < 2) return null;
  return {
    year,
    foundationalPillars,
    coreSoloPractice,
    orgScaleOrSpecialized,
    supersededApproaches,
  };
}

export function parseLandscapeChecklist(rawText: string, year: number): FieldLandscapeChecklist | null {
  if (!rawText || rawText.trim().length < 30) return null;
  type BucketKey = keyof Omit<FieldLandscapeChecklist, 'year'>;
  const buckets: Record<BucketKey, string[]> = {
    foundationalPillars: [],
    coreSoloPractice: [],
    orgScaleOrSpecialized: [],
    supersededApproaches: [],
  };
  const sectionPatterns: Array<[RegExp, BucketKey]> = [
    [/^FOUNDATIONAL[_\s]+PILLARS\s*:?\s*(.*)$/i, 'foundationalPillars'],
    [/^CORE[_\s]+SOLO[_\s]+PRACTICE\s*:?\s*(.*)$/i, 'coreSoloPractice'],
    [/^ORG[_\s]+SCALE[_\s]+OR[_\s]+SPECIALIZED\s*:?\s*(.*)$/i, 'orgScaleOrSpecialized'],
    [/^SUPERSEDED[_\s]+APPROACHES\s*:?\s*(.*)$/i, 'supersededApproaches'],
  ];
  let activeKey: BucketKey | null = null;

  for (const rawLine of rawText.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const normalizedHeading = trimmed
      .replace(/^[#*\s\d.)_-]+/, '')
      .replace(/[*`]+/g, '')
      .replace(/_+$/g, '')
      .trim();

    let matchedSection = false;
    for (const [pattern, key] of sectionPatterns) {
      const m = normalizedHeading.match(pattern);
      if (m) {
        activeKey = key;
        const inlineRemainder = (m[1] || '').trim();
        if (
          inlineRemainder.length >= 3 &&
          !/^none\b/i.test(inlineRemainder) &&
          !/^\([^)]*\)$/.test(inlineRemainder)
        ) {
          buckets[key].push(inlineRemainder);
        }
        matchedSection = true;
        break;
      }
    }
    if (matchedSection || !activeKey) continue;

    const item = trimmed
      .replace(/^[-*•]+\s*/, '')
      .replace(/^\d+[.)]\s*/, '')
      .replace(/\*\*/g, '')
      .trim();
    if (item.length < 3 || /^none\b/i.test(item)) continue;
    buckets[activeKey].push(item);
  }

  return normalizeLandscapeChecklist({ year, ...buckets });
}

export function formatLandscapeChecklist(checklist?: FieldLandscapeChecklist | null): string {
  if (!checklist) return '';
  const sections: string[] = [
    `LIVE-GROUNDED ${checklist.year} SOLO-LEARNER LANDSCAPE SIGNAL (ranked most essential first — curated signal, NOT a shopping list):`,
  ];
  if (checklist.foundationalPillars.length > 0) {
    sections.push(
      'FOUNDATIONAL_PILLARS (load-bearing prerequisites & classical bridges):',
      ...checklist.foundationalPillars.map((item, idx) => `  ${idx + 1}. ${item}`)
    );
  }
  if (checklist.coreSoloPractice.length > 0) {
    sections.push(
      `CORE_SOLO_PRACTICE (essential ${checklist.year} hands-on solo methods & open tools):`,
      ...checklist.coreSoloPractice.map((item, idx) => `  ${idx + 1}. ${item}`)
    );
  }
  if (checklist.orgScaleOrSpecialized.length > 0) {
    sections.push(
      'ORG_SCALE_OR_SPECIALIZED (banned as standalone phases/modules; at most 1–2 mechanism-only literacy topics):',
      ...checklist.orgScaleOrSpecialized.map((item, idx) => `  ${idx + 1}. ${item}`)
    );
  }
  if (checklist.supersededApproaches.length > 0) {
    sections.push(
      `SUPERSEDED_APPROACHES (do not teach as current ${checklist.year} applied/frontier practice; classical bridges allowed in earlier phases):`,
      ...checklist.supersededApproaches.map((item, idx) => `  ${idx + 1}. ${item}`)
    );
  }
  return sections.join('\n');
}

export function normalizeOutline(parsed: any, fallbackTitle: string) {
  const rawPhases: any[] = Array.isArray(parsed?.phases) ? parsed.phases.slice(0, 12) : [];
  const phases = rawPhases.map((p, idx) => {
    const phaseNumber = idx + 1;
    const prerequisitePhaseNumbers = Array.isArray(p?.prerequisitePhaseNumbers)
      ? p.prerequisitePhaseNumbers
          .map(Number)
          .filter((n: number) => Number.isInteger(n) && n >= 1 && n < phaseNumber)
      : [];
    const plannedModules = Array.isArray(p?.plannedModules)
      ? p.plannedModules.slice(0, 5).map((m: any, mIdx: number) => ({
          title: String(m?.title || `Module ${mIdx + 1}`).trim(),
          coreScope: String(m?.coreScope || '').trim(),
        }))
      : [];
    return {
      phaseNumber,
      title: String(p?.title || `Phase ${phaseNumber}`).trim(),
      subtitle: String(p?.subtitle || '').trim(),
      objective: String(p?.objective || '').trim(),
      prerequisitePhaseNumbers,
      baselineHours: Math.max(10, Math.round(Number(p?.baselineHours) || 160)),
      plannedModules,
      projectDirection: String(p?.projectDirection || '').trim(),
    };
  });

  const projectSpine = Array.isArray(parsed?.projectSpine)
    ? parsed.projectSpine
        .slice(0, 3)
        .map((item: any) => ({
          artifactName: String(item?.artifactName || '').trim(),
          arcSummary: String(item?.arcSummary || '').trim(),
          phaseMilestones: Array.isArray(item?.phaseMilestones)
            ? item.phaseMilestones.map((m: any) => String(m || '').trim()).filter(Boolean)
            : [],
        }))
        .filter((item: any) => item.artifactName && item.phaseMilestones.length > 0)
    : undefined;

  const landscapeChecklist = normalizeLandscapeChecklist(parsed?.landscapeChecklist);
  const groundingUnavailable = Boolean(parsed?.groundingUnavailable);

  return {
    title: String(parsed?.title || fallbackTitle).trim(),
    domain: String(parsed?.domain || 'Custom Discipline').trim(),
    tagline: String(parsed?.tagline || '').trim(),
    competenceOutcome: String(parsed?.competenceOutcome || '').trim(),
    ...(projectSpine && projectSpine.length > 0 ? { projectSpine } : {}),
    ...(landscapeChecklist ? { landscapeChecklist } : {}),
    ...(groundingUnavailable ? { groundingUnavailable: true } : {}),
    phases,
  };
}

export function normalizePhaseContent(
  phaseId: string,
  rawModules: any[],
  rawProjects: any[],
  rawGates: any[],
  idPrefix = ''
) {
  const modPrefix = idPrefix ? `rm${idPrefix}-` : 'm';
  const projPrefix = idPrefix ? `rproj${idPrefix}-` : 'proj';
  const gatePrefix = idPrefix ? `rg${idPrefix}-` : 'g';

  return {
    modules: rawModules.map((mod: any, mIdx: number) => {
      const modId = `${phaseId}-${modPrefix}${mIdx + 1}`;
      return {
        id: modId,
        title: String(mod.title || `Module ${mIdx + 1}`),
        summary: String(mod.summary || ''),
        misconceptionTrap: String(mod.misconceptionTrap || '').trim() || undefined,
        topics: (Array.isArray(mod.topics) ? mod.topics : []).map((topic: any, tIdx: number) => ({
          id: `${modId}-t${tIdx + 1}`,
          label: String(topic.label || ''),
          detail: String(topic.detail || ''),
        })),
        resources: (Array.isArray(mod.resources) ? mod.resources : []).map(
          (resItem: any, rIdx: number) => ({
            id: `${modId}-r${rIdx + 1}`,
            title: String(resItem.title || 'Reference Resource'),
            authorOrSource: String(resItem.authorOrSource || 'Official Source'),
            format: normalizeFormat(String(resItem.format || '')),
            lengthNote: String(resItem.lengthNote || '').trim() || undefined,
            isFree: Boolean(resItem.isFree),
            costNote: String(resItem.costNote || (resItem.isFree ? 'Free' : 'Paid')),
            estimatedHours: Math.max(1, Math.round(Number(resItem.estimatedHours) || 15)),
            url: sanitizeExternalUrl(String(resItem.url || '')),
            whyThisResource: String(resItem.whyThisResource || ''),
          })
        ),
      };
    }),
    projects: (Array.isArray(rawProjects) ? rawProjects : []).map(
      (proj: any, projIdx: number) => ({
        id: `${phaseId}-${projPrefix}${projIdx + 1}`,
        title: String(proj.title || `Project ${projIdx + 1}`),
        brief: String(proj.brief || ''),
        deliverables: Array.isArray(proj.deliverables) ? proj.deliverables.map(String) : [],
        skillsProven: Array.isArray(proj.skillsProven) ? proj.skillsProven.map(String) : [],
      })
    ),
    competenceGate: (Array.isArray(rawGates) ? rawGates : []).map(
      (gate: any, gIdx: number) => ({
        id: `${phaseId}-${gatePrefix}${gIdx + 1}`,
        statement: String(gate.statement || ''),
      })
    ),
  };
}

export function normalizeExpandedPhase(roadmapId: string, outline: any, detail: any, pIdx: number) {
  const phaseNum = pIdx + 1;
  const phaseId = `${roadmapId}-p${phaseNum}`;
  const plannedList: any[] = Array.isArray(outline.plannedModules) ? outline.plannedModules : [];

  const validDetailModules = Array.isArray(detail?.modules)
    ? detail.modules.filter(
        (m: any) =>
          (Array.isArray(m?.topics) && m.topics.length > 0) ||
          (Array.isArray(m?.resources) && m.resources.length > 0)
      )
    : [];

  const rawModules =
    validDetailModules.length > 0
      ? validDetailModules
      : plannedList.map((pm: any) => ({
          title: pm.title,
          summary: pm.coreScope,
          topics: [{ label: pm.title, detail: pm.coreScope }],
          resources: [],
        }));

  const prerequisitePhaseNumbers = Array.isArray(outline.prerequisitePhaseNumbers)
    ? outline.prerequisitePhaseNumbers
        .map(Number)
        .filter((n: number) => Number.isInteger(n) && n >= 1 && n < phaseNum)
    : [];

  return {
    id: phaseId,
    index: phaseNum,
    title: String(outline.title || `Phase ${phaseNum}`),
    subtitle: String(outline.subtitle || ''),
    objective: String(outline.objective || ''),
    prerequisitePhaseNumbers,
    baselineHours: Math.max(10, Math.round(Number(outline.baselineHours) || 180)),
    ...normalizePhaseContent(phaseId, rawModules, detail?.projects, detail?.competenceGate),
  };
}

export function canonicalizeUrlForDedup(raw: string): string {
  try {
    const parsed = new URL(raw.trim());
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const pathname = parsed.pathname.replace(/\/+$/, '') || '/';
    return `${host}${pathname}${parsed.search}`;
  } catch {
    return raw.trim().toLowerCase().replace(/\/+$/, '');
  }
}

// Deterministic post-repair URL deduplication: removes duplicate resources that resolved
// to the exact same canonical URL during Pass 2/3 repair (Books may still repeat across modules).
export function deduplicateRoadmapUrlsPostRepair(phases: any[]) {
  const seenNonBookUrls = new Set<string>();
  for (const phase of phases) {
    for (const mod of phase.modules || []) {
      const list: any[] = Array.isArray(mod.resources) ? mod.resources : [];
      if (list.length <= 1) {
        if (list[0]?.url && list[0]?.format !== 'Book') {
          seenNonBookUrls.add(canonicalizeUrlForDedup(String(list[0].url)));
        }
        continue;
      }

      const seenInModule = new Set<string>();
      const kept: any[] = [];
      for (const res of list) {
        const url = String(res?.url || '').trim();
        if (!url) {
          kept.push(res);
          continue;
        }
        const urlKey = canonicalizeUrlForDedup(url);
        if (seenInModule.has(urlKey)) continue;
        if (res?.format !== 'Book' && seenNonBookUrls.has(urlKey)) continue;
        seenInModule.add(urlKey);
        if (res?.format !== 'Book') {
          seenNonBookUrls.add(urlKey);
        }
        kept.push(res);
      }
      mod.resources = kept.length > 0 ? kept : list.slice(0, 1);
    }
  }
}

// Deterministic guardrail: enforce <=100p book slice labeling, sanity-clamp extreme single-resource outliers,
// and expand phase.baselineHours upward (NEVER squashing honest resource hours downward!) so study stays ~40–55%
// and hands-on projects, debugging, and capability evaluation keep ~45–60% of every phase.
export function enforcePhaseResourceBalance(phase: any) {
  const resources: any[] = [];
  for (const mod of phase.modules || []) {
    for (const r of mod.resources || []) {
      const rawHours = Math.round(Number(r.estimatedHours) || 12);
      if (r.format === 'Book') {
        const note = String(r.lengthNote || '').trim();
        if (!note) {
          r.lengthNote = 'Selected core sections (≤100p)';
        } else {
          const pageMatch = note.match(/(?:~|≈)?\s*(\d{3,4})\s*(?:p\b|pp\b|pages?)/i);
          if (pageMatch && Number(pageMatch[1]) > 100 && !note.includes('≤100')) {
            r.lengthNote = `${note} (focus on core ≤100p)`;
          }
        }
        r.estimatedHours = Math.min(35, Math.max(6, rawHours));
      } else if (r.format === 'Course') {
        r.estimatedHours = Math.min(90, Math.max(6, rawHours));
      } else if (r.format === 'Practice') {
        r.estimatedHours = Math.min(45, Math.max(6, rawHours));
      } else {
        // Documentation, seminal papers, industry standards
        r.estimatedHours = Math.min(35, Math.max(4, rawHours));
      }
      resources.push(r);
    }
  }
  if (resources.length === 0) return;

  const totalResHours = resources.reduce(
    (sum, r) => sum + (Number(r.estimatedHours) || 0),
    0
  );
  if (totalResHours <= 0) return;

  const currentBaseline = Math.max(
    40,
    Math.round((Number(phase.baselineHours) || 180) / 10) * 10
  );
  // Protect ~45% of phase time for hands-on projects, debugging, and capability testing
  const minBaselineFromStudy = Math.ceil((totalResHours / 0.55) / 10) * 10;
  const projectCount = Array.isArray(phase.projects) ? phase.projects.length : 1;
  const minProjectHours = projectCount >= 2 ? 40 : 30;
  const minBaselineWithProjects = Math.ceil((totalResHours + minProjectHours) / 10) * 10;
  const floorBaseline = Math.max(minBaselineFromStudy, minBaselineWithProjects);
  // Also prevent wild stage-1 overestimation leaving >62% unexplained gap
  const ceilingBaseline = Math.max(
    floorBaseline,
    Math.ceil((totalResHours / 0.38) / 10) * 10
  );

  phase.baselineHours = Math.min(Math.max(currentBaseline, floorBaseline), ceilingBaseline);
}

// Deterministic guardrail: strip exact & fuzzy near-duplicate resource titles across phases
// (books may repeat ONLY when scoped to genuinely distinct <=100p topic slices)
export function tokenizeForDedup(raw: string): Set<string> {
  const words = raw
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !COMMON_TITLE_STOPWORDS.has(w));
  return new Set(words);
}

export function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union > 0 ? intersection / union : 0;
}

export function deduplicateRoadmapResources(phases: any[]) {
  const seenEntries: {
    normTitle: string;
    tokens: Set<string>;
    scopeTokens: Set<string>[];
    format: string;
  }[] = [];

  for (const phase of phases) {
    for (const mod of phase.modules || []) {
      const list: any[] = Array.isArray(mod.resources) ? mod.resources : [];
      if (list.length === 0) continue;

      const kept: any[] = [];
      for (const res of list) {
        const rawTitle = String(res.title || '');
        const normTitle = rawTitle
          .toLowerCase()
          .replace(/\([^)]*\)/g, '')
          .replace(/[^a-z0-9]+/g, ' ')
          .trim();
        const titleTokens = tokenizeForDedup(rawTitle);
        const scopeTokens = tokenizeForDedup(String(res.lengthNote || ''));

        if (!normTitle) {
          kept.push(res);
          continue;
        }

        const matched = seenEntries.find((entry) => {
          if (entry.normTitle === normTitle) return true;
          if (entry.tokens.size >= 3 && titleTokens.size >= 3) {
            return jaccardSimilarity(entry.tokens, titleTokens) >= 0.72;
          }
          return false;
        });

        if (!matched) {
          seenEntries.push({
            normTitle,
            tokens: titleTokens,
            scopeTokens: [scopeTokens],
            format: String(res.format || ''),
          });
          kept.push(res);
        } else if (
          String(res.format || '') === 'Book' &&
          scopeTokens.size > 0 &&
          matched.scopeTokens.every((prev) => jaccardSimilarity(prev, scopeTokens) < 0.6)
        ) {
          // Legitimate non-overlapping <=100p section reuse of a seminal textbook
          matched.scopeTokens.push(scopeTokens);
          kept.push(res);
        } else if (kept.length === 0 && list.length === 1) {
          // Never leave a module with zero resources
          kept.push(res);
        }
      }
      mod.resources = kept.length > 0 ? kept : list.slice(0, 1);
    }
  }
}

export function classifyGeminiError(err: any, fallbackMessage: string): { status: number; error: string } {
  const status = Number(err?.status || err?.code);
  const rawMsg = String(err?.message || '');
  const msg = rawMsg.toLowerCase();
  if (status === 402 || msg.includes('prepayment credits')) {
    console.warn('[canon] Gemini API 402: prepayment credits depleted.');
    return {
      status: 402,
      error:
        'Your Gemini API prepayment credits are depleted. Top up billing or attach another Gemini API key in Settings > Secrets to continue generating roadmaps.',
    };
  }
  if (status === 403 || status === 400) {
    console.warn(`[canon] Gemini API ${status}:`, rawMsg.slice(0, 240));
    return {
      status,
      error:
        'API authentication or request validation failed. Please verify your Gemini API key in Settings > Secrets.',
    };
  }
  if (status === 429 || isQuotaExhaustedError(err)) {
    const retryMatch = rawMsg.match(/retry\s+in\s+([0-9]+h[0-9]+m|[0-9]+m[0-9]+s|[0-9]+(?:\.[0-9]+)?s)/i);
    const retryHint = retryMatch ? ` (resets in ~${retryMatch[1]})` : '';
    console.warn(`[canon] Primary model quota reached (${status || 429})${retryHint}.`);
    return {
      status: 429,
      error: `No model available right now — API quota for the primary model has been reached${retryHint}. Wait for quota reset or attach a billing-enabled Gemini API key in Settings > Secrets.`,
    };
  }
  if (status === 503 || status === 404 || msg.includes('unavailable') || msg.includes('overloaded')) {
    console.warn(`[canon] Primary model temporarily unavailable (${status || 503}).`);
    return {
      status: 503,
      error:
        'No model available right now — the primary model is temporarily unavailable. Please try again in a moment.',
    };
  }
  console.error(fallbackMessage, err);
  return {
    status: 500,
    error: err?.message || fallbackMessage,
  };
}
