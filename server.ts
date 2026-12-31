import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  preserveRefinedPhaseIds,
  safeParseModelJson,
  sanitizeExternalUrl,
} from './src/utils/safeState.ts';
import {
  authorMatches,
  canonicalizeUrlForDedup,
  classifyGeminiError,
  deduplicateRoadmapResources,
  deduplicateRoadmapUrlsPostRepair,
  enforcePhaseResourceBalance,
  extractRetryDelayMs,
  FieldLandscapeChecklist,
  formatLandscapeChecklist,
  GENERIC_PUBLISHER_AUTHOR_RE,
  isDisallowedSearchOrRedirectUrl,
  isHardDailyQuotaError,
  isPrivateOrReservedIp,
  isQuotaExhaustedError,
  isVerifiedResource,
  normalizeArtifactVerdict,
  normalizeDimensionName,
  normalizeExpandedPhase,
  normalizeFormat,
  normalizeGradeVerdict,
  normalizeLandscapeChecklist,
  normalizeOutline,
  normalizePhaseContent,
  normalizeQuestionType,
  normalizeRatingLevel,
  normalizeTitleCacheKey,
  pageTitleMatchesResource,
  parseLandscapeChecklist,
  significantWords,
  slugify,
  titlesMatchStrictly,
} from './server/pipelineUtils.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

function createGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// ============================================================================
// STAGE 1: Principal Practitioner Curriculum Architecture (High Reasoning)
// Lean, zero-bloat schema focused 100% on choosing the exact right canonical
// curriculum, prerequisite ordering, concrete modules, and sincere depth.
// ============================================================================
const curriculumArchitectureSchema = {
  type: Type.OBJECT,
  properties: {
    title: {
      type: Type.STRING,
      description: 'Canonical title of the target profession.',
    },
    domain: {
      type: Type.STRING,
      description: 'Broad discipline category, 2-3 words.',
    },
    tagline: {
      type: Type.STRING,
      description: 'One crisp, plain-English sentence summarizing the mastery arc.',
    },
    competenceOutcome: {
      type: Type.STRING,
      description:
        '2 concrete sentences describing what an independent practitioner can build, diagnose, and deliver in real-world conditions upon completing this curriculum.',
    },
    projectSpine: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          artifactName: {
            type: Type.STRING,
            description:
              'Concrete name of the flagship compounding artifact evolved across multiple phases.',
          },
          arcSummary: {
            type: Type.STRING,
            description:
              'One crisp sentence on how this solo-runnable artifact matures across phases.',
          },
          phaseMilestones: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description:
              'Ordered evolution contracts formatted as "Phase N: <exact capability/artifact added or hardened>".',
          },
        },
        required: ['artifactName', 'arcSummary', 'phaseMilestones'],
      },
      description: '1 to 2 named longitudinal anchor artifacts evolved across phases.',
    },
    phases: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          phaseNumber: {
            type: Type.INTEGER,
            description: '1-indexed sequential phase number.',
          },
          title: {
            type: Type.STRING,
            description: 'Concrete, canonical discipline or capability phase title.',
          },
          subtitle: {
            type: Type.STRING,
            description: 'One concise line naming the core capability unlocked in this phase.',
          },
          objective: {
            type: Type.STRING,
            description:
              '1-2 concrete sentences stating what the learner can build, explain, and debug after this phase.',
          },
          prerequisitePhaseNumbers: {
            type: Type.ARRAY,
            items: { type: Type.INTEGER },
            description:
              'Earlier phaseNumber(s) required before starting this phase ([] for Phase 1).',
          },
          baselineHours: {
            type: Type.INTEGER,
            description:
              'Realistic active-mastery hours for this phase computed bottom-up from its modules and projects.',
          },
          plannedModules: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: {
                  type: Type.STRING,
                  description:
                    'Specific, concrete concept, method, or craft-problem module title (name the underlying discipline or methodology—never name a module solely after a single tool, library, or harness).',
                },
                coreScope: {
                  type: Type.STRING,
                  description:
                    '1-2 concrete sentences listing the exact mechanisms, theories, workflows, and applied tools/vehicles this module must cover.',
                },
              },
              required: ['title', 'coreScope'],
            },
            description:
              '2 to 4 concrete, cohesive modules (typically 3; 2 only for naturally tight bridge/applied phases).',
          },
          projectDirection: {
            type: Type.STRING,
            description:
              '1-2 sentences outlining a realistic, solo-runnable hands-on project or deliverable.',
          },
        },
        required: [
          'phaseNumber',
          'title',
          'subtitle',
          'objective',
          'prerequisitePhaseNumbers',
          'baselineHours',
          'plannedModules',
          'projectDirection',
        ],
      },
      description:
        'As many prerequisite-ordered phases as genuine mastery requires (typically 6 to 12 phases for deep multi-disciplinary fields, fewer for narrower crafts).',
    },
  },
  required: [
    'title',
    'domain',
    'tagline',
    'competenceOutcome',
    'projectSpine',
    'phases',
  ],
  propertyOrdering: [
    'title',
    'domain',
    'tagline',
    'competenceOutcome',
    'projectSpine',
    'phases',
  ],
};

// ============================================================================
// STAGE 2: Batched Deep Technical & Resource Expansion (Zero Rubric Bloat)
// 100% of tokens dedicated to concrete topics, canonical resources, realistic
// projects, and testable readiness criteria.
// ============================================================================
const phaseExpansionBatchSchema = {
  type: Type.OBJECT,
  properties: {
    phases: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          phaseNumber: {
            type: Type.INTEGER,
            description: 'Exact phaseNumber from the requested outline.',
          },
          modules: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                summary: {
                  type: Type.STRING,
                  description:
                    '1-2 direct sentences explaining what this module builds and why working practitioners depend on it.',
                },
                misconceptionTrap: {
                  type: Type.STRING,
                  description:
                    '1-2 sentences naming the most common false mental model for this module and the concrete reality or counter-example that fixes it.',
                },
                topics: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      label: {
                        type: Type.STRING,
                        description: 'Concrete concept, mechanism, method, or skill.',
                      },
                      detail: {
                        type: Type.STRING,
                        description:
                          '1-2 crisp sentences specifying sub-concepts, edge cases, failure modes, or practice details.',
                      },
                    },
                    required: ['label', 'detail'],
                  },
                  description:
                    '5 to 7 granular, concrete topics ordered from intuition to mechanism and formalism.',
                },
                resources: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      authorOrSource: { type: Type.STRING },
                      format: {
                        type: Type.STRING,
                        description: 'Exactly one of: Book, Documentation, Course, Practice',
                      },
                      lengthNote: {
                        type: Type.STRING,
                        description:
                          'Exact study scope (for Books: topic/section slice <=100p; for non-books: e.g., "Core lecture series + 4 labs", "24-page seminal paper").',
                      },
                      isFree: { type: Type.BOOLEAN },
                      costNote: {
                        type: Type.STRING,
                        description:
                          'Short note like "Free online", "Free interactive labs", or "Paid textbook".',
                      },
                      estimatedHours: {
                        type: Type.INTEGER,
                        description:
                          'Realistic active-study hours (reading/watching + notes + exercises, never passive skimming).',
                      },
                      url: {
                        type: Type.STRING,
                        description:
                          'Canonical HTTPS URL of the official site, book page, course, lab, or paper.',
                      },
                      whyThisResource: {
                        type: Type.STRING,
                        description:
                          '1 concise sentence stating what concrete mental model or intuition this resource builds.',
                      },
                    },
                    required: [
                      'title',
                      'authorOrSource',
                      'format',
                      'lengthNote',
                      'isFree',
                      'costNote',
                      'estimatedHours',
                      'url',
                      'whyThisResource',
                    ],
                  },
                  description:
                    '2 sharp, complementary canonical resources (3rd only if genuinely essential; >=1 free primary resource).',
                },
              },
              required: ['title', 'summary', 'misconceptionTrap', 'topics', 'resources'],
            },
            description: 'Every planned module from this phase expanded in exact order.',
          },
          projects: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                brief: {
                  type: Type.STRING,
                  description:
                    '2-3 concrete sentences defining a realistic, non-trivial solo-runnable project with real constraints.',
                },
                deliverables: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: '4 to 5 concrete, objectively verifiable deliverables.',
                },
                skillsProven: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: '3 to 5 specific capabilities proven by shipping this project.',
                },
              },
              required: ['title', 'brief', 'deliverables', 'skillsProven'],
            },
            description: '1 to 2 realistic, non-trivial solo-runnable hands-on projects.',
          },
          competenceGate: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                statement: {
                  type: Type.STRING,
                  description:
                    'Concrete, falsifiable capability criterion spanning execution, debugging, design judgment, or transfer.',
                },
              },
              required: ['statement'],
            },
            description: '3 to 4 concrete, falsifiable readiness criteria proving phase mastery.',
          },
        },
        required: ['phaseNumber', 'modules', 'projects', 'competenceGate'],
      },
      description: 'Must contain EVERY requested phaseNumber from the batch.',
    },
  },
  required: ['phases'],
};

// ============================================================================
// CAPABILITY EVALUATOR: 4 Multi-Dimensional Probes + 5-Dimension Grading
// ============================================================================
const gateExamineResponseSchema = {
  type: Type.OBJECT,
  properties: {
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          type: {
            type: Type.STRING,
            description: 'Exactly one of: Understanding, Diagnosis, Judgment, Transfer',
          },
          prompt: {
            type: Type.STRING,
            description:
              'A crisp, concrete, realistic scenario or novel problem that cannot be bluffed with vague buzzwords.',
          },
          whatGoodLooksLike: {
            type: Type.STRING,
            description:
              'Concise internal rubric note (1-2 sentences) specifying the key mechanism, fault-isolation step, trade-off, or generalized transfer principle required.',
          },
        },
        required: ['id', 'type', 'prompt', 'whatGoodLooksLike'],
      },
      description:
        'Exactly 4 rigorous capability probes: 1 Understanding, 1 Diagnosis, 1 Judgment, and 1 Transfer (explicit unfamiliar-context problem).',
    },
  },
  required: ['questions'],
};

const gateGradeResponseSchema = {
  type: Type.OBJECT,
  properties: {
    passed: {
      type: Type.BOOLEAN,
      description:
        'True ONLY if the learner demonstrates solid capability across dimensions (at least 3 Pass verdicts or >=3 dimensions at Capable/Resilient, zero Needs Work verdicts across all probes, and if an artifact was submitted, artifactAudit.verdict is not Needs Refactor).',
    },
    overallVerdict: {
      type: Type.STRING,
      description:
        '2 crisp, candid editorial sentences summarizing current capability profile.',
    },
    primaryLimitingFactor: {
      type: Type.STRING,
      description:
        '1 concise sentence pinpointing the single highest-impact gap currently holding back real-world performance.',
    },
    recommendedIntervention: {
      type: Type.STRING,
      description:
        '1 concrete, actionable next step to close that gap.',
    },
    dimensionRatings: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          dimension: {
            type: Type.STRING,
            description:
              'Exactly one of: "Understanding", "Execution", "Diagnosis", "Judgment", "Transfer & Adaptability"',
          },
          level: {
            type: Type.STRING,
            description: 'Exactly one of: "Emerging", "Developing", "Capable", "Resilient"',
          },
          evidence: {
            type: Type.STRING,
            description:
              '1 short sentence citing specific evidence from the learner’s responses or artifact.',
          },
        },
        required: ['dimension', 'level', 'evidence'],
      },
      description:
        'Exactly 5 capability dimension ratings covering Understanding, Execution, Diagnosis, Judgment, and Transfer & Adaptability.',
    },
    feedback: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          questionId: { type: Type.STRING },
          verdict: {
            type: Type.STRING,
            description: 'Exactly one of: Pass, Borderline, Needs Work',
          },
          strengths: {
            type: Type.STRING,
            description: 'What the learner demonstrated accurately (be honest if thin).',
          },
          blindSpots: {
            type: Type.STRING,
            description: 'Specific misconceptions, missing failure modes, or transfer gaps.',
          },
          modelInsight: {
            type: Type.STRING,
            description:
              'Concise 2-sentence reference explanation of how a capable practitioner reasons here.',
          },
        },
        required: ['questionId', 'verdict', 'strengths', 'blindSpots', 'modelInsight'],
      },
    },
    artifactAudit: {
      type: Type.OBJECT,
      properties: {
        verdict: {
          type: Type.STRING,
          description: 'Exactly one of: Strong, Acceptable, Needs Refactor',
        },
        summary: {
          type: Type.STRING,
          description:
            '1-2 crisp sentences evaluating real-world quality, edge-case resilience, and design clarity of the submitted artifact.',
        },
        criticalFlaws: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description:
            'Concrete defects, edge-case failures, risk/reliability holes, or structural anti-patterns spotted directly in the artifact.',
        },
        strongPatterns: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '1-3 genuinely sound craft or domain decisions visible in the artifact.',
        },
        nextRefactor: {
          type: Type.STRING,
          description: 'The single highest-leverage fix or revision to apply next.',
        },
      },
      required: ['verdict', 'summary', 'criticalFlaws', 'strongPatterns', 'nextRefactor'],
    },
  },
  required: [
    'passed',
    'overallVerdict',
    'primaryLimitingFactor',
    'recommendedIntervention',
    'dimensionRatings',
    'feedback',
  ],
};

const MULTI_TENANT_HOSTS = new Set([
  'arxiv.org',
  'github.com',
  'gitlab.com',
  'youtube.com',
  'youtu.be',
  'medium.com',
  'towardsdatascience.com',
  'substack.com',
  'oreilly.com',
  'springer.com',
  'link.springer.com',
  'amazon.com',
  'coursera.org',
  'edx.org',
  'udemy.com',
  'udacity.com',
  'ocw.mit.edu',
  'wikipedia.org',
  'en.wikipedia.org',
  'doi.org',
  'dl.acm.org',
  'ieeexplore.ieee.org',
  'openreview.net',
  'papers.nips.cc',
  'proceedings.neurips.cc',
  'proceedings.mlr.press',
  'aclanthology.org',
  'openlibrary.org',
  'huggingface.co',
  'kaggle.com',
  'colab.research.google.com',
  'books.google.com',
  'scholar.google.com',
  'manning.com',
  'nostarch.com',
  'pragprog.com',
  'mitpress.mit.edu',
  'cambridge.org',
  'wiley.com',
  'pearson.com',
  'elsevier.com',
  'sciencedirect.com',
  'jstor.org',
  'ssrn.com',
  'nber.org',
  'reddit.com',
  'stackoverflow.com',
  'dev.to',
  'hashnode.dev',
]);

async function resolveArxivPaperUrl(title: string): Promise<string | null> {
  const cleanTitle = title.replace(/["']/g, ' ').replace(/\s+/g, ' ').trim();
  if (cleanTitle.length < 5) return null;
  const cleanLower = cleanTitle.toLowerCase();
  const reqWords = significantWords(cleanTitle);
  if (reqWords.length === 0) return null;
  try {
    const query = `ti:"${cleanTitle}"`;
    const resp = await fetch(
      `https://export.arxiv.org/api/query?search_query=${encodeURIComponent(query)}&max_results=3`,
      {
        headers: { 'User-Agent': 'CanonCurriculumApp/1.0 (https://aistudio.google.com)' },
        signal: AbortSignal.timeout(4500),
      }
    );
    if (!resp.ok) return null;
    const xml = await resp.text();
    const entries = xml.match(/<entry>[\s\S]*?<\/entry>/gi) || [];
    for (const entry of entries) {
      const idMatch = entry.match(/<id>(https?:\/\/arxiv\.org\/abs\/[^<]+)<\/id>/i);
      const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/i);
      if (!idMatch || !titleMatch) continue;
      const candTitle = titleMatch[1].replace(/\s+/g, ' ').trim();
      const candLower = candTitle.toLowerCase();
      const candWords = significantWords(candTitle);
      const exactOrSubtitleMatch =
        candLower === cleanLower ||
        candLower.startsWith(`${cleanLower}:`) ||
        cleanLower.startsWith(`${candLower}:`);
      const bidirectionalMatch =
        titlesMatchStrictly(cleanTitle, candTitle) &&
        candWords.length > 0 &&
        reqWords.length / candWords.length >= 0.65;
      if (exactOrSubtitleMatch || bidirectionalMatch) {
        const canonical = idMatch[1]
          .trim()
          .replace(/^http:\/\//i, 'https://')
          .replace(/v\d+$/i, '');
        return canonical;
      }
    }
  } catch {
    // ignore transient lookup failures
  }
  return null;
}

async function resolveOpenLibraryBookUrl(
  title: string,
  authorOrSource: string
): Promise<string | null> {
  const cleanTitle = title.replace(/\(.*?\)/g, '').trim();
  if (cleanTitle.length < 4) return null;
  const primaryAuthor = authorOrSource
    .split(/[,&;/]| and /i)[0]
    .replace(/\(.*?\)/g, '')
    .trim();

  const params = new URLSearchParams({
    title: cleanTitle,
    limit: '4',
  });
  if (primaryAuthor.length >= 3 && !GENERIC_PUBLISHER_AUTHOR_RE.test(primaryAuthor)) {
    params.set('author', primaryAuthor);
  }

  const data = await fetchJsonSafe(
    `https://openlibrary.org/search.json?${params.toString()}`,
    4500
  );
  const docs: any[] = Array.isArray(data?.docs) ? data.docs : [];
  for (const doc of docs) {
    const candTitle = String(doc?.title || '').trim();
    const key = String(doc?.key || '').trim();
    const candAuthors: string[] = Array.isArray(doc?.author_name) ? doc.author_name.map(String) : [];
    if (
      candTitle &&
      key.startsWith('/works/') &&
      titlesMatchStrictly(cleanTitle, candTitle) &&
      authorMatches(authorOrSource, candAuthors)
    ) {
      return `https://openlibrary.org${key}`;
    }
  }
  return null;
}

async function resolveMitOcwUrl(title: string): Promise<string | null> {
  const cleanTitle = title.trim();
  if (cleanTitle.length < 4) return null;
  const data = await fetchJsonSafe(
    `https://api.learn.mit.edu/api/v1/learning_resources_search/?q=${encodeURIComponent(cleanTitle)}&offered_by=ocw&resource_type=course&limit=3`,
    4000
  );
  const results: any[] = Array.isArray(data?.results) ? data.results : [];
  for (const r of results) {
    const candTitle = String(r?.title || '').trim();
    const url = String(r?.url || '').trim();
    if (candTitle && url.startsWith('https://') && titlesMatchStrictly(cleanTitle, candTitle)) {
      return url;
    }
  }
  return null;
}

async function resolveCanonicalBookUrl(
  title: string,
  authorOrSource: string
): Promise<string | null> {
  const cleanTitle = title.trim();
  if (cleanTitle.length < 4) return null;
  const primaryAuthor = authorOrSource
    .split(/[,&;/]| and /i)[0]
    .replace(/\(.*?\)/g, '')
    .trim();

  const params = new URLSearchParams({
    'query.title': cleanTitle,
    filter: 'type:book,type:monograph',
    rows: '4',
    select: 'title,author,URL,DOI',
  });
  if (primaryAuthor.length >= 3) {
    params.set('query.author', primaryAuthor);
  }

  const data = await fetchJsonSafe(
    `https://api.crossref.org/works?${params.toString()}`,
    3500
  );
  const items: any[] = Array.isArray(data?.message?.items) ? data.message.items : [];
  for (const item of items) {
    const candTitle = Array.isArray(item?.title) ? String(item.title[0] || '').trim() : '';
    const candAuthors: string[] = Array.isArray(item?.author)
      ? item.author.map((a: any) => [a?.given, a?.family].filter(Boolean).join(' '))
      : [];
    const url = String(item?.URL || (item?.DOI ? `https://doi.org/${item.DOI}` : '')).trim();
    if (
      candTitle &&
      url.startsWith('https://') &&
      titlesMatchStrictly(cleanTitle, candTitle) &&
      authorMatches(authorOrSource, candAuthors)
    ) {
      return url;
    }
  }

  return await resolveOpenLibraryBookUrl(cleanTitle, authorOrSource);
}

async function isSafePublicHttpUrl(rawUrl: string): Promise<boolean> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
  if (parsed.username || parsed.password) return false;
  if (parsed.port && parsed.port !== '80' && parsed.port !== '443') return false;

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || !host.includes('.')) return false;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return false;
  }

  if (net.isIP(host)) {
    return !isPrivateOrReservedIp(host);
  }

  try {
    const records = await dns.lookup(host, { all: true });
    if (!Array.isArray(records) || records.length === 0) return false;
    return records.every((rec) => !isPrivateOrReservedIp(rec.address));
  } catch {
    return false;
  }
}

// Strict live HTTP reachability check: rejects search URLs, SSRF hosts, 401/404/410/5xx, and timeouts
async function verifyHttpUrlLive(rawUrl: string): Promise<boolean> {
  const cleaned = (rawUrl || '').trim();
  if (!cleaned.startsWith('https://') && !cleaned.startsWith('http://')) return false;
  if (isDisallowedSearchOrRedirectUrl(cleaned)) return false;
  if (!(await isSafePublicHttpUrl(cleaned))) return false;

  const checkMethod = async (method: 'HEAD' | 'GET'): Promise<number> => {
    let currentUrl = cleaned;
    for (let hop = 0; hop <= 4; hop++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      try {
        const headers: Record<string, string> = {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
        };
        if (method === 'GET') {
          headers.Range = 'bytes=0-2047';
        }
        const resp = await fetch(currentUrl, {
          method,
          redirect: 'manual',
          signal: controller.signal,
          headers,
        });
        const status = resp.status;
        const loc = status >= 300 && status < 400 ? resp.headers.get('location') : null;
        await resp.body?.cancel().catch(() => {});

        if (status >= 300 && status < 400) {
          if (!loc) return 0;
          const nextUrl = new URL(loc, currentUrl).toString();
          if (isDisallowedSearchOrRedirectUrl(nextUrl)) return 404;
          if (!(await isSafePublicHttpUrl(nextUrl))) return 0;
          currentUrl = nextUrl;
          continue;
        }
        return status;
      } finally {
        clearTimeout(timer);
      }
    }
    return 0;
  };

  try {
    let status = await checkMethod('HEAD');
    if (
      status === 400 ||
      status === 403 ||
      status === 405 ||
      status === 406 ||
      status === 501
    ) {
      status = await checkMethod('GET');
    }
    return (status >= 200 && status < 300) || status === 403 || status === 429;
  } catch {
    return false;
  }
}

async function readBoundedText(resp: Response, maxBytes: number): Promise<string> {
  if (!resp.body) return '';
  const reader = resp.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: false });
  let totalBytes = 0;
  let result = '';
  try {
    while (totalBytes < maxBytes) {
      const { value, done } = await reader.read();
      if (done || !value) break;
      const remaining = maxBytes - totalBytes;
      const slice = value.byteLength > remaining ? value.subarray(0, remaining) : value;
      result += decoder.decode(slice, { stream: true });
      totalBytes += slice.byteLength;
      if (totalBytes >= maxBytes) break;
    }
    result += decoder.decode();
  } finally {
    await reader.cancel().catch(() => {});
  }
  return result;
}

// Fetch the HTML <title> of a public URL (bounded stream read + SSRF-safe) to verify shallow parent links
async function fetchLivePageTitle(rawUrl: string): Promise<string> {
  const cleaned = (rawUrl || '').trim();
  if (!cleaned.startsWith('https://') && !cleaned.startsWith('http://')) return '';
  if (isDisallowedSearchOrRedirectUrl(cleaned)) return '';
  if (!(await isSafePublicHttpUrl(cleaned))) return '';

  let currentUrl = cleaned;
  for (let hop = 0; hop <= 3; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const resp = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
          Range: 'bytes=0-32767',
        },
      });
      if (resp.status >= 300 && resp.status < 400) {
        const loc = resp.headers.get('location');
        await resp.body?.cancel().catch(() => {});
        if (!loc) return '';
        const nextUrl = new URL(loc, currentUrl).toString();
        if (isDisallowedSearchOrRedirectUrl(nextUrl) || !(await isSafePublicHttpUrl(nextUrl))) {
          return '';
        }
        currentUrl = nextUrl;
        continue;
      }
      if (!resp.ok && resp.status !== 206) {
        await resp.body?.cancel().catch(() => {});
        return '';
      }
      const html = await readBoundedText(resp, 32768);
      const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      if (!match) return '';
      return match[1]
        .replace(/&amp;/gi, '&')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/\s+/g, ' ')
        .trim();
    } catch {
      return '';
    } finally {
      clearTimeout(timer);
    }
  }
  return '';
}

// Verify URL is live AND reject generic bare-root homepages whose <title> does not match the resource
async function isAcceptableLiveUrl(
  rawUrl: string,
  expectedTitle?: string,
  checkLive: (url: string) => Promise<boolean> = verifyHttpUrlLive
): Promise<boolean> {
  const cleaned = (rawUrl || '').trim();
  if (!cleaned || !(await checkLive(cleaned))) return false;
  try {
    const parsed = new URL(cleaned);
    const segments = parsed.pathname.split('/').filter(Boolean);
    if (segments.length === 0 && expectedTitle) {
      const pageTitle = await fetchLivePageTitle(cleaned);
      if (pageTitle && !pageTitleMatchesResource(pageTitle, expectedTitle)) {
        return false;
      }
    }
  } catch {
    // ignore parse edge cases
  }
  return true;
}

// For dedicated official project/doc hosts (never multi-tenant platforms like arxiv/github/oreilly),
// walk up parent directory paths when a deep slug moved/404'd.
// Reject domain-root or 1-segment shallow parent fallbacks unless the page <title> matches the resource,
// letting Pass 3 grounded search locate the exact specific page instead of settling for a generic homepage.
async function tryDedicatedHostParentRecovery(
  rawUrl: string,
  expectedTitle?: string
): Promise<string | null> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (MULTI_TENANT_HOSTS.has(host) || MULTI_TENANT_HOSTS.has(parsed.hostname.toLowerCase())) {
    return null;
  }
  const segments = parsed.pathname.split('/').filter(Boolean);
  if (segments.length === 0) return null;

  const candidates: Array<{ url: string; depth: number }> = [];
  for (let len = segments.length - 1; len >= 1; len--) {
    candidates.push({
      url: `${parsed.origin}/${segments.slice(0, len).join('/')}/`,
      depth: len,
    });
  }
  candidates.push({ url: `${parsed.origin}/`, depth: 0 });

  const checks = await Promise.all(
    candidates.map(async (cand) => {
      if (!(await verifyHttpUrlLive(cand.url))) return null;
      if (cand.depth <= 1) {
        if (!expectedTitle) return null;
        const pageTitle = await fetchLivePageTitle(cand.url);
        if (!pageTitleMatchesResource(pageTitle, expectedTitle)) {
          return null;
        }
      }
      return cand.url;
    })
  );
  return checks.find((u): u is string => Boolean(u)) || null;
}

async function tryDeterministicUrlRecovery(resItem: any): Promise<string | null> {
  const title = String(resItem?.title || '').trim();
  const author = String(resItem?.authorOrSource || '').trim();
  const origUrl = String(resItem?.url || '').trim();
  const format = String(resItem?.format || '');
  const lengthNote = String(resItem?.lengthNote || '');
  const combined = `${title} ${author} ${lengthNote}`;

  // 1. Dedicated project/doc host parent-path walk (fixes moved doc slugs; guards shallow/root links by page title)
  if (origUrl.startsWith('http')) {
    const parentUrl = await tryDedicatedHostParentRecovery(origUrl, title);
    if (parentUrl) return parentUrl;
  }

  // 2. MIT OCW official course API
  if (/\bmit\b|ocw\.mit\.edu|opencourseware/i.test(`${combined} ${origUrl}`)) {
    const mitUrl = await resolveMitOcwUrl(title);
    if (mitUrl && (await verifyHttpUrlLive(mitUrl))) return mitUrl;
  }

  // 3. Crossref + Open Library canonical book lookup (runs BEFORE ArXiv for Books so books never match random preprints)
  if (format === 'Book' || /edition|o'reilly|press|handbook|manual|textbook/i.test(combined)) {
    const bookUrl = await resolveCanonicalBookUrl(title, author);
    if (bookUrl && (await verifyHttpUrlLive(bookUrl))) return bookUrl;
  }

  // 4. ArXiv exact title lookup (ONLY for scholarly papers — never official docs, standards, or books)
  const looksLikeDocOrStandard =
    /\b(documentation|docs|standard|specification|spec|framework|rfc|guide|tutorial|reference manual|handbook|code of practice)\b/i.test(
      combined
    );
  const looksLikeResearchPaper =
    origUrl.includes('arxiv.org') ||
    /\b(et al\.?|paper|preprint|arxiv|journal|proceedings|working paper)\b/i.test(combined) ||
    /^[A-Z][a-z]+ [A-Z][a-z]+,\s*[A-Z][a-z]+ [A-Z][a-z]+/.test(author);

  if (format !== 'Book' && !looksLikeDocOrStandard && looksLikeResearchPaper) {
    const arxivUrl = await resolveArxivPaperUrl(title);
    if (arxivUrl && (await verifyHttpUrlLive(arxivUrl))) return arxivUrl;
  }

  return null;
}

// Batched Gemini Google Search Grounding URL repair (verified live in code before acceptance)
async function repairUrlsWithGroundedSearch(
  ai: GoogleGenAI,
  unresolved: Array<{ key: string; title: string; authorOrSource: string; format: string }>
): Promise<Map<string, string>> {
  const repaired = new Map<string, string>();
  if (unresolved.length === 0) return repaired;

  const titleByKey = new Map<string, string>();
  for (const item of unresolved) {
    titleByKey.set(item.key.toLowerCase(), item.title);
  }

  const exhaustedModels = new Set<string>();
  // Pure URL retrieval is live-verified via HTTP in code, so fast flash-lite first + LOW thinking cuts ~2+ min of latency
  const candidateModels = [FALLBACK_MODEL, PRIMARY_MODEL];

  const batches: Array<typeof unresolved> = [];
  for (let offset = 0; offset < unresolved.length; offset += 18) {
    batches.push(unresolved.slice(offset, offset + 18));
  }

  await Promise.all(
    batches.map(async (batch) => {
      if (exhaustedModels.size >= candidateModels.length) return;
      const prompt = [
        'Use Google Search to find the exact, currently live official canonical HTTPS URL for each learning resource below.',
        'Prefer exact book/course/paper/documentation pages over generic site homepages.',
        'STRICTLY FORBIDDEN: NEVER return google.com/search links, vertexaisearch redirect links, or guessed broken slugs.',
        'Return ONLY one line per resource in the exact format: KEY | https://...',
        '',
        ...batch.map((item) => `${item.key} | [${item.format}] ${item.title} — ${item.authorOrSource}`),
      ].join('\n');

      let text = '';
      for (const modelName of candidateModels) {
        if (exhaustedModels.has(modelName)) continue;
        try {
          const resp = await generateWithRetry(
            () =>
              ai.models.generateContent({
                model: modelName,
                contents: prompt,
                config: {
                  tools: [{ googleSearch: {} }],
                  thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                },
              }),
            1
          );
          text = (resp.text || '').trim();
          if (text) break;
        } catch (err: any) {
          if (isQuotaExhaustedError(err)) {
            exhaustedModels.add(modelName);
            console.info(
              `[canon] Grounded URL repair skipped on ${modelName} (quota limit reached).`
            );
          } else {
            const status = Number(err?.status || err?.code) || 'error';
            console.info(
              `[canon] Grounded URL repair skipped on ${modelName} (${status}).`
            );
          }
        }
      }

      if (!text) return;
      const candidatePairs: Array<{ key: string; url: string }> = [];
      for (const rawLine of text.split(/\r?\n/)) {
        const keyMatch = rawLine.match(/\b(u\d+)\b/i);
        const urlMatch = rawLine.match(/https?:\/\/[^\s)\]>,"'`]+/i);
        if (!keyMatch || !urlMatch) continue;
        const key = keyMatch[1].trim().toLowerCase();
        const url = urlMatch[0].trim().replace(/[),.;]+$/, '');
        if (!isDisallowedSearchOrRedirectUrl(url)) {
          candidatePairs.push({ key, url });
        }
      }

      // Live-verify EVERY grounded candidate URL in code (including bare-root homepage guard!)
      await Promise.all(
        candidatePairs.map(async ({ key, url }) => {
          const expectedTitle = titleByKey.get(key);
          if (await isAcceptableLiveUrl(url, expectedTitle)) {
            repaired.set(key, url);
            return;
          }
          const parent = await tryDedicatedHostParentRecovery(url, expectedTitle);
          if (parent) {
            repaired.set(key, parent);
          }
        })
      );
    })
  );

  return repaired;
}

// Backfill any module that dropped below 2 verified resources after deduplication and Pass 4 link-dropping.
// Runs at most one batched grounded-search call per 16 under-filled modules, live-verifying every returned URL.
async function backfillUnderfilledModuleResources(
  phases: any[],
  roadmapTitle: string,
  ai?: GoogleGenAI,
  allPhases: any[] = phases,
  landscapeChecklist?: FieldLandscapeChecklist | null
) {
  if (!ai) return;

  const existingTitleKeys = new Set<string>();
  const existingTitlesList: string[] = [];
  const underfilled: Array<{
    key: string;
    phase: any;
    mod: any;
    needed: number;
    needsFree: boolean;
    needsTeaching: boolean;
    replaceSecondSlot: boolean;
    existingInMod: string[];
  }> = [];

  for (const phase of allPhases) {
    for (const mod of phase.modules || []) {
      const list: any[] = Array.isArray(mod.resources) ? mod.resources : [];
      for (const r of list) {
        if (isVerifiedResource(r)) {
          const k = normalizeTitleCacheKey(String(r.title || ''));
          if (k && !existingTitleKeys.has(k)) {
            existingTitleKeys.add(k);
            existingTitlesList.push(String(r.title || '').trim());
          }
        }
      }
    }
  }

  let seq = 1;
  for (const phase of phases) {
    for (const mod of phase.modules || []) {
      const list: any[] = Array.isArray(mod.resources) ? mod.resources : [];
      const verified = list.filter(isVerifiedResource);
      const hasNoFree = verified.length > 0 && verified.every((r) => !r.isFree);
      const needsTeaching =
        verified.length === 0 || verified.every((r) => r.format === 'Documentation');
      const existingSummary = verified
        .map((r) => `${String(r.title || '').trim()} [${r.format || 'Documentation'}]`)
        .filter(Boolean);
      if (verified.length < 2) {
        underfilled.push({
          key: `b${seq++}`,
          phase,
          mod,
          needed: 2 - verified.length,
          needsFree: verified.every((r) => !r.isFree),
          needsTeaching,
          replaceSecondSlot: false,
          existingInMod: existingSummary,
        });
      } else if (hasNoFree || needsTeaching) {
        // Deterministically ensure every module has >=1 genuinely free source and >=1 conceptual teaching source
        underfilled.push({
          key: `b${seq++}`,
          phase,
          mod,
          needed: 1,
          needsFree: hasNoFree,
          needsTeaching,
          replaceSecondSlot: true,
          existingInMod: existingSummary,
        });
      }
    }
  }

  if (underfilled.length === 0) return;

  const exhaustedModels = new Set<string>();
  const candidateModels = [PRIMARY_MODEL, FALLBACK_MODEL];
  const existingUrlKeys = new Set<string>();
  for (const phase of allPhases) {
    for (const mod of phase.modules || []) {
      for (const r of mod.resources || []) {
        if (typeof r?.url === 'string' && r.url.trim()) {
          existingUrlKeys.add(canonicalizeUrlForDedup(r.url));
        }
      }
    }
  }

  const batches: Array<typeof underfilled> = [];
  for (let offset = 0; offset < underfilled.length; offset += 16) {
    batches.push(underfilled.slice(offset, offset + 16));
  }

  const batchResults = await Promise.all(
    batches.map(async (batch) => {
      if (exhaustedModels.size >= candidateModels.length) {
        return { batch, parsedCandidates: [] as any[], verifiedUrls: [] as string[] };
      }
      const avoidSample = existingTitlesList.slice(0, 40).join('; ');
      const currentYear = landscapeChecklist?.year || new Date().getFullYear();
      const corePracticeHint =
        landscapeChecklist && landscapeChecklist.coreSoloPractice.length > 0
          ? `CORE SOLO PRACTICE (${currentYear}): ${landscapeChecklist.coreSoloPractice.join('; ')}`
          : '';
      const supersededHint =
        landscapeChecklist && landscapeChecklist.supersededApproaches.length > 0
          ? `AVOID SUPERSEDED APPROACHES: ${landscapeChecklist.supersededApproaches.join('; ')}`
          : '';
      const prompt = [
        `Use Google Search to find live, authoritative replacement learning resources (current as of ${currentYear}) for an independent solo self-learner studying "${roadmapTitle}".`,
        '- URLs: Exact, live HTTPS URLs only—never google.com/search, vertexaisearch, promotional vendor product posts, or generic homepages.',
        '- Teaching First: Prioritize conceptual teaching sources (open textbooks/monographs, university courses/lecture notes, survey/landmark papers, or reputable researcher/practitioner technical guides). Official tool/API docs are allowed ONLY as a secondary reference when a teaching resource already exists—never return tool/API docs or READMEs for modules marked [NEEDS TEACHING RESOURCE].',
        '- Cost & Scope: Prefer genuinely free resources; for [MUST BE FREE] slots return ONLY 100% free publicly readable sources (no paid commercial books). Never require enterprise infrastructure, institutional facilities, or proprietary cloud clusters. For Books, scope LENGTH_NOTE to a focused slice <=100p.',
        `- Prerequisites & Currency: Every resource must be learnable using ONLY TAUGHT_SO_FAR (never presuppose NOT_YET_TAUGHT). Timeless classics fit early foundations; applied/advanced modules need up-to-date ${currentYear} papers, monographs, lectures, or authoritative technical guides.`,
        corePracticeHint,
        supersededHint,
        avoidSample ? `DO NOT repeat these already-assigned titles: ${avoidSample}` : '',
        'Return one line per requested candidate in the EXACT pipe-delimited format:',
        'KEY | FORMAT (Book for books/papers/monographs | Course for courses/lectures/technical guides | Practice for labs | Documentation ONLY for secondary reference docs) | TITLE | AUTHOR_OR_SOURCE | LENGTH_NOTE | HOURS (integer) | https://... | WHY_ONE_SENTENCE',
        '',
        ...batch.map((item) => {
          const pIdx = Number(item.phase.index) || 1;
          const taughtSoFar = allPhases
            .filter((p) => (Number(p.index) || 0) <= pIdx)
            .map((p) => `P${p.index} ${p.title}`)
            .join(', ');
          const notYetTaught = allPhases
            .filter((p) => (Number(p.index) || 0) > pIdx)
            .map((p) => `P${p.index} ${p.title}`)
            .join(', ');
          const tags = [
            item.needsFree ? 'MUST BE FREE' : '',
            item.needsTeaching ? 'NEEDS TEACHING RESOURCE (NO TOOL/API DOCS)' : '',
          ]
            .filter(Boolean)
            .join(', ');
          return `${item.key} (return ${item.needed + 1} distinct candidates${tags ? `, ${tags}` : ''}) | Phase ${pIdx}: ${item.phase.title} — Module: ${item.mod.title} (${String(item.mod.summary || '').slice(0, 140)})${item.existingInMod.length > 0 ? ` | Already has: ${item.existingInMod.join(', ')}` : ''} | TAUGHT_SO_FAR: ${taughtSoFar}${notYetTaught ? ` | NOT_YET_TAUGHT (DO NOT PRESUPPOSE): ${notYetTaught}` : ''}`;
        }),
      ]
        .filter(Boolean)
        .join('\n');

      let text = '';
      for (const modelName of candidateModels) {
        if (exhaustedModels.has(modelName)) continue;
        try {
          const resp = await generateWithRetry(
            () =>
              ai.models.generateContent({
                model: modelName,
                contents: prompt,
                config: {
                  tools: [{ googleSearch: {} }],
                  thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                },
              }),
            1
          );
          text = (resp.text || '').trim();
          if (text) break;
        } catch (err: any) {
          if (isQuotaExhaustedError(err)) {
            exhaustedModels.add(modelName);
          }
        }
      }

      if (!text) return { batch, parsedCandidates: [] as any[], verifiedUrls: [] as string[] };

      const itemByKey = new Map(batch.map((b) => [b.key.toLowerCase(), b]));
      const parsedCandidates: Array<{
        key: string;
        format: 'Book' | 'Documentation' | 'Course' | 'Practice';
        title: string;
        authorOrSource: string;
        lengthNote: string;
        estimatedHours: number;
        url: string;
        whyThisResource: string;
      }> = [];

      for (const rawLine of text.split(/\r?\n/)) {
        const cleanedLine = rawLine.replace(/^[-*]\s+/, '').trim();
        const parts = cleanedLine
          .split('|')
          .map((p) => p.trim())
          .filter((p, idx, arr) => !(p === '' && (idx === 0 || idx === arr.length - 1)));
        if (parts.length < 4) continue;
        const keyMatch = parts[0].match(/\b(b\d+)\b/i);
        if (!keyMatch) continue;
        const key = keyMatch[1].toLowerCase();
        if (!itemByKey.has(key)) continue;

        const urlIdx = parts.findIndex((p) => /https?:\/\//i.test(p));
        if (urlIdx < 2) continue;
        const urlMatch = parts[urlIdx].match(/https?:\/\/[^\s)\]>,"'`]+/i);
        if (!urlMatch) continue;
        const url = urlMatch[0].trim().replace(/[),.;]+$/, '');
        if (isDisallowedSearchOrRedirectUrl(url)) continue;

        const format = normalizeFormat(parts[1]);
        const title = (parts[2] || '').replace(/^\[[^\]]+\]\s*/, '').replace(/^\*+|\*+$/g, '').trim();
        if (!title || title.length < 3) continue;

        const middle = parts.slice(3, urlIdx);
        const authorOrSource = middle[0] || 'Canonical Source';
        const hoursPart = [...middle].reverse().find((p) => /^\d{1,3}\s*h?$/i.test(p));
        const rawHours = hoursPart ? parseInt(hoursPart.replace(/[^0-9]/g, ''), 10) : NaN;
        const estimatedHours =
          Number.isFinite(rawHours) && rawHours > 0 ? rawHours : format === 'Book' ? 14 : 10;
        const lengthPart = middle.slice(1).find((p) => p !== hoursPart && p.length > 0) || '';
        const whyPart = parts.slice(urlIdx + 1).join(' — ').trim();

        parsedCandidates.push({
          key,
          format,
          title,
          authorOrSource,
          lengthNote:
            lengthPart ||
            (format === 'Book' ? 'Selected core sections (≤100p)' : ''),
          estimatedHours,
          url,
          whyThisResource: whyPart || 'Authoritative domain-native primary reference for this module.',
        });
      }

      // Live-verify all backfill candidates in parallel (enforcing bare-root homepage guard + deterministic fallback)
      const verifiedUrls = await Promise.all(
        parsedCandidates.map(async (cand) => {
          if (await isAcceptableLiveUrl(cand.url, cand.title)) return cand.url;
          const recovered = await tryDeterministicUrlRecovery(cand);
          return recovered || '';
        })
      );

      return { batch, parsedCandidates, verifiedUrls };
    })
  );

  const PAID_PUBLISHER_HOSTS = new Set([
    'oreilly.com',
    'manning.com',
    'nostarch.com',
    'pragprog.com',
    'amazon.com',
    'udemy.com',
    'pearson.com',
    'wiley.com',
    'springer.com',
    'link.springer.com',
    'cambridge.org',
    'elsevier.com',
    'sciencedirect.com',
  ]);
  const isLikelyPaidPublisherUrl = (rawUrl: string): boolean => {
    try {
      const host = new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, '');
      return PAID_PUBLISHER_HOSTS.has(host);
    } catch {
      return false;
    }
  };

  for (const { batch, parsedCandidates, verifiedUrls } of batchResults) {
    const itemByKey = new Map(batch.map((b) => [b.key.toLowerCase(), b]));
    // Prefer conceptual teaching candidates (non-Documentation) ahead of Documentation for slots needing a teaching resource
    const orderedIndices = parsedCandidates.map((_, idx) => idx).sort((a, b) => {
      const slotA = itemByKey.get(parsedCandidates[a].key);
      const slotB = itemByKey.get(parsedCandidates[b].key);
      const penaltyA = slotA?.needsTeaching && parsedCandidates[a].format === 'Documentation' ? 1 : 0;
      const penaltyB = slotB?.needsTeaching && parsedCandidates[b].format === 'Documentation' ? 1 : 0;
      return penaltyA - penaltyB;
    });
    for (const i of orderedIndices) {
      const liveUrl = verifiedUrls[i];
      if (!liveUrl) continue;
      const urlNorm = canonicalizeUrlForDedup(liveUrl);
      if (existingUrlKeys.has(urlNorm)) continue;
      const cand = { ...parsedCandidates[i], url: liveUrl };
      const slot = itemByKey.get(cand.key);
      if (!slot) continue;
      const looksPaidHost = isLikelyPaidPublisherUrl(liveUrl);
      const currentVerified = (slot.mod.resources || []).filter(isVerifiedResource);
      const stillNeedsFree = slot.needsFree && !currentVerified.some((r: any) => Boolean(r.isFree));
      if (stillNeedsFree && looksPaidHost) continue;
      const stillNeedsTeaching =
        slot.needsTeaching && currentVerified.every((r: any) => r.format === 'Documentation');
      if (slot.replaceSecondSlot) {
        if (!stillNeedsFree && !stillNeedsTeaching) continue;
        if (stillNeedsTeaching && cand.format === 'Documentation') continue;
      } else {
        if (currentVerified.length >= 2) continue;
        if (stillNeedsTeaching && cand.format === 'Documentation' && currentVerified.length >= 1) {
          continue;
        }
      }

      const candKey = normalizeTitleCacheKey(cand.title);
      if (cand.format !== 'Book' && candKey && existingTitleKeys.has(candKey)) {
        continue;
      }
      if (
        candKey &&
        currentVerified.some((r: any) => normalizeTitleCacheKey(String(r.title || '')) === candKey)
      ) {
        continue;
      }

      if (candKey) existingTitleKeys.add(candKey);
      existingUrlKeys.add(urlNorm);

      const usedIds = new Set(
        (slot.mod.resources || []).map((r: any) => String(r?.id || ''))
      );
      let rbNum = currentVerified.length + 1;
      while (usedIds.has(`${slot.mod.id}-rb${rbNum}`)) {
        rbNum++;
      }

      const treatAsFree = stillNeedsFree ? true : cand.format !== 'Book' && !looksPaidHost;
      const newRes = {
        id: `${slot.mod.id}-rb${rbNum}`,
        title: cand.title,
        authorOrSource: cand.authorOrSource,
        format: cand.format,
        lengthNote: cand.lengthNote || undefined,
        isFree: treatAsFree,
        costNote: treatAsFree ? 'Free online' : 'Paid / Library',
        estimatedHours: cand.estimatedHours,
        url: cand.url,
        whyThisResource: cand.whyThisResource,
        linkStatus: 'verified' as const,
      };

      if (slot.replaceSecondSlot && currentVerified.length >= 2) {
        // Keep a free existing resource if the replacement is paid so >=1 free invariant never breaks
        const keepFirst =
          treatAsFree || Boolean(currentVerified[0]?.isFree)
            ? currentVerified[0]
            : currentVerified.find((r: any) => Boolean(r.isFree)) || currentVerified[0];
        slot.mod.resources = [keepFirst, newRes];
      } else {
        slot.mod.resources = [...currentVerified, newRes];
      }
    }
  }
}

// Programmatic 4-pass live link verification & zero-search-link enforcement:
// Pass 1: Live HTTP check + cross-roadmap title cache
// Pass 2: Deterministic recovery (parent path, MIT OCW, ArXiv, Crossref, Open Library)
// Pass 3: Batched Google Search grounded repair + live HTTP check
// Pass 4: Hard enforcement — NEVER ship google.com/search or 404 URLs (drop dead resources cleanly)
async function verifyPhaseResourcesInParallel(phases: any[], ai?: GoogleGenAI) {
  const allItems: Array<{ mod: any; resItem: any; titleKey: string }> = [];
  for (const phase of phases) {
    for (const mod of phase.modules || []) {
      for (const resItem of mod.resources || []) {
        allItems.push({
          mod,
          resItem,
          titleKey: normalizeTitleCacheKey(String(resItem.title || '')),
        });
      }
    }
  }
  if (allItems.length === 0) return;

  const verifiedByTitleKey = new Map<string, string>();
  const liveUrlCache = new Map<string, Promise<boolean>>();
  const checkUrlLiveCached = (url: string): Promise<boolean> => {
    const key = url.trim();
    let pending = liveUrlCache.get(key);
    if (!pending) {
      pending = verifyHttpUrlLive(key);
      liveUrlCache.set(key, pending);
    }
    return pending;
  };

  const runPool = async (tasks: Array<() => Promise<void>>, concurrency = 16) => {
    let cursor = 0;
    const workers = Array.from({ length: Math.min(concurrency, tasks.length) }, async () => {
      while (cursor < tasks.length) {
        const idx = cursor++;
        await tasks[idx]();
      }
    });
    await Promise.all(workers);
  };

  // Pass 1: Live HTTP verification of original URLs (with bare-root homepage title guard)
  await runPool(
    allItems.map((entry) => async () => {
      const rawUrl = String(entry.resItem.url || '').trim();
      if (
        rawUrl &&
        (await isAcceptableLiveUrl(rawUrl, String(entry.resItem.title || ''), checkUrlLiveCached))
      ) {
        entry.resItem.url = rawUrl;
        entry.resItem.linkStatus = 'verified';
        if (entry.titleKey) {
          verifiedByTitleKey.set(entry.titleKey, rawUrl);
        }
        return;
      }
      entry.resItem.linkStatus = 'unchecked';
    }),
    16
  );

  // Reuse already-verified URLs for identical resource titles across phases
  for (const entry of allItems) {
    if (entry.resItem.linkStatus !== 'verified' && entry.titleKey) {
      const cached = verifiedByTitleKey.get(entry.titleKey);
      if (cached) {
        entry.resItem.url = cached;
        entry.resItem.linkStatus = 'verified';
      }
    }
  }

  // Pass 2: Deterministic programmatic recovery (parent path, MIT OCW, ArXiv, Crossref, Open Library)
  const needsPass2 = allItems.filter((e) => e.resItem.linkStatus !== 'verified');
  if (needsPass2.length > 0) {
    await runPool(
      needsPass2.map((entry) => async () => {
        if (entry.titleKey && verifiedByTitleKey.has(entry.titleKey)) {
          entry.resItem.url = verifiedByTitleKey.get(entry.titleKey)!;
          entry.resItem.linkStatus = 'verified';
          return;
        }
        const recovered = await tryDeterministicUrlRecovery(entry.resItem);
        if (recovered) {
          entry.resItem.url = recovered;
          entry.resItem.linkStatus = 'verified';
          if (entry.titleKey) {
            verifiedByTitleKey.set(entry.titleKey, recovered);
          }
        }
      }),
      12
    );
  }

  // Pass 3: Batched Gemini Google Search Grounding repair (verified live in code!)
  const needsPass3 = allItems.filter((e) => e.resItem.linkStatus !== 'verified');
  if (ai && needsPass3.length > 0) {
    // Deduplicate search requests by titleKey
    const uniqueByKey = new Map<
      string,
      { key: string; title: string; authorOrSource: string; format: string; entries: typeof needsPass3 }
    >();
    let seq = 1;
    for (const entry of needsPass3) {
      const dedupKey = entry.titleKey || `item-${seq}`;
      const existing = uniqueByKey.get(dedupKey);
      if (existing) {
        existing.entries.push(entry);
      } else {
        uniqueByKey.set(dedupKey, {
          key: `u${seq++}`,
          title: String(entry.resItem.title || ''),
          authorOrSource: String(entry.resItem.authorOrSource || ''),
          format: String(entry.resItem.format || 'Documentation'),
          entries: [entry],
        });
      }
    }

    const repairedMap = await repairUrlsWithGroundedSearch(
      ai,
      Array.from(uniqueByKey.values()).map(({ key, title, authorOrSource, format }) => ({
        key,
        title,
        authorOrSource,
        format,
      }))
    );

    for (const group of uniqueByKey.values()) {
      const liveUrl = repairedMap.get(group.key);
      if (liveUrl) {
        for (const entry of group.entries) {
          entry.resItem.url = liveUrl;
          entry.resItem.linkStatus = 'verified';
          if (entry.titleKey) {
            verifiedByTitleKey.set(entry.titleKey, liveUrl);
          }
        }
      }
    }
  }

  // Pass 4: Hard programmatic enforcement — NEVER allow google.com/search or unverified 404 URLs.
  // Drop any dead resource when the module still has verified resources; if an entire module somehow
  // has 0 verified URLs, retain at most 1 clean citation without any broken/search URL.
  for (const phase of phases) {
    for (const mod of phase.modules || []) {
      const list: any[] = Array.isArray(mod.resources) ? mod.resources : [];
      const verified = list.filter(isVerifiedResource);
      if (verified.length > 0) {
        mod.resources = verified;
      } else if (list.length > 0) {
        mod.resources = [
          {
            ...list[0],
            url: '',
            linkStatus: 'unchecked',
          },
        ];
      }
    }
  }
}

async function generateWithRetry<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: any) {
      lastError = err;
      if (isHardDailyQuotaError(err)) {
        throw err;
      }
      const status = Number(err?.status || err?.code);
      const isRetryable =
        status === 429 ||
        status === 500 ||
        status === 503 ||
        isQuotaExhaustedError(err);
      if (!isRetryable || attempt === maxRetries) {
        throw err;
      }
      const delayMs = extractRetryDelayMs(err, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

const PRIMARY_MODEL = (process.env.GEMINI_PRIMARY_MODEL || '').trim() || 'gemini-4-hydrogen';
const FALLBACK_MODEL = (process.env.GEMINI_FALLBACK_MODEL || '').trim() || 'gemini-3.5-flash-lite';

async function generateContentWithFallback(
  ai: GoogleGenAI,
  params: {
    contents: string;
    systemInstruction: string;
    responseSchema: Record<string, any>;
    thinkingLevel?: ThinkingLevel;
  }
): Promise<{ text: string; usedFallback: boolean }> {
  const primaryConfig: Record<string, any> = {
    systemInstruction: params.systemInstruction,
    responseMimeType: 'application/json',
    responseSchema: params.responseSchema,
  };
  if (params.thinkingLevel) {
    primaryConfig.thinkingConfig = { thinkingLevel: params.thinkingLevel };
  }

  const invokeNonEmpty = async (model: string, config: Record<string, any>) => {
    const resp = await ai.models.generateContent({
      model,
      contents: params.contents,
      config,
    });
    const text = (resp.text ?? '').trim();
    if (!text) {
      const emptyErr: any = new Error(`Model ${model} returned an empty response.`);
      emptyErr.status = 503;
      throw emptyErr;
    }
    return text;
  };

  try {
    const text = await generateWithRetry(() => invokeNonEmpty(PRIMARY_MODEL, primaryConfig));
    return { text, usedFallback: false };
  } catch (primaryErr: any) {
    const status = Number(primaryErr?.status || primaryErr?.code);
    const msg = String(primaryErr?.message || '').toLowerCase();
    const canFallback =
      isQuotaExhaustedError(primaryErr) ||
      status === 503 ||
      status === 404 ||
      msg.includes('unavailable') ||
      msg.includes('overloaded');
    if (!canFallback) {
      throw primaryErr;
    }
    console.warn(
      `[canon] ${PRIMARY_MODEL} unavailable/quota reached (${status || 'quota'}); falling back to ${FALLBACK_MODEL}.`
    );
    const fallbackConfig: Record<string, any> = {
      systemInstruction: params.systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: params.responseSchema,
    };
    if (params.thinkingLevel) {
      fallbackConfig.thinkingConfig = {
        thinkingLevel:
          String(params.thinkingLevel) === 'XHIGH' ? ThinkingLevel.HIGH : params.thinkingLevel,
      };
    }
    const text = await generateWithRetry(() => invokeNonEmpty(FALLBACK_MODEL, fallbackConfig), 4);
    return { text, usedFallback: true };
  }
}

const PUBLIC_API_HEADERS = {
  'User-Agent': 'CanonCurriculumApp/1.0 (https://aistudio.google.com)',
  Accept: 'application/json',
};

async function fetchJsonSafe(url: string, timeoutMs = 3200): Promise<any | null> {
  try {
    const resp = await fetch(url, {
      headers: PUBLIC_API_HEADERS,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!resp.ok) return null;
    return await resp.json();
  } catch {
    return null;
  }
}

const SOLO_LEARNER_SCOPE_RULE =
  'LEARNER PROFILE & SCOPE BOUNDARY: Assume an independent solo self-learner working on standard personal equipment with a free/low-cost budget and no enterprise team, industrial clusters, or specialized institutional facilities. Org-scale, enterprise-only, multi-team, or specialized-infrastructure tooling (including ORG_SCALE_OR_SPECIALIZED items) is STRICTLY BANNED as a standalone phase or module—allow at most 1–2 brief conceptual-literacy topics inside a related module covering mechanism and why it exists ONLY, with zero hands-on requirement, zero project deliverable, and zero required resource needing that infrastructure.';

// Fast live-grounded landscape pre-pass before Stage 1 (strictly domain-agnostic).
// Anchors the pipeline to current-year practitioner reality filtered for an independent solo self-learner,
// separating hands-on solo core practice from org-scale/specialized tooling.
async function fetchFieldLandscapeBrief(
  ai: GoogleGenAI,
  profession: string
): Promise<{ checklist: FieldLandscapeChecklist | null; groundingUnavailable: boolean }> {
  const currentYear = new Date().getFullYear();
  const prompt = [
    `Use Google Search to inspect what working "${profession}" practitioners build, operate, and are evaluated on in ${currentYear} (real working practice, literature, and standards—not just historical academic syllabi), filtered for an independent solo self-learner on standard personal equipment and a free/low-cost budget.`,
    `- Fast-moving fields: capture ${currentYear} breakthroughs that are now standard practice (skip fleeting vendor wrappers). Stable fields: report enduring methods accurately without artificial recency.`,
    '- Rank FOUNDATIONAL_PILLARS and CORE_SOLO_PRACTICE most essential first, spanning ALL major core sub-disciplines/paradigm families (do not let one dominant sub-area consume every bullet).',
    'Return ONLY these 4 exact uppercase headers with crisp plain-text bullets (<18 words each, zero preamble/closing):',
    'FOUNDATIONAL_PILLARS:',
    '- <5–9 ranked items: theoretical foundations, core sub-disciplines, and classical stepping-stone paradigms motivating modern approaches>',
    'CORE_SOLO_PRACTICE:',
    `- <5–9 ranked items spanning all core paradigm families: essential ${currentYear} methods, evaluation practices, and core open languages/tools/standards practicable hands-on solo>`,
    'ORG_SCALE_OR_SPECIALIZED:',
    '- <4–8 items (or "None"): enterprise, big-lab, multi-team, industrial-infrastructure, or corporate-compliance tools/standards not authentically practicable solo>',
    'SUPERSEDED_APPROACHES:',
    `- <up to 6 items (or "None"): genuinely obsolete tool versions, dead standards, or outdated applied defaults—never place classical pedagogical bridges here when they explain why modern approaches exist>`,
  ].join('\n');

  for (const modelName of [PRIMARY_MODEL, FALLBACK_MODEL]) {
    try {
      const resp = await generateWithRetry(
        () =>
          ai.models.generateContent({
            model: modelName,
            contents: prompt,
            config: {
              tools: [{ googleSearch: {} }],
              thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
            },
          }),
        1
      );
      const text = (resp.text || '').trim();
      const parsed = parseLandscapeChecklist(text, currentYear);
      if (parsed) {
        return { checklist: parsed, groundingUnavailable: false };
      }
    } catch (err: any) {
      console.info(
        `[canon] Grounded landscape pre-pass skipped on ${modelName} (${Number(err?.status || err?.code) || 'error'}).`
      );
    }
  }
  return { checklist: null, groundingUnavailable: true };
}

// Stage 1.5: Pre-Expansion Outline Audit (catches global ordering, missing-pillar, staleness, & org-scale scope-creep defects while the graph is still mutable)
async function auditOutlineBeforeExpansion(
  ai: GoogleGenAI,
  profession: string,
  outline: any,
  landscapeChecklist: FieldLandscapeChecklist | null,
  currentYear: number
): Promise<{ issues: Array<{ issueType: string; concreteFix: string }>; usedFallback: boolean }> {
  const outlineAuditSchema = {
    type: Type.OBJECT,
    properties: {
      issues: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            issueType: {
              type: Type.STRING,
              description:
                'One of: "prerequisite_order", "missing_core_pillar", "stale_or_missing_current_practice", or "org_scale_scope_creep".',
            },
            concreteFix: {
              type: Type.STRING,
              description:
                'One concrete, surgical instruction specifying the exact phase reorder, module move, missing pillar/method to add, superseded approach to replace, or org-scale phase/module to remove or downgrade to brief conceptual literacy.',
            },
          },
          required: ['issueType', 'concreteFix'],
        },
      },
    },
    required: ['issues'],
  };

  try {
    const formattedChecklist = formatLandscapeChecklist(landscapeChecklist);
    const prompt = [
      `Audit this draft ${currentYear} solo-learner outline for "${profession}" for MATERIAL global structural defects BEFORE expansion.`,
      SOLO_LEARNER_SCOPE_RULE,
      'Do not nitpick style. Flag an issue ONLY if one of these 4 hard invariants is clearly broken:',
      '1. prerequisite_order: Phase N either (a) presupposes a concept, language, framework, paradigm, or core working environment needed to practice Phase N that is taught only in a later Phase M > N, (b) includes an advanced method whose parent theory/sub-discipline is absent from Phases 1..N-1, OR (c) Phase 1 jumps into specialized work that presupposes unstated domain-entry foundations required by its own modules (fix by reordering or inserting the missing foundational/bridge module or phase before it is needed).',
      `2. missing_core_pillar: A load-bearing foundational pillar, classical bridge, essential solo tool, or major core sibling sub-discipline/paradigm family for "${profession}" is missing—check BOTH Stage 0’s signal AND the canonical structure of "${profession}" so one trending sub-area does not crowd out sibling families. Never flag omitted ORG_SCALE_OR_SPECIALIZED items.`,
      `3. stale_or_missing_current_practice: Applied/advanced phases omit essential ${currentYear} solo methods from CORE_SOLO_PRACTICE or teach SUPERSEDED_APPROACHES as current applied practice. Never flag earlier classical bridge phases or omitted ORG_SCALE_OR_SPECIALIZED items.`,
      '4. org_scale_scope_creep: A standalone phase or module is dedicated to enterprise/org-scale/industrial tooling (including ORG_SCALE_OR_SPECIALIZED items or topics kept only via a toy/simulated fallback). Fix by removing it or folding it into <=1–2 mechanism-only literacy topics with zero hands-on project requirement.',
      'Return {"issues": []} if the outline is structurally sound.',
      formattedChecklist ? `\n${formattedChecklist}` : '',
      '\nDRAFT OUTLINE:',
      JSON.stringify(outline),
    ]
      .filter(Boolean)
      .join('\n');

    const resp = await generateContentWithFallback(ai, {
      contents: prompt,
      thinkingLevel: ThinkingLevel.MEDIUM,
      systemInstruction:
        'You are a strict curriculum architect auditing a solo-learner syllabus graph for indisputable structural defects only; return an empty list when sound.',
      responseSchema: outlineAuditSchema,
    });

    const parsed = safeParseModelJson<{ issues?: any[] }>(resp.text, { issues: [] });
    const validIssues = (Array.isArray(parsed?.issues) ? parsed.issues : [])
      .filter((i: any) => String(i?.concreteFix || '').trim().length > 8)
      .map((i: any) => ({
        issueType: String(i.issueType || 'prerequisite_order'),
        concreteFix: String(i.concreteFix).trim(),
      }));

    return { issues: validIssues, usedFallback: resp.usedFallback };
  } catch (err) {
    console.warn('[canon] Stage 1.5 outline audit skipped:', err);
    return { issues: [], usedFallback: false };
  }
}

// Stage 1: Principal Practitioner Curriculum Architecture (live-grounded landscape + high reasoning + Stage 1.5 audit)
async function draftCurriculumOutline(
  ai: GoogleGenAI,
  params: {
    profession: string;
    previousOutline?: any;
    revisionNote?: string;
    skipOutlineAudit?: boolean;
    onProgress?: (stageLabel: string) => void;
  }
): Promise<{ outline: any; usedFallback: boolean }> {
  const { profession, previousOutline, revisionNote, skipOutlineAudit, onProgress } = params;
  const isRevision = Boolean(previousOutline && revisionNote);
  const currentYear = new Date().getFullYear();

  let landscapeChecklist: FieldLandscapeChecklist | null = isRevision
    ? normalizeLandscapeChecklist(previousOutline?.landscapeChecklist)
    : null;
  let groundingUnavailable = isRevision ? Boolean(previousOutline?.groundingUnavailable) : false;

  if (!isRevision) {
    onProgress?.(`Grounding ${currentYear} solo-practicable standards & core pillars...`);
    const grounded = await fetchFieldLandscapeBrief(ai, profession);
    landscapeChecklist = grounded.checklist;
    groundingUnavailable = grounded.groundingUnavailable;
  }
  onProgress?.(
    isRevision
      ? 'Revising curriculum outline...'
      : 'Architecting prerequisite phases & project spine...'
  );

  const formattedChecklist = formatLandscapeChecklist(landscapeChecklist);
  const landscapeBlock = formattedChecklist
    ? [
        '',
        `${formattedChecklist}`,
        `SCOPING RULE: Treat FOUNDATIONAL_PILLARS and CORE_SOLO_PRACTICE as a curated signal and floor—not a shopping list to turn every bullet into a module, and not a ceiling that drops major sibling core sub-disciplines of "${profession}".`,
      ].join('\n')
    : '';

  const prompt = isRevision
    ? [
        `Revise the draft ${currentYear} solo-learner mastery curriculum outline for "${profession}" based on the instructions below.`,
        SOLO_LEARNER_SCOPE_RULE,
        landscapeBlock,
        '',
        'CURRENT DRAFT OUTLINE:',
        JSON.stringify(previousOutline),
        '',
        `REVISION INSTRUCTIONS: ${revisionNote}`,
        '',
        'REVISION RULES:',
        '1. Honor every revision instruction precisely while enforcing Two-Way Cumulative Prerequisite Closure (Phase N may use ONLY Phases 1..N-1—no forward leaks to M > N—and every advanced method in Phase N must have its parent theory/sub-discipline explicitly taught in Phases 1..N-1).',
        '2. Re-number `phaseNumber` sequentially from 1, keep `prerequisitePhaseNumbers` accurate, and update `projectSpine` to match.',
        `3. Keep 2–4 concrete modules per phase (typically 3; 2 only for naturally tight bridge/applied phases; one cohesive discipline per phase), compute \`baselineHours\` bottom-up (~45–75h deep module, ~25–45h lighter applied module), keep applied/frontier phases aligned with ${currentYear} solo practice (preserving classical bridges while avoiding SUPERSEDED_APPROACHES as current applied practice), and enforce the ORG_SCALE_OR_SPECIALIZED ban unless the revision instructions explicitly request otherwise.`,
      ]
        .filter(Boolean)
        .join('\n')
    : [
        `Design the definitive ${currentYear} zero-to-mastery curriculum for an independent solo self-learner becoming a high-craft ${profession}.`,
        SOLO_LEARNER_SCOPE_RULE,
        landscapeBlock,
        '',
        'CURRICULUM PRINCIPLES:',
        '1. Intuition Before Formalism & Unhurried Foundations (~40%–50% of roadmap): Assume genuine zero background. Teach motivating problem and visual/physical/causal mental models before formal notation—building intuition *toward* full formal rigor, never instead of it. Give every load-bearing theoretical foundation dedicated, unhurried coverage; never cram two distinct foundational disciplines or classical vs. modern paradigms into one phase, and never drop beginners into premature senior/graduate formality.',
        `2. Current-${currentYear} Solo Craft, Classical Bridges & Locked \`projectSpine\`: Keep classical stepping stones in earlier phases when they explain why modern architectures exist; cover established ${currentYear} solo-practicable methods, architectures, evaluation practices, and open tools across all major core sub-disciplines in applied/frontier phases (skip fleeting vendor wrappers; never teach SUPERSEDED_APPROACHES as current applied practice). Pair every phase with hands-on projects executable solo on standard personal equipment with open/free-tier tools and compact representative inputs—never keep an org-scale/enterprise topic as a standalone phase or module via a toy or simulated fallback. Define 1–2 concrete named anchor artifacts in \`projectSpine\` with explicit \`"Phase N: ..."\` evolution milestones.`,
        '3. Pre-Finalization Invariants (audit silently before answering):',
        '   (a) No Skipped Bridges & Sibling Completeness: never skip an intermediate paradigm between Phase N → N+1, and never let one trending sub-area crowd out sibling core families.',
        '   (b) Build-Before-Critique: never teach auditing, governance, compliance, hardening, or failure analysis of a capability before teaching how to design, build, or operate it.',
        '   (c) Two-Way Cumulative Prerequisite Closure: Phase 1 must not jump into specialized work assuming unstated domain-entry foundations; Phase N may presuppose ONLY concepts, paradigms, and core working environments taught in Phases 1..N-1 (no forward leaks to M > N), AND every advanced method in Phase N must have its parent theory/sub-discipline explicitly taught in Phases 1..N-1.',
        '4. One Discipline Per Phase, Concept-First Naming & Bottom-Up Sizing: Scope each phase to ONE cohesive discipline of 2–4 concrete modules (typically 3–4 for foundational phases; 2 only for naturally tight bridge/applied phases). Name every module after the underlying concept, method, or craft problem—never solely after a single tool, library, or harness (put tools in `coreScope`). Compute `baselineHours` strictly bottom-up with no preset cap: ~45–75h per deep module (~45%–55% active study, ~45%–55% building, debugging, and evaluation) and ~25–45h per lighter applied module—never lowball dense 3–4 module phases to 80–120h.',
        '5. Clean Prerequisite DAG: Declare exact `prerequisitePhaseNumbers` for every phase (`[]` for Phase 1).',
      ]
        .filter(Boolean)
        .join('\n');

  const archResp = await generateContentWithFallback(ai, {
    contents: prompt,
    thinkingLevel: ThinkingLevel.HIGH,
    systemInstruction:
      'You are a principal practitioner and master curriculum chair designing an intuition-first, zero-to-mastery syllabus for an independent solo self-learner. Enforce clean prerequisite progression, current-year solo craft, and strict org-scale scope boundaries.',
    responseSchema: curriculumArchitectureSchema,
  });

  if (!archResp.text) {
    throw new Error('The curriculum architect returned an empty response. Please try again.');
  }

  const parsedArch = safeParseModelJson<Record<string, any> | null>(archResp.text, null);
  if (!parsedArch) {
    throw new Error('The curriculum architect returned malformed data. Please try again.');
  }

  const normalized = normalizeOutline(
    {
      ...parsedArch,
      ...(landscapeChecklist ? { landscapeChecklist } : {}),
      ...(groundingUnavailable ? { groundingUnavailable: true } : {}),
    },
    profession
  );
  if (normalized.phases.length === 0) {
    throw new Error('Could not design curriculum phases. Please try again.');
  }

  let anyFallback = archResp.usedFallback;

  // Stage 1.5: Audit fresh outlines for ordering, missing pillars, staleness, & org-scale scope creep while the graph is still reorderable
  if (!isRevision && !skipOutlineAudit) {
    onProgress?.('Auditing outline prerequisites, solo scope & current-year coverage...');
    const audit = await auditOutlineBeforeExpansion(
      ai,
      profession,
      normalized,
      landscapeChecklist,
      currentYear
    );
    if (audit.usedFallback) anyFallback = true;
    if (audit.issues.length > 0) {
      onProgress?.(
        `Refining outline to resolve ${audit.issues.length} structural issue${audit.issues.length > 1 ? 's' : ''}...`
      );
      const repairInstructions = audit.issues
        .map((issue, idx) => `${idx + 1}. [${issue.issueType}] ${issue.concreteFix}`)
        .join('\n');
      try {
        const repaired = await draftCurriculumOutline(ai, {
          profession,
          previousOutline: normalized,
          revisionNote: `Fix ALL structural audit defects below cleanly (reorder phases, move modules, add missing core pillars or current-year solo methods, remove/downgrade org-scale standalone phases or modules to mechanism-only conceptual literacy, or replace superseded approaches while keeping all other strong phases intact):\n${repairInstructions}`,
          skipOutlineAudit: true,
          onProgress,
        });
        return {
          outline: repaired.outline,
          usedFallback: anyFallback || repaired.usedFallback,
        };
      } catch (err) {
        console.warn('[canon] Stage 1.5 outline auto-repair failed; keeping initial outline:', err);
      }
    }
  }

  return { outline: normalized, usedFallback: anyFallback };
}

function buildPartitionedRoadmapContext(outline: any, cutoffPhase: number, multiPhaseBatch = false): string {
  const outlines: any[] = Array.isArray(outline?.phases) ? outline.phases : [];
  const formatLine = (p: any) => {
    const modTitles = (p.plannedModules || []).map((m: any) => m.title).join(', ');
    return `- Phase ${p.phaseNumber}: ${p.title} | Modules: ${modTitles}${p.projectDirection ? ` | Planned Project: ${p.projectDirection}` : ''}`;
  };
  const taughtLines = outlines.filter((p) => p.phaseNumber <= cutoffPhase).map(formatLine);
  const futureLines = outlines.filter((p) => p.phaseNumber > cutoffPhase).map(formatLine);
  const projectSpineBlock =
    Array.isArray(outline?.projectSpine) && outline.projectSpine.length > 0
      ? [
          '',
          'LOCKED PROJECT SPINE (USE THESE EXACT ANCHOR ARTIFACT NAMES & PHASE CONTRACTS SO PARALLEL BATCHES COMPOUND SEAMLESSLY):',
          ...outline.projectSpine.map(
            (s: any) =>
              `- Artifact "${s.artifactName}": ${s.arcSummary} | Milestones: ${(s.phaseMilestones || []).join(' -> ')}`
          ),
        ].join('\n')
      : '';
  const landscapeChecklistBlock = formatLandscapeChecklist(outline?.landscapeChecklist);

  return [
    '',
    'FULL ROADMAP PLAN & CUMULATIVE PREREQUISITE BOUNDARY (DO NOT DUPLICATE OTHER PHASES’ TOPICS OR NON-BOOK RESOURCES):',
    multiPhaseBatch
      ? 'For each Phase N in this batch, the learner knows ONLY Phases 1..N (NOT any later Phase M > N, including a later phase inside this same batch).'
      : `For Phase ${cutoffPhase}, the learner knows ONLY Phases 1..${cutoffPhase}.`,
    `TAUGHT THROUGH PHASE ${cutoffPhase}:`,
    ...taughtLines,
    futureLines.length > 0
      ? `NOT YET TAUGHT (PHASES > ${cutoffPhase} — STRICTLY FORBIDDEN to presuppose or cite in topics, assigned resources, or projects):\n${futureLines.join('\n')}`
      : '',
    projectSpineBlock,
    landscapeChecklistBlock ? `\n${landscapeChecklistBlock}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

// Stage 2: Staggered Batched Technical, Resource & Project Expansion + Live URL & Book Verification
async function expandCurriculumOutline(
  ai: GoogleGenAI,
  outlineInput: any,
  onProgress?: (stageLabel: string) => void
) {
  const outline = normalizeOutline(outlineInput, String(outlineInput?.title || 'Custom Profession'));
  if (outline.phases.length === 0) {
    throw new Error('Outline must include at least one phase to expand.');
  }

  const roadmapTitle = outline.title;
  const roadmapId = `custom-${slugify(roadmapTitle)}-${Date.now().toString(36)}`;
  const outlines = outline.phases;
  const currentYear = outline.landscapeChecklist?.year || new Date().getFullYear();

  // Batch phases cleanly (up to 2 phases / 8 modules per batch so neither primary nor fallback compresses or drops modules)
  const batches: any[][] = [];
  let currentBatch: any[] = [];
  let currentModuleCount = 0;
  for (const phaseOutline of outlines) {
    const modCount = Math.max(1, phaseOutline.plannedModules.length);
    if (
      currentBatch.length > 0 &&
      (currentBatch.length >= 2 || currentModuleCount + modCount > 8)
    ) {
      batches.push(currentBatch);
      currentBatch = [];
      currentModuleCount = 0;
    }
    currentBatch.push(phaseOutline);
    currentModuleCount += modCount;
  }
  if (currentBatch.length > 0) {
    batches.push(currentBatch);
  }

  let anyFallbackUsed = false;
  const fallbackPhaseSet = new Set<number>();

  const expandBatch = async (batchOutlines: any[]) => {
    const requestedNums = batchOutlines.map((o) => o.phaseNumber).join(', ');
    const maxBatchPhase = Math.max(...batchOutlines.map((o) => Number(o.phaseNumber) || 1));
    const partitionedContext = buildPartitionedRoadmapContext(
      outline,
      maxBatchPhase,
      batchOutlines.length > 1
    );

    const batchPrompt = [
      `Expand Phases [${requestedNums}] (out of ${outlines.length} total phases) for the ${currentYear} solo-learner "${roadmapTitle}" mastery roadmap.`,
      SOLO_LEARNER_SCOPE_RULE,
      partitionedContext,
      '',
      `PHASES TO EXPAND IN THIS BATCH (return every phaseNumber [${requestedNums}] and expand every plannedModule in exact order without dropping or merging any module):`,
      JSON.stringify(batchOutlines),
      '',
      'EXPANSION PRINCIPLES:',
      '1. Intuition-First Topics (5–7 per module) & Misconception Trap: Order topics from motivating problem & visual/physical/causal mental model → concrete mechanism on real examples → formal notation, rules, or edge cases. Cover every mechanism in Stage 1 `coreScope` plus relevant CORE_SOLO_PRACTICE items for applied/advanced phases (avoiding SUPERSEDED_APPROACHES). Any ORG_SCALE_OR_SPECIALIZED literacy mention (at most 1–2 topics) covers mechanism & why it exists ONLY. In `misconceptionTrap`, name the #1 false mental model and the concrete counter-example that fixes it.',
      `2. Teaching-First, Current-Era Resources (default 2 complementary resources per module; 3rd only if essential):`,
      '   - **Mandatory Teaching Resource (all phases, early through frontier)**: Every module MUST include >=1 primary conceptual teaching resource explaining concepts, methodology, trade-offs, and failure modes (open/canonical book or monograph slice, university course/lecture notes, survey/landmark paper, or authoritative researcher/practitioner technical guide). Tool/library/API docs, READMEs, specs, and RFCs are allowed ONLY as a complementary second reference—never sole or paired only with another doc.',
      '   - **Accessibility & Prerequisites**: Include >=1 genuinely free resource (`isFree: true`; paid classics welcome alongside with `isFree: false`). Every resource must satisfy Cumulative Prerequisite Closure (usable with ONLY Phases 1..N, no graduate maturity in early phases) and require zero enterprise/institutional infrastructure.',
      `   - **Depth & Currency**: Favor visual, worked-example, master-teacher works explaining *why*. Scale smoothly: concrete primers/worked-example courses early → intermediate practitioner texts/labs middle → landmark/survey papers, practitioner monographs, and rigorous technical essays (optionally paired with 1 official spec/RFC/doc as secondary reference) in advanced/frontier phases. Keep accessible, intuition-first introductory classics for early foundations (reserve dense graduate/reference monographs for later phases); use up-to-date ${currentYear} sources for applied/frontier phases—avoid promotional vendor product marketing, ephemeral wrapper tutorials, off-domain/invented/superseded titles, and generic homepages (use exact canonical URLs).`,
      '   - **Book Slicing**: Scope every `Book` `lengthNote` to <=100p by topic/section (e.g., "Sections on Core Mechanics & Failure Modes (<=100p)"); use explicit chapter numbers only for fixed open specs or universally fixed online texts.',
      '3. Honest Active-Mastery Hours: Estimate `estimatedHours` for active mastery (study + notes + exercises, never passive skimming): concise paper/spec/guide ~3–8h, dense <=100p book slice ~10–20h, focused course subset/labs ~10–30h, full university course + labs ~30–65h.',
      '4. Longitudinal Solo Projects (1–2 per phase starting Phase 1, 4–5 concrete deliverables each): Anchor directly to locked `projectSpine` artifact names and milestones. Keep 100% solo-executable on standard personal equipment with open/free-tier tools and compact representative inputs (zero org-scale deliverables), and use ONLY tools/methods taught in Phases 1..N.',
      '5. Readiness Criteria (3–4 per phase): Concrete, falsifiable capabilities escalating from foundational intuition early to end-to-end synthesis, root-cause diagnosis, and transfer later.',
    ]
      .filter(Boolean)
      .join('\n');

    const batchResp = await generateContentWithFallback(ai, {
      contents: batchPrompt,
      thinkingLevel: ThinkingLevel.MEDIUM,
      systemInstruction:
        'You are a principal practitioner and master teacher expanding a zero-to-mastery curriculum. Teach concrete mental models before formalism, choose canonical intuition-building resources with honest active-study hours, and return complete expansions for every requested phase.',
      responseSchema: phaseExpansionBatchSchema,
    });

    if (batchResp.usedFallback) {
      anyFallbackUsed = true;
      for (const o of batchOutlines) {
        fallbackPhaseSet.add(Number(o.phaseNumber));
      }
    }
    const parsedBatch = safeParseModelJson<{ phases?: any[] }>(batchResp.text, { phases: [] });
    return Array.isArray(parsedBatch.phases) ? parsedBatch.phases : [];
  };

  // Run all Stage 2 batches in parallel using the shared full-roadmap plan context (~3–4x faster builds).
  // Isolate non-fatal batch failures so single-phase recovery below patches only dropped phases instead of aborting the whole build.
  const detailByNum = new Map<number, any>();
  let completedBatches = 0;
  onProgress?.(`Expanding all ${outlines.length} phases in parallel (${batches.length} batches)...`);

  const batchResults = await Promise.all(
    batches.map(async (batch) => {
      try {
        const batchList = await expandBatch(batch);
        completedBatches++;
        onProgress?.(
          `Expanded ${completedBatches} of ${batches.length} phase batches (${outlines.length} phases)...`
        );
        return { batch, batchList };
      } catch (err: any) {
        const status = Number(err?.status || err?.code);
        if (status === 402 || status === 403 || status === 400 || isHardDailyQuotaError(err)) {
          throw err;
        }
        const nums = batch.map((o) => o.phaseNumber).join(', ');
        console.warn(`[canon] Batch expansion failed for Phases [${nums}]; deferring to single-phase recovery:`, err);
        completedBatches++;
        onProgress?.(
          `Expanded ${completedBatches} of ${batches.length} phase batches (${outlines.length} phases)...`
        );
        return { batch, batchList: [] as any[] };
      }
    })
  );

  for (const { batch, batchList } of batchResults) {
    const allowedNums = new Set(batch.map((o) => Number(o.phaseNumber)));
    if (batch.length === 1 && batchList.length === 1 && !allowedNums.has(Number(batchList[0]?.phaseNumber))) {
      const targetNum = Number(batch[0].phaseNumber);
      detailByNum.set(targetNum, { ...batchList[0], phaseNumber: targetNum });
      continue;
    }
    for (const item of batchList) {
      const num = Number(item?.phaseNumber);
      if (allowedNums.has(num)) {
        detailByNum.set(num, item);
      }
    }
  }

  // Automatic single-phase recovery if any batch dropped or partially truncated a phase
  const incompleteOutlines = outlines.filter((phaseOutline) => {
    const detail = detailByNum.get(phaseOutline.phaseNumber);
    const mods = Array.isArray(detail?.modules)
      ? detail.modules.filter(
          (m: any) =>
            Array.isArray(m?.topics) &&
            m.topics.length > 0 &&
            Array.isArray(m?.resources) &&
            m.resources.length > 0
        )
      : [];
    const expectedMin = Math.max(1, (phaseOutline.plannedModules?.length || 1) - 1);
    const projectsCount = Array.isArray(detail?.projects) ? detail.projects.length : 0;
    const gatesCount = Array.isArray(detail?.competenceGate) ? detail.competenceGate.length : 0;
    return mods.length < expectedMin || projectsCount === 0 || gatesCount === 0;
  });

  if (incompleteOutlines.length > 0) {
    onProgress?.(
      `Completing details for ${incompleteOutlines.length} partial phase${incompleteOutlines.length > 1 ? 's' : ''}...`
    );
    await Promise.all(
      incompleteOutlines.map(async (missingOutline) => {
        try {
          const recoveredList = await expandBatch([missingOutline]);
          const match =
            recoveredList.find(
              (item: any) => Number(item?.phaseNumber) === missingOutline.phaseNumber
            ) || recoveredList[0];
          if (match && Array.isArray(match.modules) && match.modules.length > 0) {
            detailByNum.set(missingOutline.phaseNumber, {
              ...match,
              phaseNumber: missingOutline.phaseNumber,
            });
          }
        } catch (err) {
          console.warn(
            `[canon] Recovery expansion failed for Phase ${missingOutline.phaseNumber}:`,
            err
          );
        }
      })
    );
  }

  const expandedPhases = outlines.map((phaseOutline, idx) => {
    const detail = detailByNum.get(phaseOutline.phaseNumber) || null;
    return normalizeExpandedPhase(roadmapId, phaseOutline, detail, idx);
  });

  deduplicateRoadmapResources(expandedPhases);

  onProgress?.('Live-verifying & repairing reference URLs...');
  await verifyPhaseResourcesInParallel(expandedPhases, ai);

  // Deduplicate identical URLs that collapsed onto the same canonical page after Pass 2/3 repair
  deduplicateRoadmapUrlsPostRepair(expandedPhases);

  onProgress?.('Ensuring every module has complete verified sources...');
  await backfillUnderfilledModuleResources(
    expandedPhases,
    roadmapTitle,
    ai,
    expandedPhases,
    outline.landscapeChecklist
  );
  deduplicateRoadmapUrlsPostRepair(expandedPhases);

  // Stage 3.6: Semantic Audit Gate + parallel auto-repair for all flagged phases
  onProgress?.('Auditing curriculum coherence, prerequisites & currency...');
  const { fallbackPhases: auditFallbackPhases, primaryRepairedPhases } =
    await auditAndRepairExpandedRoadmap(
      ai,
      roadmapId,
      outline,
      expandedPhases,
      onProgress
    );
  for (const pNum of primaryRepairedPhases) {
    fallbackPhaseSet.delete(pNum);
  }
  for (const pNum of auditFallbackPhases) {
    anyFallbackUsed = true;
    fallbackPhaseSet.add(pNum);
  }

  for (const phase of expandedPhases) {
    enforcePhaseResourceBalance(phase);
  }

  const computedBaseline = expandedPhases.reduce(
    (acc: number, p: any) => acc + p.baselineHours,
    0
  );

  const fallbackPhaseNumbers = Array.from(fallbackPhaseSet).sort((a, b) => a - b);

  return {
    roadmap: {
      id: roadmapId,
      title: roadmapTitle,
      domain: outline.domain || 'Custom Discipline',
      tagline: outline.tagline,
      competenceOutcome: outline.competenceOutcome,
      createdAt: new Date().toISOString(),
      baselineHours: computedBaseline || 1200,
      ...(outline.projectSpine && outline.projectSpine.length > 0
        ? { projectSpine: outline.projectSpine }
        : {}),
      ...(outline.groundingUnavailable ? { groundingUnavailable: true } : {}),
      ...(fallbackPhaseNumbers.length > 0
        ? { fallbackPhaseNumbers, fallbackModel: FALLBACK_MODEL }
        : {}),
      phases: expandedPhases,
    },
    usedFallback: anyFallbackUsed,
    fallbackModel: anyFallbackUsed ? FALLBACK_MODEL : undefined,
  };
}

// Stage 3.6: Semantic Audit Gate + Parallel Auto-Repair (repairs EVERY flagged phase in parallel).
// Checks domain-agnostic curriculum invariants that URL checks alone cannot see:
// (1) Cumulative Prerequisite Closure across modules, resources, and projects,
// (2) missing Stage 1 coreScope coverage,
// (3) inaccessible enterprise/institutional setups without solo-accessible fallback,
// (4) stale or missing current-year practice relative to the grounded landscape checklist,
// (5) docs-only modules lacking a conceptual teaching resource.
async function auditAndRepairExpandedRoadmap(
  ai: GoogleGenAI,
  roadmapId: string,
  outline: any,
  expandedPhases: any[],
  onProgress?: (stageLabel: string) => void
): Promise<{ fallbackPhases: number[]; primaryRepairedPhases: number[] }> {
  const fallbackPhases: number[] = [];
  const primaryRepairedPhases: number[] = [];
  const currentYear = outline?.landscapeChecklist?.year || new Date().getFullYear();
  const formattedChecklist = formatLandscapeChecklist(outline?.landscapeChecklist);
  const auditSchema = {
    type: Type.OBJECT,
    properties: {
      issues: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            phaseNumber: { type: Type.INTEGER },
            issueType: {
              type: Type.STRING,
              description:
                'One of: untaught_prerequisite, missing_core_scope, inaccessible_setup, stale_or_missing_current_practice, missing_teaching_resource.',
            },
            concreteFixInstruction: {
              type: Type.STRING,
              description:
                'One concrete, surgical sentence specifying exactly what to replace, remove, or add in this phase.',
            },
          },
          required: ['phaseNumber', 'issueType', 'concreteFixInstruction'],
        },
      },
    },
    required: ['issues'],
  };

  try {
    const digest = expandedPhases.map((phase, idx) => {
      const planned = outline.phases[idx];
      return {
        phaseNumber: phase.index,
        title: phase.title,
        plannedCoreScopes: (planned?.plannedModules || []).map((m: any) => ({
          title: m.title,
          coreScope: m.coreScope,
        })),
        expandedModules: (phase.modules || []).map((m: any) => ({
          title: m.title,
          topics: (m.topics || []).map((t: any) => t.label),
          resources: (m.resources || []).map((r: any) => ({
            format: r.format,
            title: r.title,
            lengthNote: r.lengthNote || '',
            why: String(r.whyThisResource || '').slice(0, 140),
          })),
        })),
        projects: (phase.projects || []).map((p: any) => ({
          title: p.title,
          brief: String(p.brief || '').slice(0, 220),
          deliverables: (p.deliverables || []).slice(0, 5),
        })),
      };
    });

    const auditPrompt = [
      `Audit the expanded ${currentYear} solo-learner "${outline.title}" curriculum for MATERIAL structural defects ONLY.`,
      SOLO_LEARNER_SCOPE_RULE,
      'Do not nitpick style. Flag an issue ONLY if one of these 5 hard invariants is clearly broken (every flagged phase will be auto-repaired):',
      '1. untaught_prerequisite: A module, resource, or project in Phase N presupposes a tool, framework, parent theory/sub-discipline, or maturity level NOT taught in Phases 1..N (deferred to M > N or missing entirely).',
      '2. missing_core_scope: A major mechanism explicitly promised in plannedCoreScopes was omitted from expandedModules topics.',
      '3. inaccessible_setup: A module, resource, or project requires enterprise/institutional infrastructure or paid-only suites, OR turns an ORG_SCALE_OR_SPECIALIZED item into a standalone module, hands-on requirement, project deliverable, or infrastructure-dependent resource instead of <=1–2 mechanism-only literacy topics.',
      `4. stale_or_missing_current_practice: An applied/advanced phase omits essential ${currentYear} CORE_SOLO_PRACTICE methods relevant to its scope, teaches SUPERSEDED_APPROACHES as current applied practice, or uses meaningfully outdated resources where established ${currentYear} sources exist. (Never flag level-appropriate foundational classics, earlier classical bridge phases, stable methods in slower-moving fields, or omitted ORG_SCALE_OR_SPECIALIZED items.)`,
      '5. missing_teaching_resource: A module lists ONLY tool/library/API docs, READMEs, specs, or dry reference manuals without >=1 conceptual teaching resource (book/monograph slice, course/lectures, survey/landmark paper, or authoritative technical guide). Docs/specs are allowed ONLY as a complementary secondary reference.',
      'Return {"issues": []} if sound.',
      formattedChecklist ? `\n${formattedChecklist}` : '',
      '',
      'CURRICULUM DIGEST:',
      JSON.stringify(digest),
    ]
      .filter(Boolean)
      .join('\n');

    const auditResp = await generateContentWithFallback(ai, {
      contents: auditPrompt,
      thinkingLevel: ThinkingLevel.MEDIUM,
      systemInstruction:
        'You are a strict, pragmatic curriculum quality auditor. Return only concrete, indisputable structural defects; return an empty list when the curriculum is already sound.',
      responseSchema: auditSchema,
    });

    const parsedAudit = safeParseModelJson<{ issues?: any[] }>(auditResp.text, { issues: [] });
    const validIssues: Array<{
      phaseNumber: number;
      issueType: string;
      concreteFixInstruction: string;
    }> = (Array.isArray(parsedAudit?.issues) ? parsedAudit.issues : []).filter(
      (i: any) =>
        Number.isInteger(Number(i?.phaseNumber)) &&
        Number(i.phaseNumber) >= 1 &&
        Number(i.phaseNumber) <= expandedPhases.length &&
        String(i?.concreteFixInstruction || '').trim().length > 8
    );

    if (validIssues.length === 0) {
      return { fallbackPhases, primaryRepairedPhases };
    }

    // Group defects by phase and repair EVERY flagged phase in parallel
    const fixesByPhase = new Map<number, string[]>();
    for (const issue of validIssues) {
      const pNum = Number(issue.phaseNumber);
      const list = fixesByPhase.get(pNum) || [];
      list.push(`[${issue.issueType}] ${issue.concreteFixInstruction.trim()}`);
      fixesByPhase.set(pNum, list);
    }

    const targetPhaseNumbers = Array.from(fixesByPhase.keys());
    onProgress?.(
      `Refining ${targetPhaseNumbers.length} phase${targetPhaseNumbers.length > 1 ? 's' : ''} flagged by curriculum audit...`
    );

    const repairedSubPhases: Array<{ idx: number; phase: any }> = [];

    await Promise.all(
      targetPhaseNumbers.map(async (pNum) => {
        const idx = pNum - 1;
        const currentPhase = expandedPhases[idx];
        const phaseOutline = outline.phases[idx];
        const fixList = fixesByPhase.get(pNum) || [];
        if (!currentPhase || !phaseOutline || fixList.length === 0) return;

        const repairPrompt = [
          `Surgically repair Phase ${pNum} ("${currentPhase.title}") of the ${currentYear} solo-learner "${outline.title}" mastery roadmap to eliminate EVERY audit defect below while keeping all sound parts intact.`,
          SOLO_LEARNER_SCOPE_RULE,
          buildPartitionedRoadmapContext(outline, pNum, false),
          '',
          'PHASE OUTLINE CONTRACT:',
          JSON.stringify(phaseOutline),
          '',
          'CURRENT EXPANDED PHASE:',
          JSON.stringify({
            title: currentPhase.title,
            modules: (currentPhase.modules || []).map((m: any) => ({
              title: m.title,
              summary: m.summary,
              misconceptionTrap: m.misconceptionTrap || '',
              topics: (m.topics || []).map((t: any) => ({
                label: t.label,
                detail: t.detail || '',
              })),
              resources: (m.resources || []).map((r: any) => ({
                title: r.title,
                authorOrSource: r.authorOrSource || '',
                format: r.format,
                lengthNote: r.lengthNote || '',
                isFree: r.isFree,
                costNote: r.costNote || '',
                estimatedHours: r.estimatedHours,
                url: r.url,
                whyThisResource: r.whyThisResource || '',
              })),
            })),
            projects: currentPhase.projects,
            competenceGate: (currentPhase.competenceGate || []).map((g: any) => ({
              statement: g.statement,
            })),
          }),
          '',
          'AUDIT DEFECTS TO FIX (MANDATORY — these override any conflicting detail in the outline or current draft):',
          ...fixList.map((f, i) => `${i + 1}. ${f}`),
          '',
          `Return the complete repaired entry for phaseNumber ${pNum}: 5–7 intuition-first topics and 2–3 verified resources per module (>=1 conceptual teaching resource—tool/API docs secondary-only; >=1 genuinely free resource; <=100p Book slices; current-${currentYear} sources for applied/advanced phases; zero untaught prerequisites or org-scale infrastructure), solo-executable projects, and 3–4 testable competenceGate criteria.`,
        ]
          .filter(Boolean)
          .join('\n');

        try {
          const repairResp = await generateContentWithFallback(ai, {
            contents: repairPrompt,
            thinkingLevel: ThinkingLevel.MEDIUM,
            systemInstruction:
              'You are a principal practitioner fixing concrete structural curriculum defects cleanly without losing depth, intuition-first ordering, current-year relevance, free primary resource accessibility, Cumulative Prerequisite Closure, or solo-accessible feasibility.',
            responseSchema: phaseExpansionBatchSchema,
          });
          const parsed = safeParseModelJson<{ phases?: any[] }>(repairResp.text, { phases: [] });
          const repairedDetail =
            (Array.isArray(parsed?.phases) ? parsed.phases : []).find(
              (item: any) => Number(item?.phaseNumber) === pNum
            ) || parsed?.phases?.[0];

          if (repairedDetail && Array.isArray(repairedDetail.modules) && repairedDetail.modules.length > 0) {
            const safeRepairedDetail = {
              ...repairedDetail,
              projects:
                Array.isArray(repairedDetail.projects) && repairedDetail.projects.length > 0
                  ? repairedDetail.projects
                  : currentPhase.projects,
              competenceGate:
                Array.isArray(repairedDetail.competenceGate) && repairedDetail.competenceGate.length > 0
                  ? repairedDetail.competenceGate
                  : currentPhase.competenceGate,
            };
            const normalizedRepaired = normalizeExpandedPhase(
              roadmapId,
              phaseOutline,
              safeRepairedDetail,
              idx
            );
            repairedSubPhases.push({ idx, phase: normalizedRepaired });
            if (repairResp.usedFallback) {
              fallbackPhases.push(pNum);
            } else {
              primaryRepairedPhases.push(pNum);
            }
          }
        } catch (err) {
          console.warn(`[canon] Audit auto-repair skipped for Phase ${pNum}:`, err);
        }
      })
    );

    if (repairedSubPhases.length > 0) {
      const onlyRepaired = repairedSubPhases.map((r) => r.phase);
      await verifyPhaseResourcesInParallel(onlyRepaired, ai);
      for (const { idx, phase } of repairedSubPhases) {
        expandedPhases[idx] = phase;
      }
      deduplicateRoadmapResources(expandedPhases);
      deduplicateRoadmapUrlsPostRepair(expandedPhases);
      await backfillUnderfilledModuleResources(
        expandedPhases,
        outline.title,
        ai,
        expandedPhases,
        outline.landscapeChecklist
      );
      deduplicateRoadmapUrlsPostRepair(expandedPhases);
    }
  } catch (err) {
    console.warn('[canon] Semantic audit gate skipped:', err);
  }

  return { fallbackPhases, primaryRepairedPhases };
}

function handleGeminiRouteError(res: express.Response, err: any, fallbackMessage: string) {
  const { status, error } = classifyGeminiError(err, fallbackMessage);
  return res.status(status).json({ error });
}

interface RoadmapJobRecord {
  id: string;
  status: 'running' | 'done' | 'error';
  stageLabel: string;
  createdAt: number;
  outline?: any;
  roadmap?: any;
  usedFallback?: boolean;
  fallbackModel?: string;
  error?: string;
}

const roadmapJobs = new Map<string, RoadmapJobRecord>();
const JOB_TTL_MS = 20 * 60 * 1000;
const MAX_CONCURRENT_JOBS = 4;
const MAX_STORED_JOBS = 30;

function pruneExpiredJobs() {
  const now = Date.now();
  for (const [id, job] of roadmapJobs.entries()) {
    if (now - job.createdAt > JOB_TTL_MS) {
      roadmapJobs.delete(id);
    }
  }
  if (roadmapJobs.size > MAX_STORED_JOBS) {
    const finished = Array.from(roadmapJobs.values())
      .filter((j) => j.status !== 'running')
      .sort((a, b) => a.createdAt - b.createdAt);
    for (const oldJob of finished) {
      if (roadmapJobs.size <= MAX_STORED_JOBS) break;
      roadmapJobs.delete(oldJob.id);
    }
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Live Resource Link Verification & Repair endpoint for saved blueprints
  app.post('/api/resources/verify', async (req, res) => {
    try {
      const items = Array.isArray(req.body?.resources) ? req.body.resources : [];
      if (items.length === 0) {
        return res.json({ results: {} });
      }
      const capped = items.slice(0, 200).filter((item: any) => item?.id);
      const results: Record<string, { url: string; linkStatus: 'verified' | 'unchecked' }> = {};
      const originalUrlById = new Map<string, string>();
      const ai = createGeminiClient() || undefined;

      // Wrap each item in a pseudo-module so each keeps its own slot while benefiting from shared cache + grounded repair
      const pseudoPhases = [
        {
          modules: capped.map((item: any) => {
            const id = String(item.id);
            const cleanUrl = sanitizeExternalUrl(String(item.url || ''));
            originalUrlById.set(id, cleanUrl);
            return {
              resources: [
                {
                  id,
                  url: cleanUrl,
                  format: typeof item.format === 'string' ? item.format : 'Documentation',
                  title: typeof item.title === 'string' ? item.title : '',
                  authorOrSource: typeof item.authorOrSource === 'string' ? item.authorOrSource : '',
                  linkStatus: 'unchecked' as const,
                },
              ],
            };
          }),
        },
      ];

      await verifyPhaseResourcesInParallel(pseudoPhases, ai);

      for (const mod of pseudoPhases[0].modules) {
        const r = mod.resources[0];
        if (!r?.id) continue;
        const id = String(r.id);
        const verified = r.linkStatus === 'verified' && Boolean(r.url);
        results[id] = {
          url: verified ? String(r.url) : originalUrlById.get(id) || '',
          linkStatus: verified ? 'verified' : 'unchecked',
        };
      }

      return res.json({ results });
    } catch (err) {
      console.error('[canon] Resource link verification failed:', err);
      return res.status(500).json({ error: 'Could not verify resource links right now.' });
    }
  });

  // Non-blocking Async Job Endpoints (prevents reverse-proxy idle HTTP timeouts on multi-minute builds)
  app.post('/api/roadmap/jobs', (req, res) => {
    pruneExpiredJobs();
    const kind = String(req.body?.kind || '').trim();
    const profession = typeof req.body?.profession === 'string' ? req.body.profession.trim() : '';
    const revisionNote =
      typeof req.body?.revisionNote === 'string'
        ? req.body.revisionNote.trim().slice(0, 1500)
        : '';
    const rawPreviousOutline =
      req.body?.previousOutline && typeof req.body.previousOutline === 'object'
        ? normalizeOutline(req.body.previousOutline, profession || 'Custom Profession')
        : undefined;
    const rawOutline =
      req.body?.outline && typeof req.body.outline === 'object'
        ? normalizeOutline(req.body.outline, String(req.body.outline?.title || 'Custom Profession'))
        : undefined;

    if (kind !== 'outline' && kind !== 'expand' && kind !== 'generate') {
      return res.status(400).json({ error: 'Invalid roadmap job type.' });
    }
    if (
      (kind === 'outline' || kind === 'generate') &&
      (!profession || profession.length < 2 || profession.length > 100)
    ) {
      return res.status(400).json({
        error: 'Please enter a target profession between 2 and 100 characters.',
      });
    }
    if (kind === 'expand' && (!rawOutline || rawOutline.phases.length === 0)) {
      return res.status(400).json({
        error: 'A valid curriculum outline with at least one phase is required.',
      });
    }

    const activeRunningJobs = Array.from(roadmapJobs.values()).filter(
      (j) => j.status === 'running'
    ).length;
    if (activeRunningJobs >= MAX_CONCURRENT_JOBS) {
      return res.status(429).json({
        error: 'Several roadmaps are already building right now. Please wait a moment and try again.',
      });
    }

    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error:
          'The Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to generate roadmaps.',
      });
    }

    const jobId = crypto.randomUUID();
    const initialLabel =
      kind === 'outline'
        ? revisionNote
          ? 'Revising curriculum outline...'
          : 'Drafting intuition-first curriculum outline...'
        : kind === 'generate'
          ? 'Drafting fresh curriculum outline...'
          : 'Expanding phases in parallel with intuition checks & canonical sources...';

    const job: RoadmapJobRecord = {
      id: jobId,
      status: 'running',
      stageLabel: initialLabel,
      createdAt: Date.now(),
    };
    roadmapJobs.set(jobId, job);

    void (async () => {
      try {
        if (kind === 'outline') {
          const { outline: drafted, usedFallback } = await draftCurriculumOutline(ai, {
            profession,
            previousOutline: rawPreviousOutline,
            revisionNote: revisionNote || undefined,
            onProgress: (stageLabel) => {
              job.stageLabel = stageLabel;
            },
          });
          job.outline = usedFallback ? { ...drafted, fallbackModel: FALLBACK_MODEL } : drafted;
          job.usedFallback = usedFallback;
          job.fallbackModel = usedFallback ? FALLBACK_MODEL : undefined;
          job.status = 'done';
          job.stageLabel = 'Outline ready';
        } else if (kind === 'expand') {
          const { roadmap, usedFallback, fallbackModel } = await expandCurriculumOutline(
            ai,
            rawOutline,
            (stageLabel) => {
              job.stageLabel = stageLabel;
            }
          );
          job.roadmap = roadmap;
          job.usedFallback = usedFallback;
          job.fallbackModel = fallbackModel;
          job.status = 'done';
          job.stageLabel = 'Roadmap ready';
        } else {
          const { outline: drafted, usedFallback: outlineFallback } =
            await draftCurriculumOutline(ai, {
              profession,
              onProgress: (stageLabel) => {
                job.stageLabel = stageLabel;
              },
            });
          job.stageLabel = 'Outline locked — expanding phases in parallel...';
          const { roadmap, usedFallback: expandFallback } = await expandCurriculumOutline(
            ai,
            drafted,
            (stageLabel) => {
              job.stageLabel = stageLabel;
            }
          );
          const anyFallback = outlineFallback || expandFallback;
          job.roadmap = roadmap;
          job.usedFallback = anyFallback;
          job.fallbackModel = anyFallback ? FALLBACK_MODEL : undefined;
          job.status = 'done';
          job.stageLabel = 'Roadmap ready';
        }
      } catch (err: any) {
        const classified = classifyGeminiError(
          err,
          'Unable to complete the roadmap build right now. Please try again in a moment.'
        );
        job.status = 'error';
        job.error = classified.error;
      }
    })();

    return res.status(202).json({
      jobId,
      status: job.status,
      stageLabel: job.stageLabel,
    });
  });

  app.get('/api/roadmap/jobs/:jobId', (req, res) => {
    pruneExpiredJobs();
    const job = roadmapJobs.get(String(req.params.jobId || ''));
    if (!job) {
      return res.status(404).json({
        error: 'Build job not found or expired. Please start again.',
      });
    }
    return res.json({
      jobId: job.id,
      status: job.status,
      stageLabel: job.stageLabel,
      outline: job.outline,
      roadmap: job.roadmap,
      usedFallback: job.usedFallback,
      fallbackModel: job.fallbackModel,
      error: job.error,
    });
  });

  // Per-Phase Surgical Refinement (updates one phase in place without disturbing other phases)
  app.post('/api/roadmap/refine-phase', async (req, res) => {
    const profession =
      typeof req.body?.profession === 'string' ? req.body.profession.trim().slice(0, 120) : '';
    const instruction =
      typeof req.body?.instruction === 'string' ? req.body.instruction.trim().slice(0, 1500) : '';
    const phase = req.body?.phase && typeof req.body.phase === 'object' ? req.body.phase : null;
    const fullPhaseTitles = Array.isArray(req.body?.fullPhaseTitles)
      ? req.body.fullPhaseTitles.slice(0, 15).map((t: unknown) => String(t).slice(0, 160))
      : [];
    const projectSpine = Array.isArray(req.body?.projectSpine)
      ? req.body.projectSpine
          .slice(0, 3)
          .filter((s: any) => s && typeof s === 'object' && typeof s.artifactName === 'string')
          .map((s: any) => ({
            artifactName: String(s.artifactName).trim().slice(0, 120),
            arcSummary: String(s.arcSummary || '').trim().slice(0, 260),
            phaseMilestones: Array.isArray(s.phaseMilestones)
              ? s.phaseMilestones.slice(0, 12).map((m: unknown) => String(m || '').trim().slice(0, 180))
              : [],
          }))
      : [];

    if (!profession || !phase || !phase.id || !instruction || instruction.length < 3) {
      return res.status(400).json({
        error: 'Provide a refinement instruction (at least 3 characters) for this phase.',
      });
    }

    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error:
          'The Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to refine phases.',
      });
    }

    const phaseRefineSchema = {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        subtitle: { type: Type.STRING },
        objective: { type: Type.STRING },
        baselineHours: { type: Type.INTEGER },
        modules: phaseExpansionBatchSchema.properties.phases.items.properties.modules,
        projects: phaseExpansionBatchSchema.properties.phases.items.properties.projects,
        competenceGate:
          phaseExpansionBatchSchema.properties.phases.items.properties.competenceGate,
      },
      required: [
        'title',
        'subtitle',
        'objective',
        'baselineHours',
        'modules',
        'projects',
        'competenceGate',
      ],
    };

    try {
      const currentYear = new Date().getFullYear();
      const prompt = [
        `Surgically refine Phase ${phase.index} ("${phase.title}") of the ${currentYear} solo-learner "${profession}" mastery roadmap.`,
        `${SOLO_LEARNER_SCOPE_RULE} (Unless the learner’s refinement instruction below explicitly requests otherwise.)`,
        fullPhaseTitles.length > 0
          ? `Full roadmap context (do not duplicate material from other phases): ${fullPhaseTitles.join(' -> ')}`
          : '',
        projectSpine.length > 0
          ? `LOCKED PROJECT SPINE (keep anchor artifact alignment unless the instruction changes it): ${projectSpine
              .map((s: any) => `"${s.artifactName}" (${s.arcSummary})`)
              .join('; ')}`
          : '',
        '',
        'CURRENT PHASE CONTENT (preserve untouched modules, topic labels, verified resource titles/URLs, projects, and readiness criteria verbatim so learner progress stays intact):',
        JSON.stringify({
          title: String(phase.title || '').slice(0, 200),
          subtitle: String(phase.subtitle || '').slice(0, 300),
          objective: String(phase.objective || '').slice(0, 800),
          baselineHours: Number(phase.baselineHours) || 160,
          modules: (Array.isArray(phase.modules) ? phase.modules : [])
            .slice(0, 8)
            .map((m: any) => ({
              title: String(m?.title || '').slice(0, 180),
              summary: String(m?.summary || '').slice(0, 500),
              misconceptionTrap: String(m?.misconceptionTrap || '').slice(0, 400),
              topics: (Array.isArray(m?.topics) ? m.topics : [])
                .slice(0, 12)
                .map((t: any) => ({
                  label: String(t?.label || '').slice(0, 160),
                  detail: String(t?.detail || '').slice(0, 360),
                })),
              resources: (Array.isArray(m?.resources) ? m.resources : [])
                .slice(0, 6)
                .map((r: any) => ({
                  title: String(r?.title || '').slice(0, 180),
                  authorOrSource: String(r?.authorOrSource || '').slice(0, 140),
                  format: String(r?.format || 'Documentation').slice(0, 30),
                  lengthNote: String(r?.lengthNote || '').slice(0, 160),
                  isFree: Boolean(r?.isFree),
                  costNote: String(r?.costNote || '').slice(0, 100),
                  estimatedHours: Number(r?.estimatedHours) || 12,
                  url: sanitizeExternalUrl(String(r?.url || '')),
                  whyThisResource: String(r?.whyThisResource || '').slice(0, 300),
                })),
            })),
          projects: (Array.isArray(phase.projects) ? phase.projects : [])
            .slice(0, 6)
            .map((p: any) => ({
              title: String(p?.title || '').slice(0, 180),
              brief: String(p?.brief || '').slice(0, 600),
              deliverables: (Array.isArray(p?.deliverables) ? p.deliverables : [])
                .slice(0, 8)
                .map((d: unknown) => String(d || '').slice(0, 220)),
              skillsProven: (Array.isArray(p?.skillsProven) ? p.skillsProven : [])
                .slice(0, 8)
                .map((s: unknown) => String(s || '').slice(0, 140)),
            })),
          competenceGate: (Array.isArray(phase.competenceGate) ? phase.competenceGate : [])
            .slice(0, 8)
            .map((g: any) => ({
              statement: String(g?.statement || '').slice(0, 320),
            })),
        }),
        '',
        `LEARNER REFINEMENT INSTRUCTION: ${instruction}`,
        '',
        'MANDATES:',
        `1. Apply the refinement surgically—keep untouched topics, verified resources, projects, and readiness criteria verbatim while enforcing Intuition Before Formalism (mental model → concrete mechanism → formal rigor) and Cumulative Prerequisite Closure (use ONLY Phases 1..${phase.index}; no forward leaks or premature graduate maturity).`,
        '2. Return complete modules (5–7 intuition-first topics, a sharp `misconceptionTrap`, and 2–3 verified resources each), 1–2 solo-executable projects on personal equipment, and 3–4 falsifiable readiness criteria.',
        `3. Resources & Hours: Every module needs >=1 conceptual teaching resource (book/monograph slice, course/lectures, survey/landmark paper, or authoritative technical guide—tool/API docs allowed ONLY as a complementary second reference) and >=1 genuinely free resource (\`isFree: true\`). Use real, specifically titled sources—timeless classics early, current-${currentYear} papers/guides/texts in applied/frontier phases (no promotional vendor posts, ephemeral wrappers, superseded versions, or enterprise-only setups). Scope Books to <=100p topic slices. Estimate \`estimatedHours\` honestly by scope (paper/spec: 3–8h; <=100p book slice: 10–20h; focused course/labs: 10–30h; full course+labs: 30–65h) and size \`baselineHours\` so study is ~45%–55% and hands-on building/debugging/evaluation is ~45%–55%.`,
      ]
        .filter(Boolean)
        .join('\n');

      const refineResp = await generateContentWithFallback(ai, {
        contents: prompt,
        thinkingLevel: ThinkingLevel.MEDIUM,
        systemInstruction:
          'You are a principal practitioner and master teacher surgically refining one phase of an intuition-first mastery curriculum according to learner feedback. Keep untouched items verbatim while applying the requested changes cleanly.',
        responseSchema: phaseRefineSchema,
      });

      const rawText = refineResp.text;
      if (!rawText) {
        return res.status(502).json({
          error: 'Could not refine this phase right now. Please try again.',
        });
      }

      const parsed = safeParseModelJson<Record<string, any> | null>(rawText, null);
      if (!parsed) {
        return res.status(502).json({
          error: 'Could not parse the refined phase response. Please try again.',
        });
      }
      const validModules = Array.isArray(parsed.modules)
        ? parsed.modules.filter(
            (m: any) =>
              m &&
              typeof m === 'object' &&
              ((Array.isArray(m.topics) && m.topics.length > 0) ||
                (Array.isArray(m.resources) && m.resources.length > 0))
          )
        : [];
      if (validModules.length === 0) {
        return res.status(502).json({
          error: 'The refined phase returned no valid modules. Please try again.',
        });
      }
      const phaseId = String(phase.id);
      const phaseIndex = Number(phase.index) || 1;
      const stamp = Date.now().toString(36).slice(-4);

      const refinedPhaseRaw = {
        id: phaseId,
        index: phaseIndex,
        title: String(parsed.title || phase.title),
        subtitle: String(parsed.subtitle || phase.subtitle || ''),
        objective: String(parsed.objective || phase.objective || ''),
        prerequisitePhaseNumbers: Array.isArray(phase.prerequisitePhaseNumbers)
          ? phase.prerequisitePhaseNumbers
          : [],
        baselineHours: Math.max(10, Math.round(Number(parsed.baselineHours) || phase.baselineHours || 160)),
        ...normalizePhaseContent(
          phaseId,
          validModules,
          Array.isArray(parsed.projects) && parsed.projects.length > 0
            ? parsed.projects
            : phase.projects,
          Array.isArray(parsed.competenceGate) && parsed.competenceGate.length > 0
            ? parsed.competenceGate
            : phase.competenceGate,
          stamp
        ),
      };

      const refinedPhase = preserveRefinedPhaseIds(phase, refinedPhaseRaw);
      deduplicateRoadmapResources([refinedPhase]);
      await verifyPhaseResourcesInParallel([refinedPhase], ai);
      deduplicateRoadmapUrlsPostRepair([refinedPhase]);
      await backfillUnderfilledModuleResources([refinedPhase], profession, ai);
      deduplicateRoadmapUrlsPostRepair([refinedPhase]);
      enforcePhaseResourceBalance(refinedPhase);

      return res.json({
        phase: refinedPhase,
        usedFallback: refineResp.usedFallback,
        fallbackModel: refineResp.usedFallback ? FALLBACK_MODEL : undefined,
      });
    } catch (err: any) {
      return handleGeminiRouteError(
        res,
        err,
        'Unable to refine this phase right now. Please try again.'
      );
    }
  });

  // Capability Evaluator: Generate 4 multi-dimensional probes (Understanding, Diagnosis, Judgment, Transfer)
  app.post('/api/gate/examine', async (req, res) => {
    const profession = String(req.body?.profession || '').trim().slice(0, 120);
    const phaseTitle = String(req.body?.phaseTitle || '').trim().slice(0, 160);
    const phaseObjective = String(req.body?.phaseObjective || '').trim().slice(0, 600);
    const evaluationMode =
      req.body?.evaluationMode === 'collaborative' ? 'collaborative' : 'unassisted';
    const modules: Array<{ title: string; topics: string[] }> = Array.isArray(req.body?.modules)
      ? req.body.modules.slice(0, 12).map((m: any) => ({
          title: String(m?.title || '').trim().slice(0, 180),
          topics: Array.isArray(m?.topics)
            ? m.topics.slice(0, 12).map((t: unknown) => String(t || '').trim().slice(0, 160))
            : [],
        }))
      : [];
    const competenceGate: string[] = Array.isArray(req.body?.competenceGate)
      ? req.body.competenceGate.slice(0, 10).map((g: unknown) => String(g || '').trim().slice(0, 300))
      : [];

    if (!profession || !phaseTitle) {
      return res.status(400).json({ error: 'Missing profession or phase context for evaluation.' });
    }

    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error:
          'The Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to run live Capability Evaluations.',
      });
    }

    const prompt = [
      `Design a 4-probe Capability Evaluation for a learner working on "${phaseTitle}" (${profession}).`,
      `Evaluation mode selected: ${
        evaluationMode === 'unassisted'
          ? 'UNASSISTED CHECK (testing internalized mental models, debugging/diagnosis, and transfer without external tools/AI)'
          : 'AI-COLLABORATIVE AUDIT (assuming the learner may use AI tools, so probes must test problem formulation, spotting subtle flaws in AI output, failure diagnosis, and architectural judgment)'
      }.`,
      phaseObjective ? `Phase objective: ${phaseObjective}` : '',
      `Modules covered: ${modules.map((m) => `${m.title} (topics: ${m.topics.join(', ')})`).join(' | ')}`,
      `Readiness criteria: ${competenceGate.join(' ; ')}`,
      'Requirements:',
      '1. Exactly 4 probes focused on durable, tool-agnostic competence (never ephemeral syntax or tool-UI trivia):',
      '   - Understanding: Explain a timeless load-bearing mechanism from first principles and predict behavior when core constraints change.',
      '   - Diagnosis: Isolate the root cause of a realistic, subtle failure or flaw using systematic reasoning.',
      '   - Judgment: Evaluate competing designs or architectural trade-offs under real-world constraints.',
      '   - Transfer: Apply the underlying foundation to an UNFAMILIAR problem, adjacent domain, or shifted toolset that breaks memorized templates.',
      '2. Keep each prompt concrete, falsifiable, and crisp (2–4 sentences) so the learner can answer clearly in 1–2 short paragraphs.',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const examResp = await generateContentWithFallback(ai, {
        contents: prompt,
        thinkingLevel: ThinkingLevel.MEDIUM,
        systemInstruction:
          'You are a candid principal practitioner running a multi-dimensional Capability Evaluation (Understanding, Diagnosis, Judgment, Unfamiliar Transfer). Ask concrete, falsifiable scenario probes that reveal real blind spots rather than rewarding memorized buzzwords.',
        responseSchema: gateExamineResponseSchema,
      });

      const rawText = examResp.text;
      if (!rawText) {
        return res.status(502).json({ error: 'Empty evaluation response from model. Please try again.' });
      }
      const parsed = safeParseModelJson<{ questions?: any[] }>(rawText, { questions: [] });
      const seenProbeIds = new Set<string>();
      const questions = (Array.isArray(parsed.questions) ? parsed.questions : [])
        .filter((q: any) => q && typeof q === 'object' && String(q.prompt || '').trim().length > 0)
        .slice(0, 4)
        .map((q: any, idx: number) => {
          const rawId = String(q.id || '').trim() || `q${idx + 1}`;
          const id = seenProbeIds.has(rawId) ? `q${idx + 1}` : rawId;
          seenProbeIds.add(id);
          return {
            id,
            type: normalizeQuestionType(String(q.type || '')),
            prompt: String(q.prompt).trim(),
            whatGoodLooksLike: String(q.whatGoodLooksLike || ''),
          };
        });
      if (questions.length === 0) {
        return res.status(502).json({
          error: 'Could not generate valid evaluation probes. Please try again.',
        });
      }

      return res.json({
        questions,
        usedFallback: examResp.usedFallback,
        fallbackModel: examResp.usedFallback ? FALLBACK_MODEL : undefined,
      });
    } catch (err: any) {
      return handleGeminiRouteError(
        res,
        err,
        'Could not generate the Capability Evaluation right now. Please try again.'
      );
    }
  });

  // Capability Evaluator Grader: Multi-dimensional ratings + primary gap + optional work artifact audit
  app.post('/api/gate/grade', async (req, res) => {
    const profession = String(req.body?.profession || '').trim().slice(0, 120);
    const phaseTitle = String(req.body?.phaseTitle || '').trim().slice(0, 160);
    const evaluationMode =
      req.body?.evaluationMode === 'collaborative' ? 'collaborative' : 'unassisted';
    const questions = Array.isArray(req.body?.questions) ? req.body.questions.slice(0, 8) : [];
    const answers =
      req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : {};
    const rawArtifact =
      req.body?.artifact && typeof req.body.artifact === 'object' ? req.body.artifact : null;
    const artifactLabel = rawArtifact ? String(rawArtifact.label || '').trim().slice(0, 120) : '';
    const artifactContent = rawArtifact
      ? String(rawArtifact.content || '').trim().slice(0, 12000)
      : '';
    const hasArtifact = artifactContent.length >= 20;

    if (!profession || !phaseTitle || questions.length === 0) {
      return res.status(400).json({ error: 'Missing evaluation probes or answers to grade.' });
    }

    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error:
          'The Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to grade Capability Evaluations.',
      });
    }

    const qaBlock = questions
      .map(
        (q: any, idx: number) =>
          `Probe ${idx + 1} [id=${String(q.id || `q${idx + 1}`).slice(0, 40)}, dimension=${String(q.type || '').slice(0, 40)}]:\nPrompt: ${String(q.prompt || '').slice(0, 1200)}\nRubric target: ${String(q.whatGoodLooksLike || '').slice(0, 800)}\nLearner Response: ${String(answers[q.id] || '(No answer provided)').trim().slice(0, 6000)}`
      )
      .join('\n\n');

    const prompt = [
      `Evaluate this capability assessment for "${phaseTitle}" (${profession}) in ${evaluationMode.toUpperCase()} mode.`,
      'Be candid, specific, and diagnostic:',
      '1. Grade each probe honestly (Pass | Borderline | Needs Work) with strengths, exact blind spots, and reference reasoning.',
      '2. Rate ALL 5 capability dimensions (`dimensionRatings`): Understanding, Execution, Diagnosis, Judgment, Transfer & Adaptability — each as Emerging | Developing | Capable | Resilient with concrete evidence.',
      '3. Diagnose `primaryLimitingFactor` (the #1 gap currently holding back real-world performance) and prescribe `recommendedIntervention` (the single highest-leverage next step to close it).',
      hasArtifact
        ? '4. The learner ALSO submitted a real work artifact below. You MUST populate `artifactAudit` by rigorously inspecting it for concrete defects, edge cases, risk/reliability holes, sound patterns, and highest-leverage next revision.'
        : '4. No work artifact was submitted; omit `artifactAudit`.',
      '5. Set `passed: true` ONLY when capability is genuinely solid (at least 3 Pass verdicts or >=3 dimensions at Capable/Resilient, zero Needs Work verdicts across all probes, and artifactAudit is not Needs Refactor).',
      '',
      qaBlock,
      hasArtifact
        ? `\nSUBMITTED WORK ARTIFACT${artifactLabel ? ` (${artifactLabel})` : ''}:\n\`\`\`\n${artifactContent}\n\`\`\``
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const gradeResp = await generateContentWithFallback(ai, {
        contents: prompt,
        thinkingLevel: ThinkingLevel.MEDIUM,
        systemInstruction:
          'You are a candid principal practitioner evaluating real-world capability across Understanding, Execution, Diagnosis, Judgment, and Transfer & Adaptability. Never flatter vague answers—pinpoint exact blind spots and give actionable technical critique.',
        responseSchema: gateGradeResponseSchema,
      });

      const rawText = gradeResp.text;
      if (!rawText) {
        return res.status(502).json({ error: 'Empty evaluation response from model. Please try again.' });
      }
      const parsed = safeParseModelJson<Record<string, any> | null>(rawText, null);
      if (!parsed) {
        return res.status(502).json({ error: 'Could not parse evaluation response. Please try again.' });
      }
      const feedback = (Array.isArray(parsed.feedback) ? parsed.feedback : []).map(
        (f: any, idx: number) => ({
          questionId: String(f.questionId || questions[idx]?.id || `q${idx + 1}`),
          verdict: normalizeGradeVerdict(String(f.verdict || '')),
          strengths: String(f.strengths || ''),
          blindSpots: String(f.blindSpots || ''),
          modelInsight: String(f.modelInsight || ''),
        })
      );
      if (feedback.length === 0) {
        return res.status(502).json({
          error: 'Evaluation response was incomplete. Please try again.',
        });
      }

      const seenDimensions = new Set<string>();
      const dimensionRatings = (
        Array.isArray(parsed.dimensionRatings) ? parsed.dimensionRatings : []
      )
        .map((d: any) => ({
          dimension: normalizeDimensionName(String(d?.dimension || '')),
          level: normalizeRatingLevel(String(d?.level || '')),
          evidence: String(d?.evidence || ''),
        }))
        .filter((d) => {
          if (seenDimensions.has(d.dimension)) return false;
          seenDimensions.add(d.dimension);
          return true;
        })
        .slice(0, 5);

      const rawAudit = hasArtifact && parsed.artifactAudit ? parsed.artifactAudit : null;
      const artifactAudit = rawAudit
        ? {
            verdict: normalizeArtifactVerdict(String(rawAudit.verdict || '')),
            summary: String(rawAudit.summary || ''),
            criticalFlaws: Array.isArray(rawAudit.criticalFlaws)
              ? rawAudit.criticalFlaws.map(String).slice(0, 6)
              : [],
            strongPatterns: Array.isArray(rawAudit.strongPatterns)
              ? rawAudit.strongPatterns.map(String).slice(0, 4)
              : [],
            nextRefactor: String(rawAudit.nextRefactor || ''),
          }
        : undefined;

      const passCount = feedback.filter((f: any) => f.verdict === 'Pass').length;
      const needsWorkCount = feedback.filter((f: any) => f.verdict === 'Needs Work').length;
      const capableDimCount = dimensionRatings.filter(
        (d: any) => d.level === 'Capable' || d.level === 'Resilient'
      ).length;
      const artifactBlocksPass = artifactAudit?.verdict === 'Needs Refactor';
      const strictPassed =
        Boolean(parsed.passed) &&
        needsWorkCount === 0 &&
        (passCount >= Math.max(2, questions.length - 1) || capableDimCount >= 3) &&
        !artifactBlocksPass;

      return res.json({
        passed: strictPassed,
        evaluationMode,
        overallVerdict: String(parsed.overallVerdict || ''),
        primaryLimitingFactor: String(parsed.primaryLimitingFactor || ''),
        recommendedIntervention: String(parsed.recommendedIntervention || ''),
        dimensionRatings,
        feedback,
        artifactAudit,
        usedFallback: gradeResp.usedFallback,
        fallbackModel: gradeResp.usedFallback ? FALLBACK_MODEL : undefined,
      });
    } catch (err: any) {
      return handleGeminiRouteError(
        res,
        err,
        'Could not evaluate your responses right now. Please try again.'
      );
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Canon server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
