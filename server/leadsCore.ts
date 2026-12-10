import dns from 'node:dns';
import { MongoClient, ObjectId } from 'mongodb';

/**
 * Server-side logic shared by the Vite dev/preview server (server/leadsAdmin.ts)
 * and the Vercel serverless functions (api/).
 *
 * Environment variables (server-side only, never VITE_*):
 *   LEADS_API_ORIGIN     upstream sales-agent API origin
 *   LEADS_API_TOKEN      bearer token for the upstream API
 *   MONGODB_URI          MongoDB connection string (delete endpoint)
 *   MONGODB_DB           database name (default: sales_agent)
 *   MONGODB_DNS_SERVERS  optional comma-separated DNS servers for mongodb+srv lookups
 *   ADMIN_KEY            optional; when set, deleting a lead requires this key
 */
export interface ServerEnv {
  LEADS_API_ORIGIN?: string;
  LEADS_API_TOKEN?: string;
  MONGODB_URI?: string;
  MONGODB_DB?: string;
  MONGODB_DNS_SERVERS?: string;
  ADMIN_KEY?: string;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export interface ApiResult {
  status: number;
  body: unknown;
}

const DEFAULT_ORIGIN = 'https://bawdicsoft-sales-agent.onrender.com';

/* ------------------------------------------------------------------ */
/* GET leads: forwards to the upstream API with the bearer token       */
/* ------------------------------------------------------------------ */

export async function proxyLeads(search: string, env: ServerEnv): Promise<ApiResult> {
  if (!env.LEADS_API_TOKEN) {
    return { status: 500, body: { error: 'LEADS_API_TOKEN is not configured on the server.' } };
  }
  const origin = (env.LEADS_API_ORIGIN || DEFAULT_ORIGIN).replace(/\/+$/, '');
  const upstream = await fetch(`${origin}/api/leads${search}`, {
    headers: { Accept: 'application/json', Authorization: `Bearer ${env.LEADS_API_TOKEN}` },
  });
  const text = await upstream.text();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    body = { error: `Upstream returned a non-JSON response (${upstream.status}).` };
  }
  return { status: upstream.status, body };
}

/* ------------------------------------------------------------------ */
/* DELETE lead: removes a lead and everything linked to it             */
/* ------------------------------------------------------------------ */

let clientPromise: Promise<MongoClient> | null = null;

async function getClient(env: ServerEnv): Promise<MongoClient> {
  if (!env.MONGODB_URI) {
    throw new HttpError(500, 'MONGODB_URI is not configured on the server.');
  }
  if (!clientPromise) {
    if (env.MONGODB_DNS_SERVERS) {
      dns.setServers(env.MONGODB_DNS_SERVERS.split(',').map((s) => s.trim()).filter(Boolean));
    }
    clientPromise = new MongoClient(env.MONGODB_URI).connect().catch((err) => {
      clientPromise = null;
      throw err;
    });
  }
  return clientPromise;
}

export interface DeleteLeadResult {
  lead_id: string;
  deleted: {
    leads: number;
    actions: number;
    jobs: number;
    visitors: number;
    sessions: number;
    messages: number;
  };
}

/**
 * Deletes a lead together with:
 *   actions   (activity log, by lead_id)
 *   jobs      (follow-ups, by lead_id)
 *   visitors  (by lead_id)
 *   sessions  (conversations of those visitors, plus sessions referenced by the
 *              lead's actions/jobs when no other lead uses them)
 *   messages  (of those sessions)
 * in a single transaction.
 */


export async function deleteLeadWithData(
  leadIdRaw: string,
  tenantId: string | null,
  env: ServerEnv
): Promise<DeleteLeadResult> {
  if (!ObjectId.isValid(leadIdRaw) || String(new ObjectId(leadIdRaw)) !== leadIdRaw.toLowerCase()) {
    throw new HttpError(400, 'Invalid lead id.');
  }
  const leadId = new ObjectId(leadIdRaw);
  const client = await getClient(env);
  const db = client.db(env.MONGODB_DB || 'sales_agent');

  const lead = await db.collection('leads').findOne({ _id: leadId });
  if (!lead) throw new HttpError(404, 'Lead not found.');
  if (tenantId && lead.tenant_id !== tenantId) {
    throw new HttpError(403, 'Lead does not belong to this tenant.');
  }
  const leadTenant = lead.tenant_id as string;

  const session = client.startSession();
  try {
    let result!: DeleteLeadResult;
    await session.withTransaction(async () => {
      const opts = { session };

      // Sessions owned by this lead's visitors.
      const visitors = await db
        .collection('visitors')
        .find({ lead_id: leadId }, { ...opts, projection: { visitor_id: 1 } })
        .toArray();
      const visitorIds = visitors.map((v) => v.visitor_id).filter(Boolean);
      const ownSessions = visitorIds.length
        ? await db
            .collection('sessions')
            .find(
              { tenant_id: leadTenant, visitor_id: { $in: visitorIds } },
              { ...opts, projection: { _id: 1 } }
            )
            .toArray()
        : [];
      const sessionIds = new Map<string, ObjectId>(
        ownSessions.map((s) => [String(s._id), s._id as ObjectId])
      );

      // Sessions referenced only by this lead's actions/jobs (e.g. no visitor record).
      const referenced = [
        ...(await db.collection('actions').distinct('session_id', { lead_id: leadId }, opts)),
        ...(await db.collection('jobs').distinct('session_id', { lead_id: leadId }, opts)),
      ].filter((id): id is ObjectId => id instanceof ObjectId && !sessionIds.has(String(id)));

      for (const sid of referenced) {
        const usedByOtherLead =
          (await db
            .collection('actions')
            .countDocuments({ session_id: sid, lead_id: { $ne: leadId } }, { ...opts, limit: 1 })) > 0 ||
          (await db
            .collection('jobs')
            .countDocuments({ session_id: sid, lead_id: { $ne: leadId } }, { ...opts, limit: 1 })) > 0;
        const sess = await db
          .collection('sessions')
          .findOne({ _id: sid }, { ...opts, projection: { visitor_id: 1 } });
        const ownedByOtherVisitor =
          !!sess?.visitor_id &&
          (await db.collection('visitors').countDocuments(
            { tenant_id: leadTenant, visitor_id: sess.visitor_id, lead_id: { $ne: leadId } },
            { ...opts, limit: 1 }
          )) > 0;
        if (!usedByOtherLead && !ownedByOtherVisitor) sessionIds.set(String(sid), sid);
      }

      const sessionIdList = [...sessionIds.values()];
      const messages = sessionIdList.length
        ? await db.collection('messages').deleteMany({ session_id: { $in: sessionIdList } }, opts)
        : { deletedCount: 0 };
      const sessions = sessionIdList.length
        ? await db.collection('sessions').deleteMany({ _id: { $in: sessionIdList } }, opts)
        : { deletedCount: 0 };
      const visitorsDel = await db.collection('visitors').deleteMany({ lead_id: leadId }, opts);
      const actions = await db.collection('actions').deleteMany({ lead_id: leadId }, opts);
      const jobs = await db.collection('jobs').deleteMany({ lead_id: leadId }, opts);
      const leads = await db.collection('leads').deleteOne({ _id: leadId }, opts);

      result = {
        lead_id: leadIdRaw,
        deleted: {
          leads: leads.deletedCount,
          actions: actions.deletedCount,
          jobs: jobs.deletedCount,
          visitors: visitorsDel.deletedCount,
          sessions: sessions.deletedCount,
          messages: messages.deletedCount,
        },
      };
    });
    return result;
  } finally {
    await session.endSession();
  }
}

/** Shared handler for DELETE /api/admin/leads/:id, independent of the hosting framework. */
export async function handleDeleteLead(
  leadId: string,
  tenantId: string | null,
  adminKeyHeader: string | null,
  env: ServerEnv
): Promise<ApiResult> {
  try {
    if (env.ADMIN_KEY && adminKeyHeader !== env.ADMIN_KEY) {
      throw new HttpError(401, 'Admin key is missing or incorrect.');
    }
    const result = await deleteLeadWithData(leadId, tenantId, env);
    return { status: 200, body: result };
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500;
    if (status === 500) console.error('[leads-admin] delete failed:', err);
    const message = err instanceof Error ? err.message : 'Failed to delete lead.';
    return { status, body: { error: message } };
  }
}
