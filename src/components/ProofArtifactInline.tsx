import { FormEvent, useEffect, useState } from 'react';
import { ExternalLink, FileCheck2 } from 'lucide-react';
import { ProofArtifact } from '../types/roadmap';
import { sanitizeExternalUrl } from '../utils/safeState';

interface ProofArtifactInlineProps {
  itemId: string;
  artifact?: ProofArtifact;
  onSaveProof: (itemId: string, artifact: ProofArtifact, markVerified: boolean) => void;
}

export function ProofArtifactInline({
  itemId,
  artifact,
  onSaveProof,
}: ProofArtifactInlineProps) {
  const [editing, setEditing] = useState(false);
  const [url, setUrl] = useState(artifact?.url || '');
  const [summary, setSummary] = useState(artifact?.summary || '');
  const [urlError, setUrlError] = useState<string | null>(null);

  useEffect(() => {
    setUrl(artifact?.url || '');
    setSummary(artifact?.summary || '');
    setUrlError(null);
  }, [artifact?.url, artifact?.summary]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanedSummary = summary.trim();
    const rawUrl = url.trim();
    const safeUrl = rawUrl ? sanitizeExternalUrl(rawUrl) : '';
    if (rawUrl && !safeUrl) {
      setUrlError('Enter a valid http:// or https:// URL.');
      return;
    }
    if (!cleanedSummary && !safeUrl) return;
    setUrlError(null);
    onSaveProof(
      itemId,
      {
        url: safeUrl || undefined,
        summary: cleanedSummary || 'Project link saved.',
        updatedAt: new Date().toISOString(),
      },
      true
    );
    setEditing(false);
  };

  const safeArtifactUrl = sanitizeExternalUrl(artifact?.url);

  if (editing) {
    return (
      <form
        onSubmit={handleSubmit}
        className="mt-3 p-3.5 bg-white border border-hairline-strong rounded-md space-y-2.5"
      >
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-xs font-medium text-ink">Project repo &amp; notes</p>
          <button
            type="button"
            onClick={() => {
              setEditing(false);
              setUrlError(null);
            }}
            className="text-xs text-ink-muted hover:text-ink cursor-pointer"
          >
            Cancel
          </button>
        </div>

        <div>
          <input
            type="url"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              if (urlError) setUrlError(null);
            }}
            placeholder="GitHub repo or live URL (https://...)"
            className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-hairline rounded text-ink placeholder:text-ink-muted focus:border-lapis focus:outline-none"
          />
          {urlError && <p className="mt-1 text-xs text-red-700">{urlError}</p>}
        </div>

        <textarea
          rows={2}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="Optional notes on what you built, what broke, or key takeaways..."
          className="w-full p-2.5 text-xs sm:text-sm bg-white border border-hairline rounded text-ink placeholder:text-ink-muted focus:border-lapis focus:outline-none resize-y"
        />

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={!summary.trim() && !url.trim()}
            className="px-3.5 py-1.5 text-xs font-medium text-white bg-lapis hover:bg-lapis-hover disabled:opacity-40 rounded transition-colors cursor-pointer"
          >
            Save Notes
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="mt-2.5">
      {artifact ? (
        <div className="p-2.5 bg-forest-tint/70 border border-forest/20 rounded text-xs space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium text-forest">
              <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
              <span>Notes recorded</span>
            </span>
            <div className="flex items-center gap-3">
              {safeArtifactUrl && (
                <a
                  href={safeArtifactUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-lapis hover:underline font-medium"
                >
                  <span>Open link</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="text-ink-muted hover:text-ink cursor-pointer"
              >
                Edit
              </button>
            </div>
          </div>
          {artifact.summary && (
            <p className="text-ink-secondary leading-relaxed">{artifact.summary}</p>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="text-xs font-medium text-ink-muted hover:text-lapis transition-colors cursor-pointer"
        >
          + Add repo / notes
        </button>
      )}
    </div>
  );
}
