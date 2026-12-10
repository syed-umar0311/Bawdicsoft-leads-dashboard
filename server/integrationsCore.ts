import type { ServerEnv } from './leadsCore.js';

export interface IntegrationEnv extends ServerEnv {
  EMAIL_HUNTER_URL?: string;
  EMAIL_HUNTER_EMAIL?: string;
  EMAIL_HUNTER_PASSWORD?: string;
  LEADS_FINDER_URL?: string;
  HASHFOR_BACKEND_URL?: string;
  HASHFOR_API_SECRET?: string;
}

export interface ProxyRequest {
  method: string;
  subpath: string;
  search: string;
  headers: Record<string, string | undefined>;
  body?: Uint8Array | null;
}

export interface ProxyResponse {
  status: number;
  headers: Record<string, string>;
  body: Uint8Array;
}

const DEFAULT_HUNTER_URL = 'http://127.0.0.1:8010';
const DEFAULT_FINDER_URL = 'http://127.0.0.1:7860';
const DEFAULT_HASHFOR_URL = 'http://127.0.0.1:3001';
const DEFAULT_INBOUND_ORIGIN = 'https://bawdicsoft-sales-agent.onrender.com';

const normBase = (raw: string | undefined, fallback: string) =>
  (raw?.trim() || fallback).replace(/\/+$/, '');

function jsonProxyResponse(status: number, payload: unknown): ProxyResponse {
  return {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: Buffer.from(JSON.stringify(payload), 'utf8'),
  };
}

// ---------------------------------------------------------------------------
// Email Hunter JWT session cache (server-side auto-auth, rate-limit safe)
// ---------------------------------------------------------------------------

interface CachedToken {
  key: string;
  token: string;
  expiresAt: number;
  email: string;
  obtainedAt: number;
}

let cachedHunterToken: CachedToken | null = null;
let inFlightLogin: Promise<string | null> | null = null;

function hunterCredsKey(url: string, email: string): string {
  return `${url}::${email.trim().toLowerCase()}`;
}

export function clearHunterTokenCache(): void {
  cachedHunterToken = null;
}

export async function loginEmailHunter(
  url: string,
  email: string,
  password: string
): Promise<{ token: string; expiresIn: number }> {
  const res = await fetch(`${url}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ email, password }),
    signal: AbortSignal.timeout(15_000),
  });
  const text = await res.text();
  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = JSON.parse(text) as Record<string, unknown>;
  } catch {
    // non-JSON
  }
  if (!res.ok || typeof parsed?.access_token !== 'string') {
    const errObj = parsed?.error as { message?: string } | undefined;
    const msg =
      errObj?.message ||
      (typeof parsed?.detail === 'string' ? parsed.detail : null) ||
      `Email Hunter login failed (${res.status})`;
    throw new Error(msg);
  }
  const expiresIn = typeof parsed.expires_in === 'number' ? parsed.expires_in : 3600;
  cachedHunterToken = {
    key: hunterCredsKey(url, email),
    token: parsed.access_token,
    expiresAt: Date.now() + Math.max(60, expiresIn - 120) * 1000,
    email,
    obtainedAt: Date.now(),
  };
  return { token: parsed.access_token, expiresIn };
}

async function getAutoHunterToken(env: IntegrationEnv, forceRefresh = false): Promise<string | null> {
  const url = normBase(env.EMAIL_HUNTER_URL, DEFAULT_HUNTER_URL);
  const email = env.EMAIL_HUNTER_EMAIL?.trim();
  const password = env.EMAIL_HUNTER_PASSWORD;
  if (!email || !password) return null;

  const key = hunterCredsKey(url, email);
  if (
    !forceRefresh &&
    cachedHunterToken &&
    cachedHunterToken.key === key &&
    Date.now() < cachedHunterToken.expiresAt
  ) {
    return cachedHunterToken.token;
  }

  // Respect Email Hunter's 5/min login rate limit when refreshing after a 401.
  if (
    forceRefresh &&
    cachedHunterToken &&
    cachedHunterToken.key === key &&
    Date.now() - cachedHunterToken.obtainedAt < 5000
  ) {
    return cachedHunterToken.token;
  }

  if (!inFlightLogin) {
    inFlightLogin = loginEmailHunter(url, email, password)
      .then((r) => r.token)
      .catch(() => null)
      .finally(() => {
        inFlightLogin = null;
      });
  }
  return inFlightLogin;
}

// ---------------------------------------------------------------------------
// Generic upstream forwarder (handles JSON, multipart FormData, CSV/XLSX/HTML)
// ---------------------------------------------------------------------------

async function forwardRequest(
  targetUrl: string,
  req: ProxyRequest,
  extraHeaders: Record<string, string> = {},
  timeoutMs = 60_000
): Promise<ProxyResponse> {
  const headers = new Headers();
  const contentType = req.headers['content-type'];
  const accept = req.headers['accept'];
  if (contentType) headers.set('Content-Type', contentType);
  if (accept) headers.set('Accept', accept);

  for (const [k, v] of Object.entries(extraHeaders)) {
    if (v) headers.set(k, v);
  }

  const hasBody = req.method !== 'GET' && req.method !== 'HEAD' && req.body && req.body.byteLength > 0;
  const bodyBuf = hasBody ? Buffer.from(req.body!) : undefined;
  if (bodyBuf) {
    headers.set('Content-Length', String(bodyBuf.byteLength));
  }

  let upstream: Response;
  try {
    upstream = await fetch(targetUrl, {
      method: req.method,
      headers,
      body: bodyBuf,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Upstream connection failed.';
    return jsonProxyResponse(502, {
      error: `Service unreachable at ${new URL(targetUrl).origin}: ${msg}`,
    });
  }

  const arrayBuf = await upstream.arrayBuffer();
  const outHeaders: Record<string, string> = {};
  const upstreamCt = upstream.headers.get('content-type');
  const upstreamCd = upstream.headers.get('content-disposition');
  const retryAfter = upstream.headers.get('retry-after');
  if (upstreamCt) outHeaders['Content-Type'] = upstreamCt;
  if (upstreamCd) outHeaders['Content-Disposition'] = upstreamCd;
  if (retryAfter) outHeaders['Retry-After'] = retryAfter;

  return {
    status: upstream.status,
    headers: outHeaders,
    body: Buffer.from(arrayBuf),
  };
}

// ---------------------------------------------------------------------------
// Service proxies
// ---------------------------------------------------------------------------

export async function proxyEmailHunter(
  req: ProxyRequest,
  env: IntegrationEnv
): Promise<ProxyResponse> {
  const base = normBase(env.EMAIL_HUNTER_URL, DEFAULT_HUNTER_URL);
  const cleanSubpath = req.subpath.startsWith('/') ? req.subpath : `/${req.subpath}`;

  // Dedicated auth-status inspection endpoint for the dashboard UI
  if (cleanSubpath === '/auth/status' && req.method === 'GET') {
    const hasAutoCreds = Boolean(env.EMAIL_HUNTER_EMAIL?.trim() && env.EMAIL_HUNTER_PASSWORD);
    const browserAuth = req.headers['authorization'];
    let token = browserAuth?.startsWith('Bearer ') ? browserAuth.slice(7).trim() : null;
    if (!token && hasAutoCreds) {
      token = await getAutoHunterToken(env);
    }
    return jsonProxyResponse(200, {
      authenticated: Boolean(token),
      authMode: browserAuth ? 'manual' : hasAutoCreds ? 'auto' : 'none',
      email: cachedHunterToken?.email || env.EMAIL_HUNTER_EMAIL || null,
    });
  }

  // Handle explicit login requests from UI and sync server cache if needed
  if (cleanSubpath === '/auth/login' && req.method === 'POST') {
    const res = await forwardRequest(`${base}/api/v1/auth/login`, req, {}, 20_000);
    if (res.status === 200) {
      try {
        const parsed = JSON.parse(Buffer.from(res.body).toString('utf8')) as {
          access_token?: string;
          expires_in?: number;
        };
        const reqBody = req.body
          ? (JSON.parse(Buffer.from(req.body).toString('utf8')) as { email?: string })
          : {};
        if (parsed.access_token && reqBody.email) {
          cachedHunterToken = {
            key: hunterCredsKey(base, reqBody.email),
            token: parsed.access_token,
            expiresAt: Date.now() + Math.max(60, (parsed.expires_in ?? 3600) - 120) * 1000,
            email: reqBody.email,
            obtainedAt: Date.now(),
          };
        }
      } catch {
        // ignore parse issues
      }
    }
    return res;
  }

  const target = `${base}/api/v1${cleanSubpath}${req.search}`;
  const isHealth = cleanSubpath === '/health';
  const browserAuth = req.headers['authorization'];

  if (isHealth) {
    return forwardRequest(target, req, {}, 10_000);
  }

  let authHeader = browserAuth;
  let usedAuto = false;
  if (!authHeader) {
    const token = await getAutoHunterToken(env);
    if (token) {
      authHeader = `Bearer ${token}`;
      usedAuto = true;
    }
  }

  const timeout = cleanSubpath.startsWith('/bulk/search') ? 120_000 : 45_000;
  let res = await forwardRequest(
    target,
    req,
    authHeader ? { Authorization: authHeader } : {},
    timeout
  );

  if (res.status === 401 && usedAuto) {
    const refreshed = await getAutoHunterToken(env, true);
    if (refreshed) {
      res = await forwardRequest(target, req, { Authorization: `Bearer ${refreshed}` }, timeout);
    }
  }

  return res;
}

export async function proxyLeadsFinder(
  req: ProxyRequest,
  env: IntegrationEnv
): Promise<ProxyResponse> {
  const base = normBase(env.LEADS_FINDER_URL, DEFAULT_FINDER_URL);
  const cleanSubpath = req.subpath.startsWith('/') ? req.subpath : `/${req.subpath}`;
  const target = `${base}/api${cleanSubpath}${req.search}`;
  return forwardRequest(target, req, {}, 45_000);
}

export async function proxyCampaigns(
  req: ProxyRequest,
  env: IntegrationEnv
): Promise<ProxyResponse> {
  const base = normBase(env.HASHFOR_BACKEND_URL, DEFAULT_HASHFOR_URL);
  const cleanSubpath = req.subpath.startsWith('/') ? req.subpath : `/${req.subpath}`;
  const target =
    cleanSubpath === '/healthz'
      ? `${base}/healthz${req.search}`
      : `${base}/api${cleanSubpath}${req.search}`;
  const extra: Record<string, string> = {};
  if (env.HASHFOR_API_SECRET?.trim()) {
    extra['x-api-key'] = env.HASHFOR_API_SECRET.trim();
  }
  const timeout = cleanSubpath.startsWith('/templates/') ? 60_000 : 45_000;
  return forwardRequest(target, req, extra, timeout);
}

// ---------------------------------------------------------------------------
// Unified Integrations Health & Status
// ---------------------------------------------------------------------------

async function fetchJsonSafe(
  url: string,
  headers: Record<string, string> = {},
  timeoutMs = 3500
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> | null; error?: string }> {
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json', ...headers },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await res.text();
    let data: Record<string, unknown> | null = null;
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      // ignore non-json
    }
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: err instanceof Error ? err.message : 'Connection failed',
    };
  }
}

export async function getIntegrationsStatus(
  env: IntegrationEnv,
  browserHunterAuth?: string
): Promise<ProxyResponse> {
  const hunterBase = normBase(env.EMAIL_HUNTER_URL, DEFAULT_HUNTER_URL);
  const finderBase = normBase(env.LEADS_FINDER_URL, DEFAULT_FINDER_URL);
  const hashforBase = normBase(env.HASHFOR_BACKEND_URL, DEFAULT_HASHFOR_URL);
  const inboundOrigin = normBase(env.LEADS_API_ORIGIN, DEFAULT_INBOUND_ORIGIN);

  const hashforHeaders: Record<string, string> = {};
  if (env.HASHFOR_API_SECRET?.trim()) {
    hashforHeaders['x-api-key'] = env.HASHFOR_API_SECRET.trim();
  }

  const [hunterHealth, finderHealth, finderJobsRes, hashforOverview] = await Promise.all([
    fetchJsonSafe(`${hunterBase}/api/v1/health`),
    fetchJsonSafe(`${finderBase}/api/health`),
    fetch(`${finderBase}/api/jobs`, { signal: AbortSignal.timeout(3500) })
      .then(async (r) => (r.ok ? ((await r.json()) as Array<{ status?: string }>) : []))
      .catch(() => [] as Array<{ status?: string }>),
    fetchJsonSafe(`${hashforBase}/api/overview`, hashforHeaders),
  ]);

  const hasAutoHunter = Boolean(env.EMAIL_HUNTER_EMAIL?.trim() && env.EMAIL_HUNTER_PASSWORD);
  let hunterAuthed = Boolean(browserHunterAuth?.startsWith('Bearer '));
  if (!hunterAuthed && hunterHealth.ok && hasAutoHunter) {
    const token = await getAutoHunterToken(env);
    hunterAuthed = Boolean(token);
  }

  const activeScrapeRuns = Array.isArray(finderJobsRes)
    ? finderJobsRes.filter((j) => j.status === 'pending' || j.status === 'running').length
    : 0;

  const campaignRun = (hashforOverview.data?.run as { running?: boolean } | undefined) ?? undefined;

  return jsonProxyResponse(200, {
    inbound: {
      configured: Boolean(env.LEADS_API_TOKEN),
      origin: inboundOrigin,
      mongoConfigured: Boolean(env.MONGODB_URI),
      adminKeyRequired: Boolean(env.ADMIN_KEY),
    },
    leadsFinder: {
      ok: finderHealth.ok && finderHealth.data?.status === 'ok',
      url: finderBase,
      activeRuns: activeScrapeRuns,
      error: finderHealth.ok ? undefined : finderHealth.error || `HTTP ${finderHealth.status}`,
    },
    emailHunter: {
      ok: hunterHealth.ok && hunterHealth.data?.status === 'ok',
      db: String(hunterHealth.data?.db || 'unknown'),
      redis: String(hunterHealth.data?.redis || 'unknown'),
      version: String(hunterHealth.data?.version || ''),
      url: hunterBase,
      authenticated: hunterAuthed,
      authMode: browserHunterAuth ? 'manual' : hasAutoHunter ? 'auto' : 'none',
      userEmail: cachedHunterToken?.email || env.EMAIL_HUNTER_EMAIL || null,
      error: hunterHealth.ok ? undefined : hunterHealth.error || `HTTP ${hunterHealth.status}`,
    },
    campaigns: {
      ok: hashforOverview.ok,
      url: hashforBase,
      running: Boolean(campaignRun?.running),
      sender:
        typeof hashforOverview.data?.sender === 'string' ? hashforOverview.data.sender : undefined,
      error: hashforOverview.ok
        ? undefined
        : hashforOverview.error ||
          (typeof hashforOverview.data?.error === 'string'
            ? hashforOverview.data.error
            : `HTTP ${hashforOverview.status}`),
    },
  });
}
