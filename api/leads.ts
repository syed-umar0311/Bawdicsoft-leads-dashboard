import { proxyLeads } from '../server/leadsCore.js';

// Vercel function: GET /api/leads?tenant_id=...
// Forwards to the upstream sales-agent API with the server-side bearer token.
export async function GET(request: Request): Promise<Response> {
  try {
    const { status, body } = await proxyLeads(new URL(request.url).search, process.env);
    return Response.json(body, { status });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Upstream request failed.' },
      { status: 502 }
    );
  }
}
