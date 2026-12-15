import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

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
    jobReadyAfterPhase: {
      type: Type.INTEGER,
      description:
        '1-indexed phaseNumber marking the entry-to-mid-level Job-Ready Core milestone (~60–70% of phases).',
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
                  description: 'Specific, concrete technical or domain module title.',
                },
                coreScope: {
                  type: Type.STRING,
                  description:
                    '1-2 concrete sentences listing the exact mechanisms, theories, tools, or workflows this module must cover.',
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
    'jobReadyAfterPhase',
    'projectSpine',
    'phases',
  ],
  propertyOrdering: [
    'title',
    'domain',
    'tagline',
    'competenceOutcome',
    'jobReadyAfterPhase',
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
        'True ONLY if the learner demonstrates solid capability across dimensions (at least 3 Pass verdicts or >=3 dimensions at Capable/Resilient, zero Needs Work verdicts on Understanding/Diagnosis, and if an artifact was submitted, artifactAudit.verdict is not Needs Refactor).',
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

function normalizeQuestionType(
  raw: string
): 'Understanding' | 'Diagnosis' | 'Judgment' | 'Transfer' {
  const lower = (raw || '').toLowerCase();
  if (lower.includes('trans')) return 'Transfer';
  if (lower.includes('diag') || lower.includes('debug')) return 'Diagnosis';
  if (lower.includes('judg') || lower.includes('arch')) return 'Judgment';
  return 'Understanding';
}

function normalizeDimensionName(
  raw: string
): 'Understanding' | 'Execution' | 'Diagnosis' | 'Judgment' | 'Transfer & Adaptability' {
  const lower = (raw || '').toLowerCase();
  if (lower.includes('exec') || lower.includes('perf')) return 'Execution';
  if (lower.includes('diag') || lower.includes('debug')) return 'Diagnosis';
  if (lower.includes('judg') || lower.includes('eval')) return 'Judgment';
  if (lower.includes('trans') || lower.includes('adapt')) return 'Transfer & Adaptability';
  return 'Understanding';
}

function normalizeRatingLevel(
  raw: string
): 'Emerging' | 'Developing' | 'Capable' | 'Resilient' {
  const lower = (raw || '').toLowerCase();
  if (lower.includes('resil')) return 'Resilient';
  if (lower.includes('capab')) return 'Capable';
  if (lower.includes('devel')) return 'Developing';
  return 'Emerging';
}

function normalizeGradeVerdict(raw: string): 'Pass' | 'Borderline' | 'Needs Work' {
  const lower = (raw || '').toLowerCase();
  if (lower.includes('pass')) return 'Pass';
  if (lower.includes('border')) return 'Borderline';
  return 'Needs Work';
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

function normalizeFormat(raw: string): 'Book' | 'Documentation' | 'Course' | 'Practice' {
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

function normalizeUrl(raw: string, _fallbackQuery?: string): string {
  const trimmed = (raw || '').trim();
  if (
    (trimmed.startsWith('https://') || trimmed.startsWith('http://')) &&
    !trimmed.toLowerCase().includes('google.com/search') &&
    !trimmed.toLowerCase().includes('vertexaisearch.cloud.google.com')
  ) {
    return trimmed;
  }
  return '';
}

function normalizeArtifactVerdict(raw: string): 'Strong' | 'Acceptable' | 'Needs Refactor' {
  const lower = (raw || '').toLowerCase();
  if (lower.includes('strong')) return 'Strong';
  if (lower.includes('accept')) return 'Acceptable';
  return 'Needs Refactor';
}

function significantWords(text: string): string[] {
  const stop = new Set([
    'the', 'and', 'for', 'with', 'from', 'into', 'guide', 'introduction', 'book',
    'edition', 'second', 'third', 'fourth', 'handbook', 'manual', 'principles', 'of', 'in', 'to', 'on', 'a', 'an',
  ]);
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !stop.has(w));
}

function titlesMatchStrictly(requestedTitle: string, candidateTitle: string): boolean {
  const reqWords = significantWords(requestedTitle);
  const candSet = new Set(significantWords(candidateTitle));
  if (reqWords.length === 0 || candSet.size === 0) return false;
  const matched = reqWords.filter((w) => candSet.has(w)).length;
  return matched / reqWords.length >= 0.75;
}

function normalizeTitleCacheKey(title: string): string {
  return significantWords(title).sort().join(' ');
}

function isDisallowedSearchOrRedirectUrl(rawUrl: string): boolean {
  const lower = (rawUrl || '').trim().toLowerCase();
  return (
    !lower ||
    lower.includes('google.com/search') ||
    lower.includes('bing.com/search') ||
    lower.includes('duckduckgo.com/?q=') ||
    lower.includes('vertexaisearch.cloud.google.com')
  );
}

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

function authorMatches(requestedAuthor: string, candidateAuthors: string[]): boolean {
  const reqSurname = requestedAuthor
    .split(/[,&;/]| and /i)[0]
    .replace(/\(.*?\)/g, '')
    .trim()
    .split(/\s+/)
    .pop()
    ?.toLowerCase();
  if (!reqSurname || reqSurname.length < 3) return true;
  if (/o'reilly|press|springer|wiley|mit|google|official|foundation|project/i.test(reqSurname)) {
    return true;
  }
  if (candidateAuthors.length === 0) return false;
  return candidateAuthors.some((a) => a.toLowerCase().includes(reqSurname));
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
  if (primaryAuthor.length >= 3 && !/o'reilly|press|springer|wiley|mit|google|official/i.test(primaryAuthor)) {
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

function isPrivateOrReservedIp(rawIp: string): boolean {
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

// Strict live HTTP reachability check: rejects search URLs, SSRF hosts, 404/410/5xx, and timeouts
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
        const resp = await fetch(currentUrl, {
          method,
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
            Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
          },
        });
        if (resp.status >= 300 && resp.status < 400) {
          const loc = resp.headers.get('location');
          if (!loc) return resp.status;
          const nextUrl = new URL(loc, currentUrl).toString();
          if (isDisallowedSearchOrRedirectUrl(nextUrl)) return 404;
          if (!(await isSafePublicHttpUrl(nextUrl))) return 0;
          currentUrl = nextUrl;
          continue;
        }
        return resp.status;
      } finally {
        clearTimeout(timer);
      }
    }
    return 302;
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
    return (
      (status >= 200 && status < 400) ||
      status === 401 ||
      status === 403 ||
      status === 429
    );
  } catch {
    return false;
  }
}

// Fetch the HTML <title> of a public URL (bounded read + SSRF-safe) to verify shallow parent links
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
        if (!loc) return '';
        const nextUrl = new URL(loc, currentUrl).toString();
        if (isDisallowedSearchOrRedirectUrl(nextUrl) || !(await isSafePublicHttpUrl(nextUrl))) {
          return '';
        }
        currentUrl = nextUrl;
        continue;
      }
      if (!resp.ok && resp.status !== 206) return '';
      const html = (await resp.text()).slice(0, 32768);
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

function pageTitleMatchesResource(pageTitle: string, expectedTitle: string): boolean {
  const reqWords = significantWords(expectedTitle);
  const pageWords = new Set(significantWords(pageTitle));
  if (reqWords.length === 0 || pageWords.size === 0) return false;
  const matched = reqWords.filter((w) => pageWords.has(w)).length;
  return matched >= 2 || (reqWords.length <= 2 && matched >= 1) || matched / reqWords.length >= 0.5;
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

      // Live-verify EVERY grounded candidate URL in code (never trust unverified model output!)
      await Promise.all(
        candidatePairs.map(async ({ key, url }) => {
          if (await verifyHttpUrlLive(url)) {
            repaired.set(key, url);
            return;
          }
          const parent = await tryDedicatedHostParentRecovery(url, titleByKey.get(key));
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
  allPhases: any[] = phases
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
    paidOnlyTopUp: boolean;
    existingInMod: string[];
  }> = [];

  for (const phase of allPhases) {
    for (const mod of phase.modules || []) {
      const list: any[] = Array.isArray(mod.resources) ? mod.resources : [];
      for (const r of list) {
        if (
          r.linkStatus === 'verified' &&
          typeof r.url === 'string' &&
          (r.url.startsWith('https://') || r.url.startsWith('http://')) &&
          !isDisallowedSearchOrRedirectUrl(r.url)
        ) {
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
      const verified = list.filter(
        (r) =>
          r.linkStatus === 'verified' &&
          typeof r.url === 'string' &&
          (r.url.startsWith('https://') || r.url.startsWith('http://')) &&
          !isDisallowedSearchOrRedirectUrl(r.url)
      );
      const hasNoFree = verified.length > 0 && verified.every((r) => !r.isFree);
      if (verified.length < 2) {
        underfilled.push({
          key: `b${seq++}`,
          phase,
          mod,
          needed: 2 - verified.length,
          needsFree: verified.every((r) => !r.isFree),
          paidOnlyTopUp: false,
          existingInMod: verified.map((r) => String(r.title || '').trim()).filter(Boolean),
        });
      } else if (hasNoFree) {
        // Deterministically ensure every module has >=1 genuinely free primary source without rewriting the whole phase
        underfilled.push({
          key: `b${seq++}`,
          phase,
          mod,
          needed: 1,
          needsFree: true,
          paidOnlyTopUp: true,
          existingInMod: verified.map((r) => String(r.title || '').trim()).filter(Boolean),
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
          existingUrlKeys.add(r.url.trim().toLowerCase().replace(/\/+$/, ''));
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
      const prompt = [
        `Use Google Search to find live, authoritative, domain-native replacement learning resources for under-filled modules in the "${roadmapTitle}" curriculum.`,
        'Each resource MUST have a real, currently live exact HTTPS URL (official documentation, university course, open textbook, canonical textbook/publisher page, or seminal paper—NEVER google.com/search, vertexaisearch, or generic homepages).',
        'Prefer genuinely FREE primary resources (official docs, open-access textbooks, university lecture series, standards, or papers). For any module marked [MUST BE FREE], return ONLY a 100% free publicly readable resource (never a paid commercial book).',
        'CUMULATIVE PREREQUISITE CLOSURE: Every replacement resource MUST be learnable using ONLY the phases listed in TAUGHT_SO_FAR and MUST NOT presuppose or jump ahead to any topic, tool, or framework listed in NOT_YET_TAUGHT.',
        'For any Book resource, scope LENGTH_NOTE to a focused topic slice totaling <=100p.',
        avoidSample ? `DO NOT repeat these already-assigned titles: ${avoidSample}` : '',
        'Return one line per requested candidate in the EXACT pipe-delimited format:',
        'KEY | FORMAT (Book|Documentation|Course|Practice) | TITLE | AUTHOR_OR_SOURCE | LENGTH_NOTE | HOURS (integer) | https://... | WHY_ONE_SENTENCE',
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
          return `${item.key} (return ${item.needed + 1} distinct candidates${item.needsFree ? ', MUST BE FREE' : ''}) | Phase ${pIdx}: ${item.phase.title} — Module: ${item.mod.title} (${String(item.mod.summary || '').slice(0, 140)})${item.existingInMod.length > 0 ? ` | Already has: ${item.existingInMod.join(', ')}` : ''} | TAUGHT_SO_FAR: ${taughtSoFar}${notYetTaught ? ` | NOT_YET_TAUGHT (DO NOT PRESUPPOSE): ${notYetTaught}` : ''}`;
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

      // Live-verify all backfill candidates in parallel (falling back to deterministic book/doc URL recovery)
      const verifiedUrls = await Promise.all(
        parsedCandidates.map(async (cand) => {
          if (await verifyHttpUrlLive(cand.url)) return cand.url;
          const recovered = await tryDeterministicUrlRecovery(cand);
          return recovered || '';
        })
      );

      return { batch, parsedCandidates, verifiedUrls };
    })
  );

  for (const { batch, parsedCandidates, verifiedUrls } of batchResults) {
    const itemByKey = new Map(batch.map((b) => [b.key.toLowerCase(), b]));
    for (let i = 0; i < parsedCandidates.length; i++) {
      const liveUrl = verifiedUrls[i];
      if (!liveUrl) continue;
      const urlNorm = liveUrl.trim().toLowerCase().replace(/\/+$/, '');
      if (existingUrlKeys.has(urlNorm)) continue;
      const cand = { ...parsedCandidates[i], url: liveUrl };
      const slot = itemByKey.get(cand.key);
      if (!slot) continue;

      const currentVerified = (slot.mod.resources || []).filter(
        (r: any) => r.linkStatus === 'verified' && r.url
      );
      const alreadyHasFree = currentVerified.some((r: any) => Boolean(r.isFree));
      if (slot.paidOnlyTopUp) {
        if (alreadyHasFree) continue;
      } else if (currentVerified.length >= 2) {
        continue;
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

      const treatAsFree = slot.needsFree ? true : cand.format !== 'Book';
      const newRes = {
        id: `${slot.mod.id}-rb${currentVerified.length + 1}`,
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

      if (slot.paidOnlyTopUp && currentVerified.length >= 2) {
        // Keep the first canonical paid resource and pair it with the new verified free primary source
        slot.mod.resources = [currentVerified[0], newRes];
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
      if (rawUrl && (await verifyHttpUrlLive(rawUrl))) {
        let rejectGenericHomepage = false;
        try {
          const parsed = new URL(rawUrl);
          const segments = parsed.pathname.split('/').filter(Boolean);
          if (segments.length === 0 && entry.resItem.title) {
            const pageTitle = await fetchLivePageTitle(rawUrl);
            if (pageTitle && !pageTitleMatchesResource(pageTitle, String(entry.resItem.title))) {
              rejectGenericHomepage = true;
            }
          }
        } catch {
          // ignore parse edge cases
        }

        if (!rejectGenericHomepage) {
          entry.resItem.url = rawUrl;
          entry.resItem.linkStatus = 'verified';
          if (entry.titleKey) {
            verifiedByTitleKey.set(entry.titleKey, rawUrl);
          }
          return;
        }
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
      const verified = list.filter(
        (r) =>
          r.linkStatus === 'verified' &&
          typeof r.url === 'string' &&
          (r.url.startsWith('https://') || r.url.startsWith('http://')) &&
          !isDisallowedSearchOrRedirectUrl(r.url)
      );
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

function isQuotaExhaustedError(err: any): boolean {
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
function isHardDailyQuotaError(err: any): boolean {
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

function extractRetryDelayMs(err: any, attempt: number): number {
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

  try {
    const resp = await generateWithRetry(() =>
      ai.models.generateContent({
        model: PRIMARY_MODEL,
        contents: params.contents,
        config: primaryConfig,
      })
    );
    return { text: (resp.text ?? '').trim(), usedFallback: false };
  } catch (primaryErr: any) {
    const status = Number(primaryErr?.status || primaryErr?.code);
    const msg = String(primaryErr?.message || '').toLowerCase();
    const canFallback =
      isQuotaExhaustedError(primaryErr) ||
      status === 503 ||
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
    const resp = await generateWithRetry(
      () =>
        ai.models.generateContent({
          model: FALLBACK_MODEL,
          contents: params.contents,
          config: fallbackConfig,
        }),
      4
    );
    return { text: (resp.text ?? '').trim(), usedFallback: true };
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

// Fast live-grounded landscape pre-pass before Stage 1 (strictly domain-agnostic).
// Anchors Stage 1 to both the theoretical/academic canon and the current-year practitioner production bar
// so run-to-run variance and missing core pillars drop sharply without hardcoding domain lists.
async function fetchFieldLandscapeBrief(ai: GoogleGenAI, profession: string): Promise<string> {
  const currentYear = new Date().getFullYear();
  const prompt = [
    `Use Google Search to produce a crisp, factual ${currentYear} practitioner landscape brief for someone learning to become a genuinely independent "${profession}".`,
    'Keep it concise (under 450 words total) with exactly 4 dense bullet sections:',
    '1. ACADEMIC & THEORETICAL CANON (PILLARS & CORE SUB-DISCIPLINES): 6–10 load-bearing foundational and applied pillars, explicitly naming the essential theoretical foundations and core sub-disciplines that rigorous formal curricula require for this exact role.',
    `2. PRACTITIONER PRODUCTION BAR & STANDARDS (${currentYear}): Mandatory implementation languages, runtimes, official standards, specifications, or benchmarks that working practitioners in this role are expected to command today (avoid obsolete versions).`,
    '3. DURABLE CORE TOOLS & METHODS: Timeless or current-generation primary tools, open standards, and workflows used in real practice (not short-lived hype wrappers).',
    '4. CRITICAL FAILURE MODES & CLASSICAL BRIDGES: Classical first-principles paradigms and real-world failure modes that must not be bypassed.',
    'Write plain, dense bullets with zero fluff or preamble.',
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
      if (text && text.length >= 60) {
        return text.slice(0, 4200);
      }
    } catch (err: any) {
      console.info(
        `[canon] Grounded landscape pre-pass skipped on ${modelName} (${Number(err?.status || err?.code) || 'error'}).`
      );
    }
  }
  return '';
}

function normalizeOutline(parsed: any, fallbackTitle: string) {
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

  const rawJobReady = Number(parsed?.jobReadyAfterPhase);
  const jobReadyAfterPhase =
    Number.isInteger(rawJobReady) && rawJobReady >= 1 && rawJobReady <= phases.length
      ? rawJobReady
      : undefined;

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

  return {
    title: String(parsed?.title || fallbackTitle).trim(),
    domain: String(parsed?.domain || 'Custom Discipline').trim(),
    tagline: String(parsed?.tagline || '').trim(),
    competenceOutcome: String(parsed?.competenceOutcome || '').trim(),
    ...(jobReadyAfterPhase ? { jobReadyAfterPhase } : {}),
    ...(projectSpine && projectSpine.length > 0 ? { projectSpine } : {}),
    phases,
  };
}

function normalizeExpandedPhase(roadmapId: string, outline: any, detail: any, pIdx: number) {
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
    modules: rawModules.map((mod: any, mIdx: number) => {
      const modId = `${phaseId}-m${mIdx + 1}`;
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
            url: normalizeUrl(
              String(resItem.url || ''),
              `${resItem.title || ''} ${resItem.authorOrSource || ''}`
            ),
            whyThisResource: String(resItem.whyThisResource || ''),
          })
        ),
      };
    }),
    projects: (Array.isArray(detail?.projects) ? detail.projects : []).map(
      (proj: any, projIdx: number) => ({
        id: `${phaseId}-proj${projIdx + 1}`,
        title: String(proj.title || `Project ${projIdx + 1}`),
        brief: String(proj.brief || ''),
        deliverables: Array.isArray(proj.deliverables) ? proj.deliverables.map(String) : [],
        skillsProven: Array.isArray(proj.skillsProven) ? proj.skillsProven.map(String) : [],
      })
    ),
    competenceGate: (Array.isArray(detail?.competenceGate) ? detail.competenceGate : []).map(
      (gate: any, gIdx: number) => ({
        id: `${phaseId}-g${gIdx + 1}`,
        statement: String(gate.statement || ''),
      })
    ),
  };
}

// Stage 1.5: Pre-Expansion Outline Audit (catches global phase-ordering & missing-pillar defects while the graph is still mutable)
async function auditOutlineBeforeExpansion(
  ai: GoogleGenAI,
  profession: string,
  outline: any,
  landscapeBrief: string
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
              description: 'Either "prerequisite_order" or "missing_core_pillar".',
            },
            concreteFix: {
              type: Type.STRING,
              description:
                'One concrete, surgical instruction specifying the exact phase reorder, module move, or missing core pillar/language to add.',
            },
          },
          required: ['issueType', 'concreteFix'],
        },
      },
    },
    required: ['issues'],
  };

  try {
    const prompt = [
      `Audit this draft curriculum outline for "${profession}" for MATERIAL global structural defects BEFORE full expansion.`,
      'Do NOT nitpick phrasing or style. Return an issue ONLY if one of these 2 hard global invariants is clearly broken:',
      '1. prerequisite_order: Cumulative Prerequisite Closure is broken at the phase/module level—a phase, module, tool, or projectDirection in Phase N presupposes a concept, language, framework, or paradigm that is only taught in a later Phase M > N (or omits a required prerequisite phase).',
      '2. missing_core_pillar: A genuinely load-bearing theoretical foundation, core sub-discipline, or mandatory implementation language/runtime required for independent competence in this exact role (especially one highlighted in the grounded landscape brief below) is completely missing from the outline.',
      'If the outline has clean prerequisite ordering and covers all load-bearing pillars, return {"issues": []}.',
      landscapeBrief ? `\nGROUNDED LANDSCAPE BRIEF:\n${landscapeBrief}` : '',
      '\nDRAFT OUTLINE:',
      JSON.stringify(outline),
    ]
      .filter(Boolean)
      .join('\n');

    const resp = await generateContentWithFallback(ai, {
      contents: prompt,
      thinkingLevel: ThinkingLevel.MEDIUM,
      systemInstruction:
        'You are a strict curriculum architect auditing a draft syllabus graph for prerequisite inversions and missing load-bearing pillars. Return only indisputable structural defects; return an empty list when the outline is sound.',
      responseSchema: outlineAuditSchema,
    });

    const parsed = resp.text ? JSON.parse(resp.text) : { issues: [] };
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

  let landscapeBrief = '';
  if (!isRevision) {
    onProgress?.('Grounding current-year standards & core pillars...');
    landscapeBrief = await fetchFieldLandscapeBrief(ai, profession);
  }
  onProgress?.(
    isRevision
      ? 'Revising curriculum outline...'
      : 'Architecting prerequisite phases & project spine...'
  );

  const landscapeBlock = landscapeBrief
    ? [
        '',
        `CURRENT-YEAR FIELD LANDSCAPE BRIEF (LIVE-GROUNDED — ensure every load-bearing pillar, core sub-discipline, mandatory language/runtime, current standard, and classical bridge below is honestly represented where appropriate for "${profession}"):`,
        landscapeBrief,
      ].join('\n')
    : '';

  const prompt = isRevision
    ? [
        `Revise the draft mastery curriculum outline for "${profession}" based on the calibration instructions below.`,
        '',
        'CURRENT DRAFT OUTLINE:',
        JSON.stringify(previousOutline),
        '',
        `REVISION INSTRUCTIONS: ${revisionNote}`,
        '',
        'REVISION RULES:',
        '1. Honor every revision instruction precisely (reorder phases, relocate modules, add missing core pillars/languages, deepen, swap stacks, or skip fundamentals as requested) while strictly enforcing Cumulative Prerequisite Closure (no module, tool, or projectDirection in Phase N may presuppose anything taught only in a later Phase M > N) and canonical depth across all remaining phases.',
        '2. Re-number `phaseNumber` sequentially from 1, keep `prerequisitePhaseNumbers` accurate, and update `jobReadyAfterPhase` and `projectSpine` to match the revised phases.',
        '3. Keep 2 to 4 concrete modules per phase (typically 3; use 2 only for naturally tight bridge/applied phases; one cohesive discipline per phase), compute `baselineHours` bottom-up (~45–75h per deep module, ~25–45h per lighter applied module—never MOOC-brochure underestimates), and use current-generation tools/standards only.',
      ]
        .filter(Boolean)
        .join('\n')
    : [
        `Design the definitive, authoritative mastery curriculum for someone starting from genuine zero to become an independent, high-craft ${profession}.`,
        landscapeBlock,
        '',
        'CURRICULUM PRINCIPLES:',
        '1. Intuition Before Formalism & Unhurried Foundations (~40%–50% of roadmap): Assume genuine zero prior background. Sequence early phases so learners grasp *why* each concept exists, the real-world problem it solves, and its visual, physical, or causal mental model before layering on formal notation, equations, or dense specifications—Intuition Before Formalism builds intuition *toward* full formal rigor, never *instead of* it. Never skip, compress, or water down any load-bearing theoretical or formal foundation; give each dedicated, unhurried foundational coverage proportional to what independent mastery in that discipline genuinely requires. Never cram two distinct foundational disciplines into one phase—neither in Phase 1 nor in subsequent foundational phases—and never drop beginners into premature senior/graduate formality before the underlying intuition is built. Never bypass a field’s classical/first-principles paradigm or merge it into the same phase as modern complex architectures—give each its own dedicated phase when both are load-bearing prerequisites.',
        '2. 5-Year Durability (Timeless Concepts, Current Vehicles), Solo-Accessible Defaults & Locked `projectSpine`: Every phase and module must teach durable first-principles mechanisms that will still matter in 5–10 years, practiced through today’s canonical open standards and mainstream tools. Never dedicate a phase or module to a fleeting wrapper or vendor hype cycle—whenever a modern tool is used, teach the underlying mechanism so the learner can swap tools effortlessly. Pair every phase (including foundational ones) with approachable hands-on projects executable independently by a solo learner using standard personal equipment, open/free-tier tools, compact representative sample inputs, or accessible simulated fallbacks for industrial-scale, compute-heavy, or restricted workflows (never require expensive enterprise infrastructure, specialized institutional labs, or multi-person teams). Define 1–2 concrete named anchor artifacts in `projectSpine` with explicit `"Phase N: ..."` evolution milestones so later phases harden, instrument, and extend earlier builds cleanly.',
        '3. Four Pre-Finalization Invariants (audit silently before answering): (a) early foundational phases give a complete beginner unhurried clarity so higher-level concepts click effortlessly; (b) **No Skipped Bridge Layers & Core-Pillar Completeness**: across every `Phase N → Phase N+1` transition, no intermediate foundational or classical paradigm is bypassed or squeezed into 1–2 rushed modules inside an advanced phase, and every core capability and sub-discipline an independent practitioner relies on is covered; (c) **Build-Before-Critique**: never include an auditing, governance, compliance, hardening, or failure-analysis module for a system or capability unless an earlier or current module explicitly teaches how to design, build, or operate that capability first; (d) **Cumulative Prerequisite Closure**: at every Phase N, the learner knows ONLY Phases 1..N-1—every module, tool, standard, and `projectDirection` in Phase N must be learnable and executable with ONLY that cumulative background, never presupposing a concept, framework, or level of maturity that is untaught or deferred to a later Phase M > N.',
        '4. Pure Bottom-Up Sizing, One Discipline Per Phase & `jobReadyAfterPhase`: Trace the real-world independent practitioner bar back to zero. Scope each phase to at most ONE cohesive discipline/craft layer of 2 to 4 concrete modules (typically 3–4 full modules for genuine-zero foundational phases so beginners build rock-solid command; use 2 only for naturally tight bridge or specialized applied phases, never to cut corners on a major discipline) at the profession’s real abstraction level—never compress two distinct core paradigms into one phase. Compute `baselineHours` strictly bottom-up with no preset roadmap cap: price each deep module at ~45–75h (~45%–55% active study, ~45%–55% hands-on building, debugging, and capability evaluation) and lighter applied modules at ~25–45h—never lowball dense 3–4 module phases to 80–120h. Set `jobReadyAfterPhase` at the realistic entry-to-mid-level hireable milestone (~60%–70% of phases), reserving advanced specialization, production-scale operations, and senior/principal governance or architecture for phases after it.',
        '5. Clean Prerequisite DAG: Declare exact `prerequisitePhaseNumbers` for every phase (`[]` for Phase 1) so knowledge compounds cleanly.',
      ]
        .filter(Boolean)
        .join('\n');

  const archResp = await generateContentWithFallback(ai, {
    contents: prompt,
    thinkingLevel: ThinkingLevel.HIGH,
    systemInstruction:
      'You are a principal practitioner and master curriculum chair designing an authoritative, intuition-first zero-to-mastery syllabus. Build concrete visual, physical, and causal mental models before formalism, enforce clean prerequisite progression, and size every phase honestly for independent real-world competence.',
    responseSchema: curriculumArchitectureSchema,
  });

  if (!archResp.text) {
    throw new Error('The curriculum architect returned an empty response. Please try again.');
  }

  const normalized = normalizeOutline(JSON.parse(archResp.text), profession);
  if (normalized.phases.length === 0) {
    throw new Error('Could not design curriculum phases. Please try again.');
  }

  let anyFallback = archResp.usedFallback;

  // Stage 1.5: Audit fresh outlines for cross-phase ordering & missing pillars while the graph is still reorderable
  if (!isRevision && !skipOutlineAudit) {
    onProgress?.('Auditing outline prerequisite order & core coverage...');
    const audit = await auditOutlineBeforeExpansion(ai, profession, normalized, landscapeBrief);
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
          revisionNote: `Fix ALL structural audit defects below cleanly (reorder phases, move modules, or add missing core pillars as needed while keeping all other strong phases intact):\n${repairInstructions}`,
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

  // Shared full-roadmap outline context (including locked projectSpine, jobReadyAfterPhase, and every phase's modules)
  // so Stage 2 batches can run in parallel while preserving exact longitudinal artifact continuity and avoiding cross-phase overlap.
  const projectSpineBlock =
    Array.isArray(outline.projectSpine) && outline.projectSpine.length > 0
      ? [
          '',
          'LOCKED PROJECT SPINE (USE THESE EXACT ANCHOR ARTIFACT NAMES & PHASE CONTRACTS SO PARALLEL BATCHES COMPOUND SEAMLESSLY):',
          ...outline.projectSpine.map(
            (s: any) =>
              `- Artifact "${s.artifactName}": ${s.arcSummary} | Milestones: ${(s.phaseMilestones || []).join(' -> ')}`
          ),
        ].join('\n')
      : '';

  const jobReadyBlock = outline.jobReadyAfterPhase
    ? `\nJOB-READY CORE MILESTONE: Phases 1–${outline.jobReadyAfterPhase} form the Job-Ready Core; Phases ${outline.jobReadyAfterPhase + 1}–${outlines.length} form Senior Mastery.`
    : '';

  const fullRoadmapPlanContext = [
    '',
    'FULL ROADMAP PLAN (SHARED CONTEXT ACROSS ALL PHASES — DO NOT DUPLICATE OTHER PHASES’ TOPICS OR NON-BOOK RESOURCES):',
    ...outlines.map((p) => {
      const modTitles = (p.plannedModules || []).map((m: any) => m.title).join(', ');
      return `- Phase ${p.phaseNumber}: ${p.title} | Modules: ${modTitles}${p.projectDirection ? ` | Planned Project: ${p.projectDirection}` : ''}`;
    }),
    projectSpineBlock,
    jobReadyBlock,
  ]
    .filter(Boolean)
    .join('\n');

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

  const expandBatch = async (batchOutlines: any[], extraContextBlock = '') => {
    const requestedNums = batchOutlines.map((o) => o.phaseNumber).join(', ');
    const maxBatchPhase = Math.max(...batchOutlines.map((o) => Number(o.phaseNumber) || 1));
    const taughtPhasesSummary = outlines
      .filter((p) => p.phaseNumber <= maxBatchPhase)
      .map((p) => `- Phase ${p.phaseNumber}: ${p.title} (${(p.plannedModules || []).map((m: any) => m.title).join(', ')})`)
      .join('\n');
    const futurePhasesSummary = outlines
      .filter((p) => p.phaseNumber > maxBatchPhase)
      .map((p) => `- Phase ${p.phaseNumber}: ${p.title} (${(p.plannedModules || []).map((m: any) => m.title).join(', ')})`)
      .join('\n');
    const cumulativeFenceBlock = [
      '',
      'CUMULATIVE PREREQUISITE BOUNDARY FOR THIS BATCH (STRICTLY ENFORCED):',
      'For each Phase N in this batch, the learner knows ONLY Phases 1..N (NOT any later Phase M > N, including a later phase inside this same batch).',
      `TAUGHT THROUGH PHASE ${maxBatchPhase}:`,
      taughtPhasesSummary,
      futurePhasesSummary
        ? `NOT YET TAUGHT (PHASES > ${maxBatchPhase} — STRICTLY FORBIDDEN to presuppose or cite in topics, assigned resources, or projects):\n${futurePhasesSummary}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    const batchPrompt = [
      `Expand Phases [${requestedNums}] (out of ${outlines.length} total phases) for the "${roadmapTitle}" mastery roadmap.`,
      fullRoadmapPlanContext,
      cumulativeFenceBlock,
      extraContextBlock,
      '',
      `PHASES TO EXPAND IN THIS BATCH (return every phaseNumber [${requestedNums}] and expand every plannedModule in exact order without dropping or merging any module):`,
      JSON.stringify(batchOutlines),
      '',
      'EXPANSION PRINCIPLES:',
      '1. Intuition-First Topics (5 to 7 per module) & Misconception Trap: Order each module’s topics from motivating problem & visual/physical/causal mental model → concrete mechanism on real examples → formal notation, rules, or edge cases. Explicitly cover every mechanism in Stage 1 `coreScope`. In `misconceptionTrap`, name the single most common false mental model learners hold and the concrete reality or counter-example that fixes it.',
      '2. Canonical, Intuition-Building Resources (default 2 sharp complementary resources per module; add a 3rd only when genuinely essential): Prioritize visual, geometric, worked-example, and master-teacher works over dry reference manuals or theorem-first treatises (pair 1 intuition/primary resource with 1 practical/reference resource). Include at least ONE genuinely free primary resource (`isFree: true`: official docs, open-access textbook, university course, open standard/RFC, or seminal paper) in every module; paid classics are welcome alongside when marked `isFree: false`. Every assigned resource must satisfy **Cumulative Prerequisite Closure**—genuinely readable and executable using ONLY Phases 1..N (never presupposing untaught frameworks, later-phase tools, papers/topics taught in Phases M > N, or graduate/PhD maturity in early phases). Scale resource depth smoothly with phase maturity: start with visual, concrete primers and worked-example courses in early phases, step into practitioner-friendly intermediate texts and labs in middle phases, and finish with authoritative specs, production handbooks, RFCs, or landmark papers—whichever best fits the module’s real craft, always favoring authors who explain *why*. Pair timeless foundational works with current open standards and official docs—never ephemeral wrapper tutorials, vendor blogs, off-domain books, vague/invented titles, or superseded versions, and prefer exact canonical URLs over generic org homepages. For every `Book`, assign a focused topic/section slice totaling <=100 pages in `lengthNote` (prefer topic/section scopes like "Sections on Core Mechanics & Failure Modes (<=100p)" over guessing edition-dependent chapter numbers; use explicit chapter numbers only for fixed open specs or universally fixed online texts; never assign >100p in one resource).',
      '3. Honest Active-Mastery Hours: Estimate `estimatedHours` honestly for genuine active mastery (reading/watching + notes + worked exercises/labs, never passive skimming). Size each resource to its real scope—a concise seminal paper, focused official spec, or short interactive guide may genuinely take 3–8h, a dense <=100p technical book slice 10–20h, a focused course subset or lab track 10–30h, and a full university course + labs 30–65h—never artificially shrink a heavy course/textbook or artificially pad a concise spec.',
      '4. Longitudinal Solo-Accessible Projects (1 to 2 per phase, starting Phase 1, 4 to 5 concrete deliverables each): Anchor projects directly to the locked `projectSpine` artifact names and phase evolution contracts so later phases visibly harden, instrument, or extend earlier builds. Keep every project independently executable solo with accessible personal setups (specify open/free-tier tools, compact representative samples, or realistic local/simulated fallbacks instead of expensive enterprise infrastructure, restricted facilities, or paid institutional suites). Enforce **Cumulative Prerequisite Closure**: every required tool, language, framework, standard, or deliverable must be explicitly taught in Phases 1..N.',
      '5. Transferable Readiness Criteria (3 to 4 per phase): Write concrete, falsifiable capabilities escalating from foundational intuition in early phases to end-to-end synthesis, root-cause diagnosis, and cross-context transfer in later phases.',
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
    const parsedBatch = batchResp.text ? JSON.parse(batchResp.text) : { phases: [] };
    return Array.isArray(parsedBatch.phases) ? parsedBatch.phases : [];
  };

  // Run all Stage 2 batches in parallel using the shared full-roadmap plan context (~3–4x faster builds)
  const detailByNum = new Map<number, any>();
  let completedBatches = 0;
  onProgress?.(`Expanding all ${outlines.length} phases in parallel (${batches.length} batches)...`);

  const batchResults = await Promise.all(
    batches.map(async (batch) => {
      const batchList = await expandBatch(batch);
      completedBatches++;
      onProgress?.(
        `Expanded ${completedBatches} of ${batches.length} phase batches (${outlines.length} phases)...`
      );
      return batchList;
    })
  );

  for (const batchList of batchResults) {
    for (const item of batchList) {
      const num = Number(item?.phaseNumber);
      if (num >= 1) detailByNum.set(num, item);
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
    return mods.length < expectedMin;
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
  await backfillUnderfilledModuleResources(expandedPhases, roadmapTitle, ai);

  // Stage 3.6: Consolidated Semantic Audit Gate + targeted auto-repair (max 2 failing phases)
  onProgress?.('Auditing curriculum coherence & prerequisites...');
  const auditFallbackPhases = await auditAndRepairExpandedRoadmap(
    ai,
    roadmapId,
    outline,
    expandedPhases,
    fullRoadmapPlanContext,
    onProgress
  );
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
      ...(outline.jobReadyAfterPhase ? { jobReadyAfterPhase: outline.jobReadyAfterPhase } : {}),
      ...(outline.projectSpine && outline.projectSpine.length > 0
        ? { projectSpine: outline.projectSpine }
        : {}),
      ...(fallbackPhaseNumbers.length > 0 ? { fallbackPhaseNumbers } : {}),
      phases: expandedPhases,
    },
    usedFallback: anyFallbackUsed,
  };
}

function canonicalizeUrlForDedup(raw: string): string {
  try {
    const parsed = new URL(raw.trim());
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const pathname = parsed.pathname.replace(/\/+$/, '') || '/';
    return `${host}${pathname}${parsed.search}`;
  } catch {
    return raw.trim().toLowerCase().replace(/\/+$/, '');
  }
}

// Deterministic post-repair URL deduplication: removes duplicate non-book resources that resolved
// to the exact same canonical URL under different titles during Pass 2/3 repair.
function deduplicateRoadmapUrlsPostRepair(phases: any[]) {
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

      const kept: any[] = [];
      for (const res of list) {
        const url = String(res?.url || '').trim();
        if (!url || res?.format === 'Book') {
          kept.push(res);
          continue;
        }
        const urlKey = canonicalizeUrlForDedup(url);
        if (!seenNonBookUrls.has(urlKey)) {
          seenNonBookUrls.add(urlKey);
          kept.push(res);
        }
      }
      mod.resources = kept.length > 0 ? kept : list.slice(0, 1);
    }
  }
}

// Stage 3.6: Semantic Audit Gate + Parallel Auto-Repair (repairs EVERY flagged phase in parallel).
// Checks domain-agnostic curriculum invariants that URL checks alone cannot see:
// (1) Cumulative Prerequisite Closure across modules, resources, and projects,
// (2) missing Stage 1 coreScope coverage,
// (3) inaccessible enterprise/institutional setups without solo-accessible fallback.
async function auditAndRepairExpandedRoadmap(
  ai: GoogleGenAI,
  roadmapId: string,
  outline: any,
  expandedPhases: any[],
  fullRoadmapPlanContext: string,
  onProgress?: (stageLabel: string) => void
): Promise<number[]> {
  const fallbackPhases: number[] = [];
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
                'One of: untaught_prerequisite, missing_core_scope, inaccessible_setup.',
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
      `Audit the expanded "${outline.title}" curriculum for MATERIAL structural defects ONLY.`,
      'Do NOT nitpick phrasing or style. Return an issue ONLY if one of these 3 hard structural invariants is clearly broken—every returned issue will be auto-repaired:',
      '1. untaught_prerequisite: Cumulative Prerequisite Closure is violated—a module, assigned resource (title, scope, or premise), or project in Phase N presupposes a specific tool, framework, topic, or level of formal/domain maturity that has NOT been taught in Phases 1..N (including any resource or topic that depends on a later Phase M > N).',
      '2. missing_core_scope: A major mechanism explicitly promised in plannedCoreScopes was completely omitted from that phase’s expandedModules topics.',
      '3. inaccessible_setup: A project requires expensive enterprise infrastructure, specialized institutional facilities/equipment, or paid-only suites with NO solo-accessible personal, open-source, or simulated fallback.',
      'If no material structural defect exists, return {"issues": []}.',
      '',
      'CURRICULUM DIGEST:',
      JSON.stringify(digest),
    ].join('\n');

    const auditResp = await generateContentWithFallback(ai, {
      contents: auditPrompt,
      thinkingLevel: ThinkingLevel.MEDIUM,
      systemInstruction:
        'You are a strict, pragmatic curriculum quality auditor. Return only concrete, indisputable structural defects; return an empty list when the curriculum is already sound.',
      responseSchema: auditSchema,
    });

    const parsedAudit = auditResp.text ? JSON.parse(auditResp.text) : { issues: [] };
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
      return fallbackPhases;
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

        const taughtThrough = expandedPhases
          .filter((p) => p.index <= pNum)
          .map((p) => `- Phase ${p.index}: ${p.title}`)
          .join('\n');
        const notYetTaught = expandedPhases
          .filter((p) => p.index > pNum)
          .map((p) => `- Phase ${p.index}: ${p.title}`)
          .join('\n');

        const repairPrompt = [
          `Surgically repair Phase ${pNum} ("${currentPhase.title}") of the "${outline.title}" mastery roadmap to eliminate EVERY audit defect below while keeping all sound parts intact.`,
          fullRoadmapPlanContext,
          '',
          `CUMULATIVE PREREQUISITE BOUNDARY FOR PHASE ${pNum} (STRICTLY ENFORCED):`,
          `TAUGHT IN PHASES 1..${pNum}:`,
          taughtThrough,
          notYetTaught
            ? `NOT YET TAUGHT (PHASES ${pNum + 1}..${expandedPhases.length} — STRICTLY FORBIDDEN to presuppose or cite in topics, resources, or projects):\n${notYetTaught}`
            : '',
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
              topics: (m.topics || []).map((t: any) => t.label),
              resources: (m.resources || []).map((r: any) => ({
                title: r.title,
                format: r.format,
                lengthNote: r.lengthNote || '',
                isFree: r.isFree,
                url: r.url,
                whyThisResource: r.whyThisResource || '',
              })),
            })),
            projects: currentPhase.projects,
          }),
          '',
          'AUDIT DEFECTS TO FIX (MANDATORY — these override any conflicting detail in the outline or current draft):',
          ...fixList.map((f, i) => `${i + 1}. ${f}`),
          '',
          'Return the complete repaired entry for phaseNumber ' +
            pNum +
            ' with 5–7 intuition-first topics and 2–3 verified canonical resources per module (at least 1 genuinely free primary resource per module, <=100p book slices, zero forward-leaking resources from later phases), solo-accessible projects with zero untaught prerequisites, and 3–4 testable competenceGate criteria.',
        ]
          .filter(Boolean)
          .join('\n');

        try {
          const repairResp = await generateContentWithFallback(ai, {
            contents: repairPrompt,
            thinkingLevel: ThinkingLevel.MEDIUM,
            systemInstruction:
              'You are a principal practitioner fixing concrete structural curriculum defects cleanly without losing depth, intuition-first ordering, free primary resource accessibility, Cumulative Prerequisite Closure, or solo-accessible feasibility.',
            responseSchema: phaseExpansionBatchSchema,
          });
          if (repairResp.usedFallback) {
            fallbackPhases.push(pNum);
          }
          const parsed = repairResp.text ? JSON.parse(repairResp.text) : { phases: [] };
          const repairedDetail =
            (Array.isArray(parsed?.phases) ? parsed.phases : []).find(
              (item: any) => Number(item?.phaseNumber) === pNum
            ) || parsed?.phases?.[0];

          if (repairedDetail && Array.isArray(repairedDetail.modules) && repairedDetail.modules.length > 0) {
            const normalizedRepaired = normalizeExpandedPhase(
              roadmapId,
              phaseOutline,
              repairedDetail,
              idx
            );
            repairedSubPhases.push({ idx, phase: normalizedRepaired });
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
      deduplicateRoadmapUrlsPostRepair(expandedPhases);
      await backfillUnderfilledModuleResources(onlyRepaired, outline.title, ai, expandedPhases);
      deduplicateRoadmapUrlsPostRepair(expandedPhases);
    }
  } catch (err) {
    console.warn('[canon] Semantic audit gate skipped:', err);
  }

  return fallbackPhases;
}

// Deterministic guardrail: enforce <=100p book slice labeling, sanity-clamp extreme single-resource outliers,
// and expand phase.baselineHours upward (NEVER squashing honest resource hours downward!) so study stays ~40–55%
// and hands-on projects, debugging, and capability evaluation keep ~45–60% of every phase.
function enforcePhaseResourceBalance(phase: any) {
  const resources: any[] = [];
  for (const mod of phase.modules || []) {
    for (const r of mod.resources || []) {
      const rawHours = Math.round(Number(r.estimatedHours) || 12);
      if (r.format === 'Book') {
        const note = String(r.lengthNote || '').trim();
        if (!note) {
          r.lengthNote = 'Selected core chapters (≤100p)';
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
const DEDUP_STOPWORDS = new Set([
  'the',
  'a',
  'an',
  'and',
  'or',
  'of',
  'for',
  'in',
  'on',
  'to',
  'with',
  'by',
  'official',
  'documentation',
  'docs',
  'guide',
  'guides',
  'handbook',
  'edition',
  'ed',
]);

function tokenizeForDedup(raw: string): Set<string> {
  const words = raw
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !DEDUP_STOPWORDS.has(w));
  return new Set(words);
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union > 0 ? intersection / union : 0;
}

function deduplicateRoadmapResources(phases: any[]) {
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

function classifyGeminiError(err: any, fallbackMessage: string): { status: number; error: string } {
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
  warnings?: string[];
  error?: string;
}

const roadmapJobs = new Map<string, RoadmapJobRecord>();
const JOB_TTL_MS = 20 * 60 * 1000;

function pruneExpiredJobs() {
  const now = Date.now();
  for (const [id, job] of roadmapJobs.entries()) {
    if (now - job.createdAt > JOB_TTL_MS) {
      roadmapJobs.delete(id);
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
    const items = Array.isArray(req.body?.resources) ? req.body.resources : [];
    if (items.length === 0) {
      return res.json({ results: {} });
    }
    const capped = items.slice(0, 80).filter((item: any) => item?.id);
    const results: Record<string, { url: string; linkStatus: 'verified' | 'unchecked' }> = {};
    const ai = createGeminiClient() || undefined;

    // Wrap each item in a pseudo-module so each keeps its own slot while benefiting from shared cache + grounded repair
    const pseudoPhases = [
      {
        modules: capped.map((item: any) => ({
          resources: [
            {
              id: String(item.id),
              url: normalizeUrl(String(item.url || '')),
              format: typeof item.format === 'string' ? item.format : 'Documentation',
              title: typeof item.title === 'string' ? item.title : '',
              authorOrSource: typeof item.authorOrSource === 'string' ? item.authorOrSource : '',
              linkStatus: 'unchecked' as const,
            },
          ],
        })),
      },
    ];

    await verifyPhaseResourcesInParallel(pseudoPhases, ai);

    for (const mod of pseudoPhases[0].modules) {
      const r = mod.resources[0];
      if (!r?.id) continue;
      results[String(r.id)] = {
        url: r.linkStatus === 'verified' ? String(r.url || '') : '',
        linkStatus: r.linkStatus === 'verified' ? 'verified' : 'unchecked',
      };
    }

    return res.json({ results });
  });

  // Non-blocking Async Job Endpoints (prevents reverse-proxy idle HTTP timeouts on multi-minute builds)
  app.post('/api/roadmap/jobs', (req, res) => {
    pruneExpiredJobs();
    const kind = String(req.body?.kind || '').trim();
    const profession = typeof req.body?.profession === 'string' ? req.body.profession.trim() : '';
    const revisionNote =
      typeof req.body?.revisionNote === 'string' ? req.body.revisionNote.trim() : '';
    const previousOutline = req.body?.previousOutline;
    const outline = req.body?.outline;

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
    if (
      kind === 'expand' &&
      (!outline || typeof outline !== 'object' || !Array.isArray(outline.phases) || outline.phases.length === 0)
    ) {
      return res.status(400).json({
        error: 'A valid curriculum outline with at least one phase is required.',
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
          : 'Expanding Phases 1–2 with intuition checks & canonical sources...';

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
            previousOutline,
            revisionNote: revisionNote || undefined,
            onProgress: (stageLabel) => {
              job.stageLabel = stageLabel;
            },
          });
          job.outline = drafted;
          job.usedFallback = usedFallback;
          job.status = 'done';
          job.stageLabel = 'Outline ready';
        } else if (kind === 'expand') {
          const { roadmap, usedFallback } = await expandCurriculumOutline(
            ai,
            outline,
            (stageLabel) => {
              job.stageLabel = stageLabel;
            }
          );
          job.roadmap = roadmap;
          job.usedFallback = usedFallback;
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
          job.roadmap = roadmap;
          job.usedFallback = outlineFallback || expandFallback;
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
      warnings: job.warnings,
      error: job.error,
    });
  });

  // Per-Phase Surgical Refinement (updates one phase in place without disturbing other phases)
  app.post('/api/roadmap/refine-phase', async (req, res) => {
    const profession = typeof req.body?.profession === 'string' ? req.body.profession.trim() : '';
    const instruction =
      typeof req.body?.instruction === 'string' ? req.body.instruction.trim() : '';
    const phase = req.body?.phase && typeof req.body.phase === 'object' ? req.body.phase : null;
    const fullPhaseTitles = Array.isArray(req.body?.fullPhaseTitles)
      ? req.body.fullPhaseTitles.map(String)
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
      const prompt = [
        `Surgically refine Phase ${phase.index} ("${phase.title}") of the "${profession}" mastery roadmap.`,
        fullPhaseTitles.length > 0
          ? `Full roadmap context (do not duplicate material from other phases): ${fullPhaseTitles.join(' -> ')}`
          : '',
        '',
        'CURRENT PHASE CONTENT:',
        JSON.stringify({
          title: phase.title,
          subtitle: phase.subtitle,
          objective: phase.objective,
          baselineHours: phase.baselineHours,
          modules: (phase.modules || []).map((m: any) => ({
            title: m.title,
            summary: m.summary,
            topics: (m.topics || []).map((t: any) => t.label),
          })),
          projects: (phase.projects || []).map((p: any) => p.title),
        }),
        '',
        `LEARNER REFINEMENT INSTRUCTION: ${instruction}`,
        '',
        'MANDATES:',
        `1. Apply the learner’s refinement precisely while enforcing Intuition Before Formalism (motivating problem & mental model → concrete mechanism → formal rigor & trade-offs) and Cumulative Prerequisite Closure (every module, assigned resource, and project must be learnable and executable using ONLY Phases 1..${phase.index}, never presupposing untaught frameworks, later-phase tools, or premature graduate maturity).`,
        '2. Return complete modules (5–7 intuition-first topics, a sharp `misconceptionTrap`, and 2–3 canonical resources each including at least ONE genuinely free primary resource `isFree: true`, scaling depth smoothly with phase maturity), 1–2 realistic solo-accessible projects, and 3–4 falsifiable readiness criteria.',
        '3. NAMED REAL RESOURCES ONLY, <=100p BOOK SLICES & HONEST SCOPE-BASED HOURS: Every resource must be a real, specifically titled book, university course, official specification/doc, or named paper—preferring timeless, intuition-building primary sources over ephemeral tutorials. For every Book resource, scope `lengthNote` to a focused topic/section slice totaling <=100 pages (e.g., "Sections on [core mechanism] (<=100p)")—never assign >100 pages in one resource. Estimate `estimatedHours` honestly for active mastery based on real scope (concise spec/paper: 3–8h; dense <=100p book slice: 10–20h; focused course subset/labs: 10–30h; full course + labs: 30–65h—never shrinking heavy courses or padding concise specs) and set `baselineHours` so total study resources represent ~45%–55% of the phase, protecting ~45%–55% for hands-on building, debugging, and capability evaluation.',
      ]
        .filter(Boolean)
        .join('\n');

      const refineResp = await generateContentWithFallback(ai, {
        contents: prompt,
        thinkingLevel: ThinkingLevel.MEDIUM,
        systemInstruction:
          'You are a principal practitioner and master teacher surgically refining one phase of an intuition-first mastery curriculum according to learner feedback. Prioritize intuition before formalism, durable foundations, transferable competence, authoritative intuition-building primary sources, and first-principles projects.',
        responseSchema: phaseRefineSchema,
      });

      const rawText = refineResp.text;
      if (!rawText) {
        return res.status(502).json({
          error: 'Could not refine this phase right now. Please try again.',
        });
      }

      const parsed = JSON.parse(rawText);
      const phaseId = String(phase.id);
      const phaseIndex = Number(phase.index) || 1;
      const stamp = Date.now().toString(36).slice(-4);

      const refinedPhase = {
        id: phaseId,
        index: phaseIndex,
        title: String(parsed.title || phase.title),
        subtitle: String(parsed.subtitle || phase.subtitle || ''),
        objective: String(parsed.objective || phase.objective || ''),
        prerequisitePhaseNumbers: Array.isArray(phase.prerequisitePhaseNumbers)
          ? phase.prerequisitePhaseNumbers
          : [],
        baselineHours: Math.max(10, Math.round(Number(parsed.baselineHours) || phase.baselineHours || 160)),
        modules: (Array.isArray(parsed.modules) ? parsed.modules : []).map(
          (mod: any, mIdx: number) => {
            const modId = `${phaseId}-rm${stamp}-${mIdx + 1}`;
            return {
              id: modId,
              title: String(mod.title || `Module ${mIdx + 1}`),
              summary: String(mod.summary || ''),
              misconceptionTrap: String(mod.misconceptionTrap || '').trim() || undefined,
              topics: (Array.isArray(mod.topics) ? mod.topics : []).map(
                (topic: any, tIdx: number) => ({
                  id: `${modId}-t${tIdx + 1}`,
                  label: String(topic.label || ''),
                  detail: String(topic.detail || ''),
                })
              ),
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
                  url: normalizeUrl(
                    String(resItem.url || ''),
                    `${resItem.title || ''} ${resItem.authorOrSource || ''}`
                  ),
                  whyThisResource: String(resItem.whyThisResource || ''),
                })
              ),
            };
          }
        ),
        projects: (Array.isArray(parsed.projects) ? parsed.projects : []).map(
          (proj: any, projIdx: number) => ({
            id: `${phaseId}-rproj${stamp}-${projIdx + 1}`,
            title: String(proj.title || `Project ${projIdx + 1}`),
            brief: String(proj.brief || ''),
            deliverables: Array.isArray(proj.deliverables) ? proj.deliverables.map(String) : [],
            skillsProven: Array.isArray(proj.skillsProven) ? proj.skillsProven.map(String) : [],
          })
        ),
        competenceGate: (Array.isArray(parsed.competenceGate) ? parsed.competenceGate : []).map(
          (gate: any, gIdx: number) => ({
            id: `${phaseId}-rg${stamp}-${gIdx + 1}`,
            statement: String(gate.statement || ''),
          })
        ),
      };

      await verifyPhaseResourcesInParallel([refinedPhase], ai);
      enforcePhaseResourceBalance(refinedPhase);

      return res.json({ phase: refinedPhase, usedFallback: refineResp.usedFallback });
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
    const profession = String(req.body?.profession || '').trim();
    const phaseTitle = String(req.body?.phaseTitle || '').trim();
    const phaseObjective = String(req.body?.phaseObjective || '').trim();
    const evaluationMode =
      req.body?.evaluationMode === 'collaborative' ? 'collaborative' : 'unassisted';
    const modules = Array.isArray(req.body?.modules) ? req.body.modules : [];
    const competenceGate = Array.isArray(req.body?.competenceGate)
      ? req.body.competenceGate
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
      `Modules covered: ${modules.map((m: any) => `${m.title} (topics: ${(m.topics || []).join(', ')})`).join(' | ')}`,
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
      const parsed = JSON.parse(rawText);
      const questions = (Array.isArray(parsed.questions) ? parsed.questions : [])
        .slice(0, 4)
        .map((q: any, idx: number) => ({
          id: String(q.id || `q${idx + 1}`),
          type: normalizeQuestionType(String(q.type || '')),
          prompt: String(q.prompt || ''),
          whatGoodLooksLike: String(q.whatGoodLooksLike || ''),
        }));

      return res.json({ questions, usedFallback: examResp.usedFallback });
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
    const profession = String(req.body?.profession || '').trim();
    const phaseTitle = String(req.body?.phaseTitle || '').trim();
    const evaluationMode =
      req.body?.evaluationMode === 'collaborative' ? 'collaborative' : 'unassisted';
    const questions = Array.isArray(req.body?.questions) ? req.body.questions : [];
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
          `Probe ${idx + 1} [id=${q.id}, dimension=${q.type}]:\nPrompt: ${q.prompt}\nRubric target: ${q.whatGoodLooksLike}\nLearner Response: ${String(answers[q.id] || '(No answer provided)').trim()}`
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
      '5. Set `passed: true` ONLY when capability is genuinely solid (at least 3 dimensions at Capable/Resilient, zero Needs Work verdicts on core probes, and artifactAudit is not Needs Refactor).',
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
      const parsed = JSON.parse(rawText);
      const feedback = (Array.isArray(parsed.feedback) ? parsed.feedback : []).map(
        (f: any, idx: number) => ({
          questionId: String(f.questionId || questions[idx]?.id || `q${idx + 1}`),
          verdict: normalizeGradeVerdict(String(f.verdict || '')),
          strengths: String(f.strengths || ''),
          blindSpots: String(f.blindSpots || ''),
          modelInsight: String(f.modelInsight || ''),
        })
      );

      const dimensionRatings = (
        Array.isArray(parsed.dimensionRatings) ? parsed.dimensionRatings : []
      )
        .slice(0, 5)
        .map((d: any) => ({
          dimension: normalizeDimensionName(String(d?.dimension || '')),
          level: normalizeRatingLevel(String(d?.level || '')),
          evidence: String(d?.evidence || ''),
        }));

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
