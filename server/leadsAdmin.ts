import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Connect, Plugin } from 'vite';
import {
  getIntegrationsStatus,
  proxyCampaigns,
  proxyEmailHunter,
  proxyLeadsFinder,
  type IntegrationEnv,
  type ProxyRequest,
  type ProxyResponse,
} from './integrationsCore.js';
import { handleDeleteLead, proxyLeads, type ApiResult } from './leadsCore.js';

const MAX_BODY_BYTES = 10 * 1024 * 1024;

function normalizeHeaders(req: IncomingMessage): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(req.headers)) {
    if (typeof v === 'string') out[k.toLowerCase()] = v;
    else if (Array.isArray(v)) out[k.toLowerCase()] = v.join(', ');
  }
  return out;
}

function readBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function sendProxy(res: ServerResponse, r: ProxyResponse) {
  res.statusCode = r.status;
  for (const [k, v] of Object.entries(r.headers)) {
    res.setHeader(k, v);
  }
  res.end(Buffer.from(r.body));
}

/**
 * Serves the same server-side routes as the Vercel functions in api/, so
 * `npm run dev` and `npm run preview` behave identically to a deployed build:
 *
 *   GET    /api/leads?tenant_id=...              -> upstream inbound leads API
 *   DELETE /api/admin/leads/:id?tenant_id=...    -> delete a lead and all its data
 *   GET    /api/integrations/status              -> unified service health check
 *   ALL    /api/hunter/*                         -> Email Hunter API (/api/v1/*)
 *   ALL    /api/leads-finder/*                   -> Leads Finder API (/api/*)
 *   ALL    /api/campaigns/*                      -> Hashfor Email Sender API (/api/*)
 */
export function leadsServerPlugin(env: IntegrationEnv): Plugin {
  const send = (res: ServerResponse, { status, body }: ApiResult) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(body));
  };

  const handleProxy = (
    req: IncomingMessage,
    res: ServerResponse,
    subpath: string,
    search: string,
    fn: (proxyReq: ProxyRequest, e: IntegrationEnv) => Promise<ProxyResponse>
  ) => {
    const method = (req.method || 'GET').toUpperCase();
    const headers = normalizeHeaders(req);
    const bodyPromise = method === 'GET' || method === 'HEAD' ? Promise.resolve(null) : readBody(req);

    bodyPromise
      .then((body) => fn({ method, subpath, search, headers, body }, env))
      .then((r) => sendProxy(res, r))
      .catch((err: unknown) => {
        if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
          send(res, { status: 413, body: { error: 'Upload exceeds 10 MB limit.' } });
          return;
        }
        send(res, {
          status: 502,
          body: { error: err instanceof Error ? err.message : 'Upstream proxy failed.' },
        });
      });
  };

  const middleware: Connect.NextHandleFunction = (req: IncomingMessage, res: ServerResponse, next) => {
    const url = new URL(req.url || '/', 'http://localhost');
    const path = url.pathname;

    if (path === '/api/leads' || path === '/api/leads/') {
      if (req.method !== 'GET') return send(res, { status: 405, body: { error: 'Method not allowed.' } });
      proxyLeads(url.search, env)
        .then((r) => send(res, r))
        .catch((err: unknown) =>
          send(res, { status: 502, body: { error: err instanceof Error ? err.message : 'Upstream request failed.' } })
        );
      return;
    }

    const deleteMatch = /^\/api\/admin\/leads\/([^/]+)\/?$/.exec(path);
    if (deleteMatch) {
      if (req.method !== 'DELETE') return send(res, { status: 405, body: { error: 'Method not allowed.' } });
      const adminKey = req.headers['x-admin-key'];
      handleDeleteLead(
        decodeURIComponent(deleteMatch[1]),
        url.searchParams.get('tenant_id'),
        typeof adminKey === 'string' ? adminKey : null,
        env
      ).then((r) => send(res, r));
      return;
    }

    if (path === '/api/integrations/status' || path === '/api/integrations/status/') {
      if (req.method !== 'GET') return send(res, { status: 405, body: { error: 'Method not allowed.' } });
      const auth = typeof req.headers.authorization === 'string' ? req.headers.authorization : undefined;
      getIntegrationsStatus(env, auth)
        .then((r) => sendProxy(res, r))
        .catch((err: unknown) =>
          send(res, { status: 502, body: { error: err instanceof Error ? err.message : 'Status check failed.' } })
        );
      return;
    }

    if (path.startsWith('/api/hunter/')) {
      handleProxy(req, res, path.slice('/api/hunter'.length), url.search, proxyEmailHunter);
      return;
    }

    if (path.startsWith('/api/leads-finder/')) {
      handleProxy(req, res, path.slice('/api/leads-finder'.length), url.search, proxyLeadsFinder);
      return;
    }

    if (path.startsWith('/api/campaigns/')) {
      handleProxy(req, res, path.slice('/api/campaigns'.length), url.search, proxyCampaigns);
      return;
    }

    next();
  };

  return {
    name: 'leads-server',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}
