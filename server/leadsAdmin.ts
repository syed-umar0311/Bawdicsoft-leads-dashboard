import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Connect, Plugin } from 'vite';
import { handleDeleteLead, proxyLeads, type ApiResult, type ServerEnv } from './leadsCore.js';

/**
 * Serves the same server-side routes as the Vercel functions in api/, so
 * `npm run dev` and `npm run preview` behave like the deployed site:
 *
 *   GET    /api/leads?tenant_id=...              -> upstream leads API (with bearer token)
 *   DELETE /api/admin/leads/:id?tenant_id=...    -> delete a lead and all its data
 */
export function leadsServerPlugin(env: ServerEnv): Plugin {
  const send = (res: ServerResponse, { status, body }: ApiResult) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(body));
  };

  const middleware: Connect.NextHandleFunction = (req: IncomingMessage, res: ServerResponse, next) => {
    const url = new URL(req.url || '/', 'http://localhost');

    if (url.pathname === '/api/leads' || url.pathname === '/api/leads/') {
      if (req.method !== 'GET') return send(res, { status: 405, body: { error: 'Method not allowed.' } });
      proxyLeads(url.search, env)
        .then((r) => send(res, r))
        .catch((err: unknown) =>
          send(res, { status: 502, body: { error: err instanceof Error ? err.message : 'Upstream request failed.' } })
        );
      return;
    }

    const match = /^\/api\/admin\/leads\/([^/]+)\/?$/.exec(url.pathname);
    if (match) {
      if (req.method !== 'DELETE') return send(res, { status: 405, body: { error: 'Method not allowed.' } });
      const adminKey = req.headers['x-admin-key'];
      handleDeleteLead(
        decodeURIComponent(match[1]),
        url.searchParams.get('tenant_id'),
        typeof adminKey === 'string' ? adminKey : null,
        env
      ).then((r) => send(res, r));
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
