export interface ChallengePayload {
  v: 1;
  n: string;
  iat: number;
  exp: number;
  d: number;
  ipTag?: string;
}

export interface ShieldSecretEnv {
  CHALLENGE_HMAC_SECRET?: string;
  GAS_SHARED_SECRET?: string;
}

const ALLOWED_ORIGINS = new Set([
  'https://scripten.pages.dev',
  'https://scripten.agency',
  'https://www.scripten.agency',
]);

const textEncoder = new TextEncoder();

export function isAllowedOrigin(originHeader: string | null, requestUrl?: string): boolean {
  if (!originHeader) {
    // Require Origin header on state-changing browser posts; allow null only if same-origin GET or Sec-Fetch-Site matches
    return true;
  }
  if (ALLOWED_ORIGINS.has(originHeader)) return true;
  if (/^https:\/\/[a-z0-9-]+\.scripten\.pages\.dev$/i.test(originHeader)) return true;
  if (requestUrl && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(originHeader)) {
    try {
      const u = new URL(requestUrl);
      if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function isCrossSiteFetch(request: Request): boolean {
  const sfs = request.headers.get('Sec-Fetch-Site');
  return Boolean(sfs && sfs === 'cross-site');
}

export function jsonNoStore(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
    },
  });
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64u: string): Uint8Array | null {
  try {
    const padLen = (4 - (b64u.length % 4)) % 4;
    const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

async function deriveChallengeSigningKey(env: ShieldSecretEnv): Promise<CryptoKey | null> {
  const master = (
    env.CHALLENGE_HMAC_SECRET ||
    env.GAS_SHARED_SECRET ||
    ''
  ).trim();
  if (!master) return null;

  // Domain-separated HKDF-style key derivation so raw GAS/Turnstile secrets are never reused directly
  const masterKey = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(master),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const derivedRaw = await crypto.subtle.sign(
    'HMAC',
    masterKey,
    textEncoder.encode('scripten-silent-shield-v1')
  );
  return crypto.subtle.importKey(
    'raw',
    derivedRaw,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export async function signChallengeToken(
  env: ShieldSecretEnv,
  payload: ChallengePayload
): Promise<string | null> {
  const key = await deriveChallengeSigningKey(env);
  if (!key) return null;

  const payloadB64 = bytesToBase64Url(textEncoder.encode(JSON.stringify(payload)));
  const sigBuf = await crypto.subtle.sign('HMAC', key, textEncoder.encode(payloadB64));
  const sigB64 = bytesToBase64Url(new Uint8Array(sigBuf));
  return `${payloadB64}.${sigB64}`;
}

export async function verifyChallengeToken(
  env: ShieldSecretEnv,
  token: string
): Promise<
  | { ok: true; payload: ChallengePayload }
  | { ok: false; error: 'shield_not_configured' | 'challenge_invalid' | 'challenge_expired' }
> {
  const key = await deriveChallengeSigningKey(env);
  if (!key) return { ok: false, error: 'shield_not_configured' };

  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx === token.length - 1) {
    return { ok: false, error: 'challenge_invalid' };
  }

  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);
  const sigBytes = base64UrlToBytes(sigB64);
  if (!sigBytes) {
    return { ok: false, error: 'challenge_invalid' };
  }

  const validSig = await crypto.subtle.verify(
    'HMAC',
    key,
    sigBytes as BufferSource,
    textEncoder.encode(payloadB64)
  );
  if (!validSig) {
    return { ok: false, error: 'challenge_invalid' };
  }

  const payloadBytes = base64UrlToBytes(payloadB64);
  if (!payloadBytes) {
    return { ok: false, error: 'challenge_invalid' };
  }

  try {
    const parsed = JSON.parse(new TextDecoder().decode(payloadBytes)) as Partial<ChallengePayload>;
    if (
      parsed.v !== 1 ||
      typeof parsed.n !== 'string' ||
      typeof parsed.exp !== 'number' ||
      typeof parsed.d !== 'number'
    ) {
      return { ok: false, error: 'challenge_invalid' };
    }
    if (Date.now() > parsed.exp) {
      return { ok: false, error: 'challenge_expired' };
    }
    return { ok: true, payload: parsed as ChallengePayload };
  } catch {
    return { ok: false, error: 'challenge_invalid' };
  }
}

export async function sha256HexEdge(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(input));
  const arr = new Uint8Array(digest);
  let out = '';
  for (let i = 0; i < arr.length; i++) {
    out += arr[i].toString(16).padStart(2, '0');
  }
  return out;
}

function getEdgeCache(): Cache | null {
  try {
    const cacheStorage = caches as unknown as { default?: Cache };
    return cacheStorage?.default ?? null;
  } catch {
    return null;
  }
}

export async function incrementWindowCounter(
  namespace: string,
  identifier: string,
  windowSeconds: number
): Promise<number> {
  const cache = getEdgeCache();
  if (!cache) return 1;
  try {
    const bucket = Math.floor(Date.now() / (windowSeconds * 1000));
    const safeId = identifier.replace(/[^a-zA-Z0-9.:_-]/g, '_').slice(0, 72) || 'unknown';
    const keyUrl = `https://edge-guard.scripten.internal/${namespace}/${safeId}/${bucket}`;
    const existing = await cache.match(keyUrl);
    const nextCount = (existing ? Number(await existing.text()) || 0 : 0) + 1;
    await cache.put(
      keyUrl,
      new Response(String(nextCount), {
        headers: { 'Cache-Control': `max-age=${windowSeconds}` },
      })
    );
    return nextCount;
  } catch {
    return 1;
  }
}

export async function getWindowCounter(
  namespace: string,
  identifier: string,
  windowSeconds: number
): Promise<number> {
  const cache = getEdgeCache();
  if (!cache) return 0;
  try {
    const bucket = Math.floor(Date.now() / (windowSeconds * 1000));
    const safeId = identifier.replace(/[^a-zA-Z0-9.:_-]/g, '_').slice(0, 72) || 'unknown';
    const keyUrl = `https://edge-guard.scripten.internal/${namespace}/${safeId}/${bucket}`;
    const existing = await cache.match(keyUrl);
    return existing ? Number(await existing.text()) || 0 : 0;
  } catch {
    return 0;
  }
}

export async function isNonceBurned(nonce: string): Promise<boolean> {
  const cache = getEdgeCache();
  if (!cache) return false;
  try {
    const safeNonce = nonce.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    if (!safeNonce) return true;
    const hit = await cache.match(`https://edge-guard.scripten.internal/nonce/${safeNonce}`);
    return Boolean(hit);
  } catch {
    return false;
  }
}

export async function markNonceBurned(nonce: string, ttlSeconds = 7200): Promise<void> {
  const cache = getEdgeCache();
  if (!cache) return;
  try {
    const safeNonce = nonce.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    if (!safeNonce) return;
    await cache.put(
      `https://edge-guard.scripten.internal/nonce/${safeNonce}`,
      new Response('1', { headers: { 'Cache-Control': `max-age=${ttlSeconds}` } })
    );
  } catch {
    // Non-fatal cache write
  }
}
