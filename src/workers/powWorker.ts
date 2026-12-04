import { hasLeadingZeroBits, sha256HexSync } from '../../shared/silentShieldContract';

interface PowRequest {
  id: number;
  basePrefix: string;
  difficulty: number;
}

self.onmessage = (event: MessageEvent<PowRequest>) => {
  const { id, basePrefix, difficulty } = event.data;
  const safeDiff = Math.max(8, Math.min(22, Number(difficulty) || 14));
  let counter = 0;

  // Deterministic incremental search; typical 14-bit pass finishes in ~16k hashes (~15-35ms off-thread)
  while (counter < 2_500_000) {
    const powNonce = counter.toString(36);
    const digest = sha256HexSync(`${basePrefix}:${powNonce}`);
    if (hasLeadingZeroBits(digest, safeDiff)) {
      self.postMessage({ id, powNonce });
      return;
    }
    counter++;
  }

  self.postMessage({ id, powNonce: '0' });
};
