import {
  getWindowCounter,
  incrementWindowCounter,
  isAllowedOrigin,
  isCrossSiteFetch,
  jsonNoStore,
  sha256HexEdge,
  signChallengeToken,
  type ShieldSecretEnv,
} from '../../shared/edgeShieldCrypto';
import {
  SILENT_SHIELD_DIFFICULTY_ELEVATED,
  SILENT_SHIELD_DIFFICULTY_NORMAL,
  SILENT_SHIELD_TTL_MS,
} from '../../shared/silentShieldContract';

interface PagesContext {
  request: Request;
  env: ShieldSecretEnv;
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  const origin = request.headers.get('Origin');
  if (!isAllowedOrigin(origin, request.url) || isCrossSiteFetch(request)) {
    return jsonNoStore({ ok: false, error: 'forbidden_origin' }, 403);
  }

  const clientIp = request.headers.get('CF-Connecting-IP') || '0.0.0.0';
  const reqCount = await incrementWindowCounter('challenge_ip', clientIp, 600);
  if (reqCount > 40) {
    return jsonNoStore({ ok: false, error: 'rate_limit_exceeded' }, 429);
  }

  const orderBurst = await getWindowCounter('orders_verified_ip', clientIp, 600);
  const difficulty =
    reqCount >= 6 || orderBurst >= 3
      ? SILENT_SHIELD_DIFFICULTY_ELEVATED
      : SILENT_SHIELD_DIFFICULTY_NORMAL;

  const now = Date.now();
  const expiresAt = now + SILENT_SHIELD_TTL_MS;
  const ipTag = (await sha256HexEdge(`ip:${clientIp}`)).slice(0, 12);

  const challengeToken = await signChallengeToken(env, {
    v: 1,
    n: crypto.randomUUID(),
    iat: now,
    exp: expiresAt,
    d: difficulty,
    ipTag,
  });

  if (!challengeToken) {
    return jsonNoStore({ ok: false, error: 'shield_not_configured' }, 503);
  }

  return jsonNoStore({
    ok: true,
    challengeToken,
    difficulty,
    expiresAt,
  });
}
