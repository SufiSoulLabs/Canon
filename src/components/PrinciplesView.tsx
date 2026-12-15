import { useMemo, useState } from 'react';

type PrincipleCategory =
  | 'All'
  | 'Pedagogy'
  | 'Projects & Scope'
  | 'Resources & Links'
  | 'Timing & Verification';

interface PrincipleItem {
  number: string;
  category: Exclude<PrincipleCategory, 'All'>;
  enforcement: 'Curriculum Architecture' | 'Enforced in Code' | 'Architecture + Code';
  title: string;
  rule: string;
  whyItMatters: string;
}

const CATEGORIES: PrincipleCategory[] = [
  'All',
  'Pedagogy',
  'Projects & Scope',
  'Resources & Links',
  'Timing & Verification',
];

const PRINCIPLES: PrincipleItem[] = [
  {
    number: '01',
    category: 'Projects & Scope',
    enforcement: 'Architecture + Code',
    title: 'Locked Project Spine Across Phases',
    rule: 'Stage 1 locks 1–2 concrete named anchor artifacts with explicit per-phase evolution contracts before parallel expansion so later phases extend, harden, instrument, and stress-test earlier builds instead of inventing disconnected toys.',
    whyItMatters:
      'Mirrors real practitioner work where evolving and hardening one real system teaches far more than throwaway exercises.',
  },
  {
    number: '02',
    category: 'Projects & Scope',
    enforcement: 'Architecture + Code',
    title: 'Solo-Accessible Practice Defaults',
    rule: 'Every applied project must run independently for a solo learner using standard personal setups—open/free-tier tools, compact representative samples, or realistic simulated fallbacks instead of expensive enterprise infrastructure, specialized institutional facilities, or multi-person teams.',
    whyItMatters:
      'Keeps every phase genuinely executable by an independent learner without prohibitive infrastructure costs or team overhead.',
  },
  {
    number: '03',
    category: 'Pedagogy',
    enforcement: 'Curriculum Architecture',
    title: 'Intuition Before Formalism (~40–50% Foundations)',
    rule: 'Dedicate the first 40–50% of a zero-to-mastery roadmap to building visual, physical, and causal mental models toward full formal rigor—never instead of it—giving every load-bearing theoretical or formal foundation unhurried coverage without merging distinct foundational or classical paradigms into one rushed phase.',
    whyItMatters:
      'Higher-level concepts and formal rigor in later phases click naturally instead of feeling like memorized magic when foundational intuition is rock-solid.',
  },
  {
    number: '04',
    category: 'Projects & Scope',
    enforcement: 'Architecture + Code',
    title: 'Job-Ready Core vs. Senior Mastery Split',
    rule: 'Every curriculum marks an explicit Job-Ready Core milestone (~60–70% through the phases) representing independent entry-to-mid-level hireable competence, keeping advanced specialization, production-scale ops, and senior architecture clearly after that boundary.',
    whyItMatters:
      'Gives learners a concrete, reachable career milestone instead of an undifferentiated multi-year monolith.',
  },
  {
    number: '05',
    category: 'Pedagogy',
    enforcement: 'Architecture + Code',
    title: '5-Year Durability (Timeless Concepts, Current Vehicles)',
    rule: 'A live-grounded current-year landscape pre-pass anchors Stage 1 to active open standards while every phase teaches durable first-principles mechanisms that will still matter in 5–10 years—never standalone phases built around fleeting wrapper libraries or vendor hype.',
    whyItMatters:
      'Pairs timeless, transferable mental models with today’s canonical open standards so learners stay current and can swap tools effortlessly.',
  },
  {
    number: '06',
    category: 'Resources & Links',
    enforcement: 'Architecture + Code',
    title: 'Craft-Matched Canonical Resources (≥1 Free Per Module)',
    rule: 'Default to 2 sharp, complementary canonical resources per module (3rd only if genuinely essential), scaling smoothly from visual primers to practitioner intermediate texts to authoritative specs, production handbooks, RFCs, or landmark papers—whichever best fits the module’s real craft. Code deterministically guarantees at least 1 verified free primary resource in every module.',
    whyItMatters:
      'Eliminates paid-only lockouts and premature academic walls while matching late-phase material to how real practitioners actually work.',
  },
  {
    number: '07',
    category: 'Pedagogy',
    enforcement: 'Architecture + Code',
    title: 'Module-Level Intuition Checks',
    rule: 'Every module explicitly calls out the single most common false mental model learners hold about its core concept and contrasts it with the real mechanism or concrete counter-example.',
    whyItMatters:
      'Naming the misconception upfront breaks subtle misunderstandings before they compound across later phases.',
  },
  {
    number: '08',
    category: 'Timing & Verification',
    enforcement: 'Architecture + Code',
    title: 'Honest Scope-Based Hours & 2–4 Modules Per Phase',
    rule: 'Scope each phase to one cohesive discipline of 2–4 modules (typically 3; 2 for naturally tight bridge phases) and price every resource honestly for active mastery (3–8h for concise specs/papers, 10–20h for dense <=100p book slices, 30–65h for full courses + labs)—never shrinking heavy courses or padding concise specs.',
    whyItMatters:
      'Stops both unrealistic bootcamp underestimates and artificial hour inflation from padded filler modules or inflated spec minimums.',
  },
  {
    number: '09',
    category: 'Timing & Verification',
    enforcement: 'Enforced in Code',
    title: 'Upward Phase Balance & Realistic 1.0×–1.35× Pace',
    rule: 'Phase totals adjust upward from verified study hours so active study stays near 45–55% and hands-on building/debugging keeps 45–55%. Study schedules cap at ≤6 days/week and project a realistic 1.0×–1.35× calendar range.',
    whyItMatters:
      'Protects hands-on project time mathematically and replaces zero-rest-day fantasy timelines with schedules real humans can sustain.',
  },
  {
    number: '10',
    category: 'Resources & Links',
    enforcement: 'Enforced in Code',
    title: 'Live Link Verification, Homepage Guard & Backup Backfill',
    rule: 'Every URL is verified live over HTTP, checked against generic bare-root homepages, auto-repaired via parent-path walks, open academic/book APIs, and live-verified Google Search grounding, and backfilled with backup candidates if any module drops below 2 verified links. Dead or search-page URLs are never shipped.',
    whyItMatters:
      'Guarantees clickable, specific primary references programmatically in code instead of trusting model memory.',
  },
  {
    number: '11',
    category: 'Resources & Links',
    enforcement: 'Architecture + Code',
    title: 'Focused <=100-Page Book Slices',
    rule: 'Every book resource is scoped to a focused, highest-leverage topic or section slice of at most 100 pages (preferring topic scopes over brittle edition-dependent chapter guesses) and guarded in code.',
    whyItMatters:
      'Turns intimidating 700-page reference texts into concrete, finishable study assignments matched to the module at hand.',
  },
  {
    number: '12',
    category: 'Projects & Scope',
    enforcement: 'Architecture + Code',
    title: 'Cumulative Prerequisite Closure',
    rule: 'At every Phase N, every module, assigned resource, and project deliverable must be genuinely learnable and executable using only Phases 1..N—never presupposing untaught frameworks, later-phase tools, or premature graduate maturity.',
    whyItMatters:
      'Eliminates hidden prerequisite jumps, inverted phase order, and overly advanced early textbooks in one unified check.',
  },
  {
    number: '13',
    category: 'Pedagogy',
    enforcement: 'Curriculum Architecture',
    title: 'Build Before You Critique or Harden',
    rule: 'Never place an auditing, governance, compliance, hardening, or failure-analysis module for a system or capability unless an earlier or current module explicitly teaches how to design, build, or operate that capability from first principles.',
    whyItMatters:
      'Prevents roadmaps from auditing, governing, or hardening systems the learner was never taught how to build or run.',
  },
  {
    number: '14',
    category: 'Resources & Links',
    enforcement: 'Enforced in Code',
    title: 'Post-Repair URL & Fuzzy Title Deduplication',
    rule: 'Shared full-roadmap context plus deterministic post-repair URL and token-overlap deduplication prevents repeating articles, papers, courses, or documentation across phases. Books may repeat only for non-overlapping <=100-page scopes.',
    whyItMatters:
      'Ensures every phase brings genuinely new primary material even after URL repairs converge on canonical pages.',
  },
  {
    number: '15',
    category: 'Timing & Verification',
    enforcement: 'Enforced in Code',
    title: 'Two-Stage Automated Coherence Audits',
    rule: 'Before expansion, Stage 1.5 audits the outline graph for prerequisite inversions and missing load-bearing pillars/tools while phases can still be reordered cleanly. After expansion and link verification, Stage 3.6 audits every phase’s modules, resources, and projects and repairs every flagged phase in parallel.',
    whyItMatters:
      'Catches global ordering and missing-pillar gaps while the outline is mutable, and repairs every post-expansion defect instead of dropping flagged phases.',
  },
  {
    number: '16',
    category: 'Timing & Verification',
    enforcement: 'Architecture + Code',
    title: 'Falsifiable Capability Gates',
    rule: 'Each phase closes with 3–4 testable readiness criteria and multi-dimensional diagnostic checks across Understanding, Diagnosis, Judgment, and Transfer designed to distinguish working mental models from surface buzzwords.',
    whyItMatters:
      'Shifts completion from passive checkbox ticking to proving you can explain, debug, and transfer what you learned.',
  },
];

interface PrinciplesViewProps {
  activeRoadmapTitle?: string;
}

export function PrinciplesView({ activeRoadmapTitle }: PrinciplesViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<PrincipleCategory>('All');

  const visiblePrinciples = useMemo(() => {
    if (selectedCategory === 'All') return PRINCIPLES;
    return PRINCIPLES.filter((item) => item.category === selectedCategory);
  }, [selectedCategory]);

  const codeEnforcedCount = PRINCIPLES.filter(
    (p) => p.enforcement === 'Enforced in Code' || p.enforcement === 'Architecture + Code'
  ).length;

  return (
    <div className="space-y-8">
      {/* Editorial Header */}
      <div className="pb-5 border-b border-hairline">
        <p className="text-xs font-mono text-ink-muted">
          {activeRoadmapTitle
            ? `${activeRoadmapTitle} · Universal Syllabus Constitution`
            : 'Canon · Universal Syllabus Constitution'}
        </p>
        <div className="mt-1 flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="font-serif text-2xl sm:text-3xl font-normal text-ink text-balance">
            Principles &amp; Constraints
          </h2>
          <span className="font-mono tabular-nums text-xs text-ink-muted">
            {PRINCIPLES.length} universal rules · {codeEnforcedCount} code-guarded · ranked by competence lift &amp; ROI
          </span>
        </div>
        <p className="mt-3 max-w-2xl text-sm text-ink-secondary leading-relaxed">
          Every roadmap generated in Canon—across engineering, finance, product, science, or any other craft—is shaped by these explicit pedagogical principles, project constraints, and code-enforced verification conditions, ordered by highest impact on building real-world practitioner competence.
        </p>
      </div>

      {/* Interactive Category Filter */}
      <div
        role="tablist"
        aria-label="Filter principles by category"
        className="flex flex-wrap items-center gap-1.5"
      >
        {CATEGORIES.map((category) => {
          const isActive = selectedCategory === category;
          const count =
            category === 'All'
              ? PRINCIPLES.length
              : PRINCIPLES.filter((p) => p.category === category).length;
          return (
            <button
              key={category}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setSelectedCategory(category)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-lapis text-white'
                  : 'bg-surface text-ink-secondary hover:text-ink hover:bg-hairline/60'
              }`}
            >
              {category} <span className="font-mono tabular-nums opacity-75">({count})</span>
            </button>
          );
        })}
      </div>

      {/* Editorial Numbered Catalog */}
      <ol className="divide-y divide-hairline border-t border-b border-hairline">
        {visiblePrinciples.map((item) => (
          <li
            key={item.number}
            className="py-6 grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-8 items-start"
          >
            <div className="md:col-span-4 space-y-1">
              <div className="flex items-center gap-2 text-xs text-ink-muted">
                <span className="font-mono tabular-nums text-lapis font-semibold">
                  {item.number}
                </span>
                <span aria-hidden="true">·</span>
                <span>{item.category}</span>
                <span aria-hidden="true">·</span>
                <span>{item.enforcement}</span>
              </div>
              <h3 className="font-serif text-lg font-medium text-ink leading-snug">
                {item.title}
              </h3>
            </div>

            <div className="md:col-span-8 space-y-2 max-w-2xl">
              <p className="text-sm text-ink leading-relaxed">{item.rule}</p>
              <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">
                <span className="font-medium text-ink">Why:</span> {item.whyItMatters}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
