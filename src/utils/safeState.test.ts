import test from 'node:test';
import assert from 'node:assert/strict';
import {
  preserveRefinedPhaseIds,
  safeParseModelJson,
  sanitizeExternalUrl,
  validateAndNormalizeBackup,
} from './safeState';
import { RoadmapPhase } from '../types/roadmap';

test('sanitizeExternalUrl accepts valid http(s) URLs and rejects unsafe or search URLs', () => {
  assert.equal(sanitizeExternalUrl('https://docs.python.org/3/'), 'https://docs.python.org/3/');
  assert.equal(sanitizeExternalUrl('http://example.com/guide'), 'http://example.com/guide');
  assert.equal(sanitizeExternalUrl(''), '');
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(sanitizeExternalUrl('https://www.google.com/search?q=test'), '');
  assert.equal(sanitizeExternalUrl('not-a-url'), '');
});

test('safeParseModelJson parses raw JSON, fenced JSON, and falls back safely', () => {
  assert.deepEqual(safeParseModelJson('{"phases":[1,2]}', { phases: [] }), { phases: [1, 2] });
  assert.deepEqual(
    safeParseModelJson('```json\n{"ok":true}\n```', { ok: false }),
    { ok: true }
  );
  assert.deepEqual(
    safeParseModelJson('Here is the result:\n{"count": 3}\nThanks!', { count: 0 }),
    { count: 3 }
  );
  assert.deepEqual(safeParseModelJson('{broken json', { phases: [] }), { phases: [] });
});

test('preserveRefinedPhaseIds preserves matching titles and never carries over IDs by index', () => {
  const prev: RoadmapPhase = {
    id: 'rm-p1',
    index: 1,
    title: 'Foundations',
    subtitle: 'Sub',
    objective: 'Obj',
    baselineHours: 100,
    modules: [
      {
        id: 'rm-p1-m1',
        title: 'Memory & Storage',
        summary: 'Old',
        topics: [
          { id: 'rm-p1-m1-t1', label: 'B-Tree Indexes', detail: 'Old' },
          { id: 'rm-p1-m1-t2', label: 'Buffer Pools', detail: 'Old' },
        ],
        resources: [
          {
            id: 'rm-p1-m1-r1',
            title: 'Database Internals',
            authorOrSource: 'Petrov',
            format: 'Book',
            isFree: false,
            costNote: 'Paid',
            estimatedHours: 15,
            url: 'https://example.com/db',
            whyThisResource: 'Core',
          },
        ],
      },
    ],
    projects: [
      {
        id: 'rm-p1-proj1',
        title: 'Mini Storage Engine',
        brief: 'Build it',
        deliverables: ['WAL'],
        skillsProven: ['Durability'],
      },
    ],
    competenceGate: [
      { id: 'rm-p1-g1', statement: 'Explain write-ahead logging crash recovery.' },
    ],
  };

  const refined: RoadmapPhase = {
    ...prev,
    modules: [
      {
        id: 'rm-p1-rm99-1',
        title: 'Memory and Storage', // slightly different punctuation -> new title, wait: "and" vs "&"
        summary: 'New',
        topics: [
          { id: 'rm-p1-rm99-1-t1', label: 'LSM Trees', detail: 'Brand new topic at index 0' },
          { id: 'rm-p1-rm99-1-t2', label: 'B-Tree Indexes!', detail: 'Same normalized label moved to index 1' },
        ],
        resources: [
          {
            id: 'rm-p1-rm99-1-r1',
            title: 'Database Internals',
            authorOrSource: 'Petrov',
            format: 'Book',
            isFree: false,
            costNote: 'Paid',
            estimatedHours: 15,
            url: 'https://example.com/db',
            whyThisResource: 'Core',
          },
        ],
      },
    ],
    projects: [
      {
        id: 'rm-p1-rproj99-1',
        title: 'Distributed Lock Service', // Brand new project at index 0
        brief: 'New project',
        deliverables: ['Leases'],
        skillsProven: ['Consensus'],
      },
      {
        id: 'rm-p1-rproj99-2',
        title: 'Mini Storage Engine', // Existing project moved to index 1
        brief: 'Refined brief',
        deliverables: ['WAL', 'Compaction'],
        skillsProven: ['Durability'],
      },
    ],
    competenceGate: [
      { id: 'rm-p1-rg99-1', statement: 'Explain write-ahead logging crash recovery.' },
      { id: 'rm-p1-rg99-2', statement: 'Compare LSM compaction trade-offs.' },
    ],
  };

  const merged = preserveRefinedPhaseIds(prev, refined);

  // Brand-new topic at index 0 gets its new ID (NOT rm-p1-m1-t1)
  assert.equal(merged.modules[0].topics[0].id, 'rm-p1-rm99-1-t1');
  // Existing topic moved to index 1 keeps its original ID
  assert.equal(merged.modules[0].topics[1].id, 'rm-p1-m1-t1');
  // Matching resource keeps its ID
  assert.equal(merged.modules[0].resources[0].id, 'rm-p1-m1-r1');
  // Brand-new project at index 0 gets new ID
  assert.equal(merged.projects[0].id, 'rm-p1-rproj99-1');
  // Existing project moved to index 1 keeps original ID
  assert.equal(merged.projects[1].id, 'rm-p1-proj1');
  // Existing gate keeps ID; new gate gets new ID
  assert.equal(merged.competenceGate[0].id, 'rm-p1-g1');
  assert.equal(merged.competenceGate[1].id, 'rm-p1-rg99-2');
});

test('validateAndNormalizeBackup rejects corrupt roadmaps and sanitizes unsafe URLs', () => {
  // Reject malformed backup with invalid roadmap objects
  assert.equal(
    validateAndNormalizeBackup({
      pace: { hoursPerDay: 4, daysPerWeek: 5 },
      customRoadmaps: [{ broken: true }],
    }),
    null
  );

  // Valid empty backup still succeeds
  const emptyValid = validateAndNormalizeBackup({
    pace: { hoursPerDay: 4, daysPerWeek: 5 },
    customRoadmaps: [],
  });
  assert.ok(emptyValid);
  assert.equal(emptyValid?.customRoadmaps.length, 0);

  // Sanitizes javascript: URLs inside resources and proofArtifacts
  const normalized = validateAndNormalizeBackup({
    activeProfessionId: 'rm-1',
    pace: { hoursPerDay: 20, daysPerWeek: 9 },
    proofArtifacts: {
      'rm-1': {
        'proj-1': {
          url: 'javascript:alert(1)',
          summary: 'My notes',
          updatedAt: '2026-01-01T00:00:00Z',
        },
      },
    },
    customRoadmaps: [
      {
        id: 'rm-1',
        title: 'Systems Engineer',
        domain: 'Engineering',
        tagline: 'Build systems',
        competenceOutcome: 'Ship reliable services',
        baselineHours: 200,
        phases: [
          {
            id: 'rm-1-p1',
            index: 1,
            title: 'OS Internals',
            subtitle: 'Kernel basics',
            objective: 'Understand processes',
            baselineHours: 100,
            modules: [
              {
                id: 'rm-1-p1-m1',
                title: 'Virtual Memory',
                summary: 'Paging',
                topics: [{ id: 't1', label: 'Page Tables', detail: 'Mapping' }],
                resources: [
                  {
                    id: 'r1',
                    title: 'Bad Link Resource',
                    authorOrSource: 'Author',
                    format: 'Book',
                    isFree: true,
                    costNote: 'Free',
                    estimatedHours: 10,
                    url: 'javascript:void(0)',
                    whyThisResource: 'Test',
                    linkStatus: 'verified',
                  },
                ],
              },
            ],
            projects: [],
            competenceGate: [],
          },
        ],
      },
    ],
  });

  assert.ok(normalized);
  assert.equal(normalized?.pace.hoursPerDay, 10);
  assert.equal(normalized?.pace.daysPerWeek, 6);
  assert.equal(normalized?.proofArtifacts['rm-1']['proj-1'].url, undefined);
  assert.equal(normalized?.customRoadmaps[0].phases[0].modules[0].resources[0].url, '');
  assert.equal(
    normalized?.customRoadmaps[0].phases[0].modules[0].resources[0].linkStatus,
    'unchecked'
  );
});

test('validateAndNormalizeBackup strips malformed gateExams and normalizes projectSpine & completedItems', () => {
  const normalized = validateAndNormalizeBackup({
    activeProfessionId: 'rm-1',
    pace: { hoursPerDay: 5, daysPerWeek: 5 },
    completedItems: {
      'rm-1': { t1: true, bad: 'yes' },
      corrupt: 'not-an-object',
    },
    gateExams: {
      'rm-1': {
        'p1': { passed: true }, // missing questions & feedback -> dropped
        'p2': {
          phaseId: 'p2',
          takenAt: '2026-01-01T00:00:00Z',
          passed: true,
          overallVerdict: 'Solid',
          questions: [
            { id: 'q1', type: 'Understanding', prompt: 'Explain X', whatGoodLooksLike: 'Y' },
            { id: 'q1', type: 'Transfer', prompt: 'Apply X', whatGoodLooksLike: 'Z' },
          ],
          feedback: [{ questionId: 'q1', verdict: 'Pass', strengths: 'Good', blindSpots: 'None', modelInsight: 'Ok' }],
          dimensionRatings: [
            { dimension: 'Understanding', level: 'Capable', evidence: 'Clear' },
            { dimension: 'UnknownDim', level: 'Emerging', evidence: 'Duplicate fallback' },
            { dimension: 'Diagnosis', level: 'Developing', evidence: 'Solid' },
          ],
          answers: 'not-an-object',
          artifactAudit: { verdict: 'Strong', summary: 'Clean', criticalFlaws: 'bad-type' },
        },
      },
    },
    customRoadmaps: [
      {
        id: 'rm-1',
        title: 'Engineer',
        projectSpine: [
          { artifactName: 'Core Engine', arcSummary: 'Evolves', phaseMilestones: 'not-an-array' },
          { broken: true },
        ],
        phases: [{ id: 'p1', index: 1, title: 'P1', modules: [], projects: [], competenceGate: [] }],
      },
    ],
  });

  assert.ok(normalized);
  assert.deepEqual(normalized?.completedItems, { 'rm-1': { t1: true } });
  assert.equal(normalized?.gateExams['rm-1']?.['p1'], undefined);
  assert.ok(normalized?.gateExams['rm-1']?.['p2']);
  assert.deepEqual(
    normalized?.gateExams['rm-1']['p2'].questions.map((q) => q.id),
    ['q1', 'q1-2']
  );
  assert.deepEqual(
    normalized?.gateExams['rm-1']['p2'].dimensionRatings?.map((d) => d.dimension),
    ['Understanding', 'Diagnosis']
  );
  assert.deepEqual(normalized?.gateExams['rm-1']['p2'].answers, {});
  assert.deepEqual(normalized?.gateExams['rm-1']['p2'].artifactAudit?.criticalFlaws, []);
  assert.deepEqual(normalized?.customRoadmaps[0].projectSpine, [
    { artifactName: 'Core Engine', arcSummary: 'Evolves', phaseMilestones: [] },
  ]);
});

