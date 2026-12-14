import { ProfessionRoadmap, RoadmapOutline } from '../types/roadmap';

export type RoadmapJobPayload =
  | {
      kind: 'outline';
      profession: string;
      previousOutline?: RoadmapOutline;
      revisionNote?: string;
    }
  | {
      kind: 'expand';
      outline: RoadmapOutline;
    }
  | {
      kind: 'generate';
      profession: string;
    };

export interface RoadmapJobResult {
  outline?: RoadmapOutline;
  roadmap?: ProfessionRoadmap;
  usedFallback?: boolean;
  warnings?: string[];
}

export async function runRoadmapJob(
  payload: RoadmapJobPayload,
  onProgress?: (stageLabel: string) => void
): Promise<RoadmapJobResult> {
  const startResp = await fetch('/api/roadmap/jobs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const startData = await startResp.json().catch(() => ({}));
  if (!startResp.ok || !startData?.jobId) {
    throw new Error(startData?.error || 'Could not start roadmap request. Please try again.');
  }

  const jobId = String(startData.jobId);
  if (typeof startData.stageLabel === 'string' && startData.stageLabel) {
    onProgress?.(startData.stageLabel);
  }

  let consecutivePollErrors = 0;
  const maxPolls = 240; // up to ~10 minutes ceiling

  for (let poll = 0; poll < maxPolls; poll++) {
    await new Promise((resolve) => setTimeout(resolve, 2500));
    try {
      const pollResp = await fetch(`/api/roadmap/jobs/${encodeURIComponent(jobId)}`, {
        method: 'GET',
        cache: 'no-store',
      });
      const pollData = await pollResp.json().catch(() => ({}));

      if (pollResp.status === 404) {
        throw new Error(
          pollData?.error || 'The build session expired (server restarted). Please try again.'
        );
      }
      if (!pollResp.ok) {
        throw new Error(pollData?.error || 'Could not check build progress. Please try again.');
      }

      consecutivePollErrors = 0;
      if (typeof pollData.stageLabel === 'string' && pollData.stageLabel) {
        onProgress?.(pollData.stageLabel);
      }

      if (pollData.status === 'done') {
        return {
          outline: pollData.outline,
          roadmap: pollData.roadmap,
          usedFallback: Boolean(pollData.usedFallback),
          warnings:
            Array.isArray(pollData.warnings) && pollData.warnings.length > 0
              ? pollData.warnings
              : undefined,
        };
      }
      if (pollData.status === 'error') {
        throw new Error(pollData.error || 'Could not complete roadmap build. Please try again.');
      }
    } catch (err: any) {
      // Surface definite server-side errors immediately; only retry transient network blips
      if (err instanceof Error && !/failed to fetch|networkerror|load failed/i.test(err.message)) {
        throw err;
      }
      consecutivePollErrors++;
      if (consecutivePollErrors >= 5) {
        throw new Error(
          'Lost connection while checking build progress. Please verify your connection and try again.'
        );
      }
    }
  }

  throw new Error('Roadmap generation timed out. Please try again.');
}
