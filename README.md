# Canon

An intuition-first mastery roadmap generator and competence handbook for any profession. Enter a target role to generate a prerequisite-ordered syllabus with compounding solo-local projects, live-verified primary resources, capability gates, realistic pace projections, and PDF export.

## Architecture

Canon runs a full-stack React + Vite + Express server (`server.ts`) backed by a 3-stage curriculum pipeline:

1. **Stage 0 & Stage 1 — Live-Grounded Solo-Learner Architecture & Stage 1.5 Outline Audit**: Runs a domain-agnostic current-year search pre-pass filtered for an independent solo self-learner and parsed into a ranked four-part landscape signal (`FOUNDATIONAL_PILLARS`, `CORE_SOLO_PRACTICE`, `ORG_SCALE_OR_SPECIALIZED`, and `SUPERSEDED_APPROACHES`, flagging visibly if grounding is unavailable). Stage 1 uses it as curated context (banning org-scale/institutional tooling as standalone phases or modules, allowing at most 1–2 mechanism-only conceptual-literacy topics), generates prerequisite-ordered phases and a locked compounding `projectSpine`, and runs Stage 1.5 to catch ordering, missing-pillar, staleness, or org-scale scope-creep defects while phases are still mutable.
2. **Stage 2 — Parallel Phase Expansion**: Expands phases in parallel batches with full-roadmap context and the structured solo-learner landscape signal—producing intuition-first topics, module `misconceptionTrap` checks, canonical resources (default 2/module, `<=100p` book slices, honest scope-based active hours), solo-executable projects, and falsifiable readiness criteria.
3. **Stage 3 — Verification, Balancing & Semantic Audit**:
   - **SSRF-safe 4-pass live link verification**: HTTP reachability check, bare-root homepage title guard, deterministic recovery (parent-path walk, MIT OCW, Crossref, Open Library, arXiv), and live-verified Google Search repair.
   - **Post-repair URL & fuzzy title deduplication** (allowing non-overlapping book slices).
   - **Deterministic free-resource & backup backfill**: guarantees `>=1` verified free primary resource per module with cumulative prerequisite and current-year solo awareness.
   - **Upward phase hour balancing** (`~45–55%` study / `~45–55%` hands-on build) and realistic `1.0x–1.35x` calendar projections (`<=6 days/week`).
   - **Semantic coherence, scope & currency audit (Stage 3.6)**: checks for untaught prerequisites, omitted planned core mechanisms, inaccessible or org-scale infrastructure requirements, and stale or missing current-year solo practice, repairing all flagged phases in parallel.

## Quick Start

### Prerequisites
- Node.js 22+
- A Gemini API key

### Local Development

```bash
npm install
cp .env.example .env
# Add your GEMINI_API_KEY to .env
npm run dev
```

The app runs on `http://localhost:3000`.

### Production Build

```bash
npm run build
NODE_ENV=production npm start
```

## Scripts

- `npm run dev` — Start Express + Vite middleware in development (`tsx server.ts`)
- `npm run build` — Build the production frontend bundle (`vite build`)
- `npm start` — Run the production server (`node server.ts`)
- `npm run lint` — TypeScript type-check (`tsc --noEmit`)
- `npm run clean` — Remove `dist/`

## Environment Variables

See `.env.example`:

- `GEMINI_API_KEY` (required) — Server-side API key; never exposed to the browser.
- `GEMINI_PRIMARY_MODEL` / `GEMINI_FALLBACK_MODEL` (optional) — Override the default Gemini model IDs if your external API key uses different model aliases (e.g., `gemini-2.5-pro` and `gemini-2.5-flash`).
- `PORT` (optional) — HTTP port, defaults to `3000`.

## Swapping LLM Providers (Claude / OpenAI)

All LLM API calls are isolated in `server.ts` behind two patterns so another developer or AI coding agent can switch providers without touching prompts, schemas, or the Stage 3 HTTP verifier:

1. **Structured JSON calls (1 function):** Replace `generateContentWithFallback` in `server.ts` (used by Stage 1 outline, Stage 2 phase expansion, Stage 3.6 semantic audit, `/api/roadmap/refine-phase`, and `/api/gate/*`) with your provider's structured JSON / tool-schema call.
2. **Web-search-grounded text calls (3 functions):** Replace the `tools: [{ googleSearch: {} }]` calls inside `fetchFieldLandscapeBrief`, `repairUrlsWithGroundedSearch`, and `backfillUnderfilledModuleResources` with your provider's web search tool (e.g., Anthropic's `web_search` tool or Tavily/Brave/Exa). Stage 3's deterministic HTTP, parent-path, MIT OCW, Crossref, Open Library, and arXiv checks require no LLM key and work unchanged.

## Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide icons, jsPDF
- **Backend**: Express, TypeScript (`tsx` / Node 22 native TS), `@google/genai`
