import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ExternalLink, Loader2, RefreshCw, Search } from 'lucide-react';
import {
  CuratedResource,
  ProfessionRoadmap,
  ResourceFormat,
  formatPhaseNum,
} from '../types/roadmap';
import { sanitizeExternalUrl } from '../utils/safeState';

interface ResourcesViewProps {
  roadmap: ProfessionRoadmap;
  completedMap: Record<string, boolean>;
  isVerifyingLinks: boolean;
  onToggleItem: (itemId: string) => void;
  onVerifyLinks: () => void;
}

interface IndexedResource extends CuratedResource {
  phaseIndex: number;
  phaseTitle: string;
  moduleTitle: string;
}

const FORMAT_FILTERS: ('All' | ResourceFormat)[] = [
  'All',
  'Practice',
  'Course',
  'Documentation',
  'Book',
];

const FORMAT_LABELS: Record<'All' | ResourceFormat, string> = {
  All: 'All',
  Practice: 'Practice',
  Course: 'Course',
  Documentation: 'Documentation',
  Book: 'Book / Paper',
};

export function ResourcesView({
  roadmap,
  completedMap,
  isVerifyingLinks,
  onToggleItem,
  onVerifyLinks,
}: ResourcesViewProps) {
  const [selectedPhase, setSelectedPhase] = useState<number | 'all'>('all');
  const [selectedFormat, setSelectedFormat] = useState<'All' | ResourceFormat>('All');
  const [freeOnly, setFreeOnly] = useState(false);
  const [query, setQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSelectedPhase('all');
    setSelectedFormat('All');
    setFreeOnly(false);
    setQuery('');
  }, [roadmap.id]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  const allResources = useMemo<IndexedResource[]>(() => {
    const list: IndexedResource[] = [];
    for (const phase of roadmap.phases) {
      for (const mod of phase.modules) {
        for (const res of mod.resources) {
          list.push({
            ...res,
            phaseIndex: phase.index,
            phaseTitle: phase.title,
            moduleTitle: mod.title,
          });
        }
      }
    }
    return list;
  }, [roadmap]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allResources.filter((r) => {
      if (selectedPhase !== 'all' && r.phaseIndex !== selectedPhase) return false;
      if (selectedFormat !== 'All' && r.format !== selectedFormat) return false;
      if (freeOnly && !r.isFree) return false;
      if (q) {
        const hay = `${r.title} ${r.authorOrSource} ${r.lengthNote || ''} ${r.whyThisResource} ${r.moduleTitle}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allResources, selectedPhase, selectedFormat, freeOnly, query]);

  const totalHours = filtered.reduce((acc, r) => acc + r.estimatedHours, 0);
  const completedCount = allResources.filter((r) => Boolean(completedMap[r.id])).length;

  const resetFilters = () => {
    setSelectedPhase('all');
    setSelectedFormat('All');
    setFreeOnly(false);
    setQuery('');
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="pb-5 border-b border-hairline">
        <p className="text-xs font-mono text-ink-muted">
          {roadmap.title} · Curated Reference Index
        </p>
        <div className="mt-1 flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="font-serif text-2xl font-normal text-ink">
            Curated Resource Index
          </h2>
          <div className="flex items-center gap-4">
            <span className="font-mono tabular-nums text-xs text-ink-muted">
              {completedCount}/{allResources.length} studied · {totalHours} hrs shown
            </span>
            <button
              type="button"
              disabled={isVerifyingLinks || allResources.length === 0}
              onClick={onVerifyLinks}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-lapis hover:underline disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isVerifyingLinks ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Verifying links...</span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Verify live links</span>
                </>
              )}
            </button>
          </div>
        </div>
        <p className="mt-1.5 text-sm text-ink-secondary max-w-prose">
          Canonical books with focused sections, official documentation, interactive labs, and university courses—verified live over HTTP.
        </p>
      </div>

      {/* Filter Bar */}
      <div className="bg-surface border border-hairline rounded-md p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search titles, authors, or rationale (press / to focus)..."
              aria-label="Search curated resources"
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-hairline rounded-md text-ink placeholder:text-ink-muted focus:border-lapis focus:outline-none"
            />
          </div>

          {/* Free Only Toggle */}
          <button
            type="button"
            onClick={() => setFreeOnly((prev) => !prev)}
            className={`px-3.5 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              freeOnly
                ? 'bg-lapis text-white border-lapis'
                : 'bg-white text-ink-secondary border-hairline hover:text-ink'
            }`}
          >
            {freeOnly ? 'Free resources only: On' : 'Free resources only'}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Phase Filter Buttons */}
          <div
            role="group"
            aria-label="Filter by phase"
            className="inline-flex flex-wrap items-center p-0.5 bg-white border border-hairline rounded-md"
          >
            <button
              type="button"
              onClick={() => setSelectedPhase('all')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedPhase === 'all'
                  ? 'bg-lapis text-white'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              All Phases
            </button>
            {roadmap.phases.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedPhase(p.index)}
                className={`px-2.5 py-1.5 text-xs font-mono tabular-nums font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedPhase === p.index
                    ? 'bg-lapis text-white'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                {formatPhaseNum(p.index)}
              </button>
            ))}
          </div>

          {/* Format Filter Buttons */}
          <div
            role="group"
            aria-label="Filter by format"
            className="inline-flex flex-wrap items-center p-0.5 bg-white border border-hairline rounded-md"
          >
            {FORMAT_FILTERS.map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setSelectedFormat(fmt)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedFormat === fmt
                    ? 'bg-lapis text-white'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                {FORMAT_LABELS[fmt]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Resource List */}
      {filtered.length === 0 ? (
        <div className="py-12 px-6 text-center border border-hairline rounded-md bg-surface">
          <p className="text-sm font-medium text-ink">
            No resources match your current filters.
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            Clear your search query or broaden the phase/format selection.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 px-4 py-2 text-xs font-medium text-white bg-lapis hover:bg-lapis-hover rounded-md transition-colors cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-hairline border-y border-hairline">
          {filtered.map((res) => {
            const done = Boolean(completedMap[res.id]);
            const safeUrl = sanitizeExternalUrl(res.url);
            return (
              <li key={res.id} className="py-5">
                <div className="flex items-start gap-3.5">
                  <button
                    type="button"
                    aria-label={`Toggle studied state for ${res.title}`}
                    onClick={() => onToggleItem(res.id)}
                    className={`mt-0.5 w-5 h-5 rounded flex items-center justify-center border shrink-0 transition-colors cursor-pointer ${
                      done
                        ? 'bg-lapis border-lapis text-white'
                        : 'bg-white border-hairline-strong hover:border-lapis'
                    }`}
                  >
                    {done && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                      <span className="font-mono tabular-nums">
                        Phase {formatPhaseNum(res.phaseIndex)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{FORMAT_LABELS[res.format]}</span>
                      {res.lengthNote && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-ink-secondary font-medium">
                            {res.lengthNote}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{res.costNote}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">~{res.estimatedHours} hrs</span>
                      {res.linkStatus === 'verified' && safeUrl && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-forest font-medium">Verified live</span>
                        </>
                      )}
                      {res.linkStatus === 'unchecked' && safeUrl && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-ink-muted">Unverified link</span>
                        </>
                      )}
                      {!safeUrl && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-ink-muted">Link unavailable</span>
                        </>
                      )}
                    </div>

                    {safeUrl ? (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`mt-1 inline-flex items-center gap-1.5 text-base font-semibold hover:text-lapis transition-colors ${
                          done ? 'line-through text-ink-muted' : 'text-ink'
                        }`}
                      >
                        <span>{res.title}</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0 text-ink-muted" />
                      </a>
                    ) : (
                      <span
                        className={`mt-1 inline-flex items-center gap-1.5 text-base font-semibold ${
                          done ? 'line-through text-ink-muted' : 'text-ink'
                        }`}
                      >
                        {res.title}
                      </span>
                    )}

                    <p className="text-xs text-ink-secondary mt-0.5">
                      {res.authorOrSource} — Module: {res.moduleTitle}
                    </p>

                    <p className="mt-2.5 text-sm text-ink leading-relaxed max-w-prose">
                      <span className="font-medium text-ink-secondary">Rationale: </span>
                      {res.whyThisResource}
                    </p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
