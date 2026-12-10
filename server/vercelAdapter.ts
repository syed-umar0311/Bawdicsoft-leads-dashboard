import type { IntegrationEnv, ProxyRequest, ProxyResponse } from './integrationsCore.js';

export async function toProxyRequest(request: Request, prefix: string): Promise<ProxyRequest> {
  const url = new URL(request.url);
  const subpath = url.pathname.startsWith(prefix) ? url.pathname.slice(prefix.length) : url.pathname;
  const headers: Record<string, string | undefined> = {};
  request.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });
  const method = request.method.toUpperCase();
  const body =
    method === 'GET' || method === 'HEAD' ? null : new Uint8Array(await request.arrayBuffer());
  return {
    method,
    subpath: subpath || '/',
    search: url.search,
    headers,
    body,
  };
}

export function fromProxyResponse(res: ProxyResponse): Response {
  const buf = Buffer.from(res.body);
  return new Response(buf, {
    status: res.status,
    headers: res.headers,
  });
}

export function createWebProxyHandlers(
  prefix: string,
  fn: (req: ProxyRequest, env: IntegrationEnv) => Promise<ProxyResponse>
) {
  const run = async (request: Request): Promise<Response> => {
    const proxyReq = await toProxyRequest(request, prefix);
    const res = await fn(proxyReq, process.env as IntegrationEnv);
    return fromProxyResponse(res);
  };
  return {
    GET: run,
    POST: run,
    PUT: run,
    PATCH: run,
    DELETE: run,
  };
}
