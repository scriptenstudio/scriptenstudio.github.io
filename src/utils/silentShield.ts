import {
  buildPowChallengeInput,
  hasLeadingZeroBits,
  sha256HexSync,
  SILENT_SHIELD_DIFFICULTY_NORMAL,
} from '../../shared/silentShieldContract';

export interface SilentChallengeState {
  mode: 'edge' | 'local-preview';
  token: string;
  difficulty: number;
  expiresAtMs: number;
}

export interface SolvedSilentShield {
  challengeToken: string;
  powNonce: string;
}

const CHALLENGE_ENDPOINT = '/api/challenge';
const REFRESH_MARGIN_MS = 120_000;

let cachedChallenge: SilentChallengeState | null = null;
let inflightChallenge: Promise<SilentChallengeState> | null = null;
let workerJobCounter = 1;

function isLocalhostHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1';
}

export function clearSilentChallengeCache(): void {
  cachedChallenge = null;
}

export async function warmSilentChallenge(forceFresh = false): Promise<SilentChallengeState> {
  const now = Date.now();
  if (
    !forceFresh &&
    cachedChallenge &&
    (cachedChallenge.mode === 'local-preview' ||
      cachedChallenge.expiresAtMs - now > REFRESH_MARGIN_MS)
  ) {
    return cachedChallenge;
  }

  if (inflightChallenge && !forceFresh) {
    return inflightChallenge;
  }

  let jobPromise: Promise<SilentChallengeState> | null = null;
  jobPromise = (async (): Promise<SilentChallengeState> => {
    try {
      const res = await fetch(CHALLENGE_ENDPOINT, {
        method: 'GET',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        if (isLocalhostHost()) {
          const previewState: SilentChallengeState = {
            mode: 'local-preview',
            token: '',
            difficulty: SILENT_SHIELD_DIFFICULTY_NORMAL,
            expiresAtMs: Date.now() + 3600_000,
          };
          cachedChallenge = previewState;
          return previewState;
        }
        throw new Error('Challenge endpoint unavailable');
      }

      const json = (await res.json()) as {
        ok?: boolean;
        challengeToken?: string;
        difficulty?: number;
        expiresAt?: number;
      };

      if (!res.ok || !json?.ok || !json.challengeToken) {
        throw new Error('Challenge request rejected');
      }

      const edgeState: SilentChallengeState = {
        mode: 'edge',
        token: json.challengeToken,
        difficulty: Math.max(8, Math.min(22, Number(json.difficulty) || SILENT_SHIELD_DIFFICULTY_NORMAL)),
        expiresAtMs: Number(json.expiresAt) || Date.now() + 3600_000,
      };
      cachedChallenge = edgeState;
      return edgeState;
    } finally {
      if (inflightChallenge === jobPromise) {
        inflightChallenge = null;
      }
    }
  })();

  inflightChallenge = jobPromise;
  return jobPromise;
}

async function solveWithFallbackChunks(basePrefix: string, difficulty: number): Promise<string> {
  const safeDiff = Math.max(8, Math.min(22, difficulty));
  const batchSize = 1500;
  let counter = 0;

  while (counter < 2_500_000) {
    const limit = counter + batchSize;
    while (counter < limit) {
      const powNonce = counter.toString(36);
      if (hasLeadingZeroBits(sha256HexSync(`${basePrefix}:${powNonce}`), safeDiff)) {
        return powNonce;
      }
      counter++;
    }
    await new Promise((resolve) => window.setTimeout(resolve, 0));
  }
  return '0';
}

function solveWithWorker(basePrefix: string, difficulty: number): Promise<string> {
  if (typeof Worker === 'undefined') {
    return solveWithFallbackChunks(basePrefix, difficulty);
  }

  return new Promise<string>((resolve) => {
    let settled = false;
    let worker: Worker | null = null;
    const jobId = workerJobCounter++;

    const finish = (powNonce: string) => {
      if (settled) return;
      settled = true;
      worker?.terminate();
      worker = null;
      resolve(powNonce);
    };

    try {
      worker = new Worker(new URL('../workers/powWorker.ts', import.meta.url), {
        type: 'module',
      });

      const timer = window.setTimeout(() => {
        if (!settled) {
          worker?.terminate();
          worker = null;
          void solveWithFallbackChunks(basePrefix, difficulty).then(finish);
        }
      }, 6000);

      worker.onmessage = (event: MessageEvent<{ id: number; powNonce: string }>) => {
        if (event.data?.id !== jobId) return;
        window.clearTimeout(timer);
        finish(event.data.powNonce || '0');
      };

      worker.onerror = () => {
        window.clearTimeout(timer);
        worker?.terminate();
        worker = null;
        void solveWithFallbackChunks(basePrefix, difficulty).then(finish);
      };

      worker.postMessage({ id: jobId, basePrefix, difficulty });
    } catch {
      void solveWithFallbackChunks(basePrefix, difficulty).then(finish);
    }
  });
}

/**
 * Obtains an active signed server challenge and computes a payload-bound proof-of-work
 * off the main thread in ~20ms (completely invisible, zero UI interruption).
 */
export async function solveSilentShield(
  invoiceId: string,
  clientEmail: string,
  forceFresh = false
): Promise<SolvedSilentShield | null> {
  const challenge = await warmSilentChallenge(forceFresh);
  if (challenge.mode === 'local-preview') {
    return null;
  }

  // Consume cached token atomically so retries never reuse a burned nonce
  cachedChallenge = null;

  const basePrefix = buildPowChallengeInput(challenge.token, invoiceId, clientEmail, '')
    .slice(0, -1); // Strip trailing separator so worker appends `:${powNonce}` cleanly
  const powNonce = await solveWithWorker(basePrefix, challenge.difficulty);

  return {
    challengeToken: challenge.token,
    powNonce,
  };
}
