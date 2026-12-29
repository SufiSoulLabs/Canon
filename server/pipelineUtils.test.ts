import test from 'node:test';
import assert from 'node:assert/strict';
import {
  authorMatches,
  canonicalizeUrlForDedup,
  classifyGeminiError,
  deduplicateRoadmapResources,
  deduplicateRoadmapUrlsPostRepair,
  enforcePhaseResourceBalance,
  extractRetryDelayMs,
  formatLandscapeChecklist,
  isHardDailyQuotaError,
  isPrivateOrReservedIp,
  isQuotaExhaustedError,
  isVerifiedResource,
  normalizeExpandedPhase,
  normalizeFormat,
  normalizeOutline,
  pageTitleMatchesResource,
  parseLandscapeChecklist,
  slugify,
  titlesMatchStrictly,
} from './pipelineUtils.ts';

test('isPrivateOrReservedIp blocks loopback, private, metadata, and mapped IPv6 ranges while allowing public IPs', () => {
  // Blocked private / reserved IPv4
  for (const ip of [
    '',
    '127.0.0.1',
    '10.0.0.5',
    '172.16.0.1',
    '172.31.255.254',
    '192.168.1.10',
    '169.254.169.254', // cloud metadata
    '100.64.0.1', // CGNAT
    '224.0.0.1', // multicast
    '::1',
    'fe80::1',
    'fc00::1',
    'fd12:3456::1',
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
    '::ffff:a9fe:a9fe', // 169.254.169.254 in hex
  ]) {
    assert.equal(isPrivateOrReservedIp(ip), true, `expected ${ip} to be blocked`);
  }

  // Allowed public IPv4 & IPv6
  for (const ip of ['8.8.8.8', '1.1.1.1', '172.32.0.1', '93.184.216.34', '2606:2800:220:1::']) {
    assert.equal(isPrivateOrReservedIp(ip), false, `expected ${ip} to be allowed`);
  }
});

test('titlesMatchStrictly, pageTitleMatchesResource, authorMatches, and isVerifiedResource enforce matching rules', () => {
  assert.equal(
    titlesMatchStrictly('Designing Data-Intensive Applications', 'Designing Data Intensive Applications (2nd Edition)'),
    true
  );
  assert.equal(
    titlesMatchStrictly('Designing Data-Intensive Applications', 'Introduction to Web Development'),
    false
  );

  assert.equal(
    pageTitleMatchesResource('Operating Systems: Three Easy Pieces — Free Online Book', 'Operating Systems: Three Easy Pieces'),
    true
  );
  assert.equal(
    pageTitleMatchesResource('Welcome to Example Homepage', 'Operating Systems: Three Easy Pieces'),
    false
  );

  assert.equal(authorMatches('Martin Kleppmann', ['Kleppmann, Martin']), true);
  assert.equal(authorMatches('Martin Kleppmann', ['Andrew Tanenbaum']), false);
  assert.equal(authorMatches("O'Reilly Media", []), true);

  assert.equal(
    isVerifiedResource({ linkStatus: 'verified', url: 'https://docs.python.org/3/' }),
    true
  );
  assert.equal(
    isVerifiedResource({ linkStatus: 'verified', url: 'https://www.google.com/search?q=python' }),
    false
  );
  assert.equal(
    isVerifiedResource({ linkStatus: 'unchecked', url: 'https://docs.python.org/3/' }),
    false
  );
  assert.equal(normalizeFormat('Research Paper'), 'Book');
  assert.equal(normalizeFormat('API Specification'), 'Documentation');
  assert.equal(slugify('AI & ML Engineer (2026)!'), 'ai-ml-engineer-2026');
});

test('parseLandscapeChecklist parses structured markdown sections and skips None/short noise', () => {
  const raw = [
    '## FOUNDATIONAL_PILLARS:',
    '- Probability theory and linear algebra',
    '- Classical statistical inference',
    'CORE_SOLO_PRACTICE:',
    '1. PyTorch training and profiling on consumer GPUs',
    '2. PyTorch training and profiling on consumer GPUs', // duplicate
    'ORG_SCALE_OR_SPECIALIZED:',
    '- Multi-thousand-GPU cluster orchestration',
    'SUPERSEDED_APPROACHES:',
    '- None',
  ].join('\n');

  const parsed = parseLandscapeChecklist(raw, 2026);
  assert.ok(parsed);
  assert.equal(parsed.year, 2026);
  assert.deepEqual(parsed.foundationalPillars, [
    'Probability theory and linear algebra',
    'Classical statistical inference',
  ]);
  assert.deepEqual(parsed.coreSoloPractice, ['PyTorch training and profiling on consumer GPUs']);
  assert.deepEqual(parsed.orgScaleOrSpecialized, ['Multi-thousand-GPU cluster orchestration']);
  assert.deepEqual(parsed.supersededApproaches, []);

  const formatted = formatLandscapeChecklist(parsed);
  assert.match(formatted, /FOUNDATIONAL_PILLARS/);
  assert.match(formatted, /CORE_SOLO_PRACTICE/);
  assert.doesNotMatch(formatted, /SUPERSEDED_APPROACHES/);

  assert.equal(parseLandscapeChecklist('too short', 2026), null);
});

test('normalizeOutline and normalizeExpandedPhase enforce DAG prerequisites, fallbacks, and safe URLs', () => {
  const outline = normalizeOutline(
    {
      title: 'Systems Engineer',
      phases: [
        {
          title: 'Phase 1',
          prerequisitePhaseNumbers: [1, 2], // self/forward prereqs must be stripped
          baselineHours: 5, // clamped to >= 10
          plannedModules: [{ title: 'Memory', coreScope: 'Virtual memory and paging' }],
        },
        {
          title: 'Phase 2',
          prerequisitePhaseNumbers: [1, 99, -1],
          baselineHours: 140,
          plannedModules: [{ title: 'Concurrency', coreScope: 'Locks and lock-free queues' }],
        },
      ],
      projectSpine: [
        { artifactName: 'Mini DB', arcSummary: 'Grows each phase', phaseMilestones: ['P1: B-Tree'] },
        { artifactName: 'Empty Spine', arcSummary: 'Ignored', phaseMilestones: [] },
      ],
    },
    'Fallback Title'
  );

  assert.deepEqual(outline.phases[0].prerequisitePhaseNumbers, []);
  assert.equal(outline.phases[0].baselineHours, 10);
  assert.deepEqual(outline.phases[1].prerequisitePhaseNumbers, [1]);
  assert.equal(outline.projectSpine?.length, 1);

  // When detail has no valid modules, normalizeExpandedPhase falls back to plannedModules
  const fallbackPhase = normalizeExpandedPhase('rm-1', outline.phases[0], { modules: [] }, 0);
  assert.equal(fallbackPhase.modules.length, 1);
  assert.equal(fallbackPhase.modules[0].title, 'Memory');

  // Unsafe URLs inside expanded resources are stripped
  const detailPhase = normalizeExpandedPhase(
    'rm-1',
    outline.phases[1],
    {
      modules: [
        {
          title: 'Concurrency',
          topics: [{ label: 'Mutexes', detail: 'Mutual exclusion' }],
          resources: [
            { title: 'Unsafe', format: 'Docs', isFree: true, estimatedHours: 10, url: 'javascript:alert(1)' },
            { title: 'Safe', format: 'Course', isFree: true, estimatedHours: 10, url: 'https://example.com/course' },
          ],
        },
      ],
      projects: [],
      competenceGate: [],
    },
    1
  );
  assert.equal(detailPhase.modules[0].resources[0].url, '');
  assert.equal(detailPhase.modules[0].resources[1].url, 'https://example.com/course');
});

test('enforcePhaseResourceBalance annotates oversized books, clamps outliers, and protects project headroom', () => {
  const phase = {
    baselineHours: 60, // way too low for 90h of study + 2 projects
    projects: [{ title: 'P1' }, { title: 'P2' }],
    modules: [
      {
        resources: [
          { format: 'Book', lengthNote: 'Ch. 1-10 (~450 pages)', estimatedHours: 80 },
          { format: 'Book', lengthNote: '', estimatedHours: 2 },
          { format: 'Course', estimatedHours: 200 },
        ],
      },
    ],
  };

  enforcePhaseResourceBalance(phase);

  const [b1, b2, c1] = phase.modules[0].resources;
  assert.match(b1.lengthNote || '', /≤100p/);
  assert.equal(b1.estimatedHours, 35); // Book max clamp
  assert.equal(b2.lengthNote, 'Selected core sections (≤100p)');
  assert.equal(b2.estimatedHours, 6); // Book min clamp
  assert.equal(c1.estimatedHours, 90); // Course max clamp

  // Total resource hours = 35 + 6 + 90 = 131 -> ceil(131 / 0.55 / 10) * 10 = 240
  assert.equal(phase.baselineHours, 240);
});

test('deduplicateRoadmapResources and deduplicateRoadmapUrlsPostRepair remove duplicates while preserving distinct book slices', () => {
  const phases = [
    {
      modules: [
        {
          resources: [
            { title: 'Database Internals', format: 'Book', lengthNote: 'Ch 1-3 B-Trees', url: 'https://www.example.com/db-book/' },
            { title: 'MIT 6.824 Distributed Systems', format: 'Course', url: 'https://pdos.csail.mit.edu/6.824/' },
          ],
        },
        {
          resources: [
            // Same book, distinct chapters -> allowed
            { title: 'Database Internals', format: 'Book', lengthNote: 'Ch 8-11 Consensus', url: 'https://example.com/db-book' },
            // Duplicate course across modules -> stripped
            { title: 'MIT 6.824 Distributed Systems', format: 'Course', url: 'https://pdos.csail.mit.edu/6.824' },
            // Different title but identical non-book URL -> stripped post-repair
            { title: 'Distributed Systems Lectures', format: 'Course', url: 'https://www.pdos.csail.mit.edu/6.824/' },
          ],
        },
      ],
    },
  ];

  assert.equal(
    canonicalizeUrlForDedup('https://www.Example.com/db-book///'),
    'example.com/db-book'
  );

  deduplicateRoadmapResources(phases);
  assert.deepEqual(
    phases[0].modules[1].resources.map((r: any) => r.title),
    ['Database Internals', 'Distributed Systems Lectures']
  );

  deduplicateRoadmapUrlsPostRepair(phases);
  assert.deepEqual(
    phases[0].modules[1].resources.map((r: any) => r.title),
    ['Database Internals']
  );
});

test('quota helpers and classifyGeminiError distinguish transient RPM 429 from hard 402/daily quota', () => {
  const rpm429 = { status: 429, message: 'RESOURCE_EXHAUSTED: retry in 2.5s' };
  const daily429 = { status: 429, message: 'RequestsPerDay quota exceeded (limit: 0)' };
  const credit402 = { status: 402, message: 'Prepayment credits depleted' };

  assert.equal(isQuotaExhaustedError(rpm429), true);
  assert.equal(isHardDailyQuotaError(rpm429), false);
  assert.equal(isHardDailyQuotaError(daily429), true);
  assert.equal(isHardDailyQuotaError(credit402), true);

  const delay = extractRetryDelayMs(rpm429, 0);
  assert.ok(delay >= 2800 && delay <= 3500, `unexpected delay ${delay}`);

  assert.equal(classifyGeminiError(credit402, 'fallback').status, 402);
  assert.equal(classifyGeminiError({ status: 403, message: 'bad key' }, 'fallback').status, 403);
  const classified429 = classifyGeminiError(rpm429, 'fallback');
  assert.equal(classified429.status, 429);
  assert.match(classified429.error, /2\.5s/);
  assert.equal(classifyGeminiError({ status: 503, message: 'overloaded' }, 'fallback').status, 503);
});
