import { handleDeleteLead } from '../../../server/leadsCore.js';

// Vercel function: DELETE /api/admin/leads/:id?tenant_id=...
// Deletes a lead and all of its associated data from MongoDB.
export async function DELETE(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const id = decodeURIComponent(url.pathname.split('/').filter(Boolean).pop() || '');
  const { status, body } = await handleDeleteLead(
    id,
    url.searchParams.get('tenant_id'),
    request.headers.get('x-admin-key'),
    process.env
  );
  return Response.json(body, { status });
}
