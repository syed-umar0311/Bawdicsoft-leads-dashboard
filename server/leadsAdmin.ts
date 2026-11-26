import dns from 'node:dns';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { MongoClient, ObjectId, type Db } from 'mongodb';
import type { Connect, Plugin } from 'vite';

/**
 * Server-side admin endpoint, mounted on the Vite dev/preview server:
 *
 *   DELETE /admin-api/leads/:id?tenant_id=<tenant>
 *
 * Deletes a lead together with everything linked to it:
 *   leads     -> the lead itself
 *   actions   -> activity log         (lead_id)
 *   jobs      -> follow-ups           (lead_id)
 *   visitors  -> chat visitors        (lead_id)
 *   sessions  -> conversations        (visitor_id of those visitors, plus
 *                                      session_id referenced by the lead's
 *                                      actions/jobs if no other lead uses it)
 *   messages  -> conversation messages (session_id)
 *
 * Runs in a single transaction, so either everything is removed or nothing is.
 */

export interface LeadsAdminOptions {
  mongoUri?: string;
  dbName?: string;
  /** Comma-separated DNS servers, for machines whose resolver can't do SRV lookups. */
  dnsServers?: string;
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

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const ROUTE = /^\/admin-api\/leads\/([^/?#]+)\/?(?:\?.*)?$/;

export function leadsAdminPlugin(options: LeadsAdminOptions): Plugin {
  let clientPromise: Promise<MongoClient> | null = null;

  const getDb = async (): Promise<Db> => {
    if (!options.mongoUri) {
      throw new HttpError(500, 'MONGODB_URI is not configured on the server.');
    }
    if (!clientPromise) {
      if (options.dnsServers) {
        dns.setServers(options.dnsServers.split(',').map((s) => s.trim()).filter(Boolean));
      }
      clientPromise = new MongoClient(options.mongoUri).connect().catch((err) => {
        clientPromise = null;
        throw err;
      });
    }
    const client = await clientPromise;
    return client.db(options.dbName || 'sales_agent');
  };

  const deleteLead = async (leadIdRaw: string, tenantId: string | null): Promise<DeleteLeadResult> => {
    if (!ObjectId.isValid(leadIdRaw) || String(new ObjectId(leadIdRaw)) !== leadIdRaw.toLowerCase()) {
      throw new HttpError(400, 'Invalid lead id.');
    }
    const leadId = new ObjectId(leadIdRaw);
    const db = await getDb();
    const client = await clientPromise!;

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
              .find({ tenant_id: leadTenant, visitor_id: { $in: visitorIds } }, { ...opts, projection: { _id: 1 } })
              .toArray()
          : [];
        const sessionIds = new Map<string, ObjectId>(ownSessions.map((s) => [String(s._id), s._id as ObjectId]));

        // Sessions referenced only by this lead's actions/jobs (e.g. no visitor record).
        const referenced = [
          ...(await db.collection('actions').distinct('session_id', { lead_id: leadId }, opts)),
          ...(await db.collection('jobs').distinct('session_id', { lead_id: leadId }, opts)),
        ].filter((id): id is ObjectId => id instanceof ObjectId && !sessionIds.has(String(id)));

        for (const sid of referenced) {
          const usedByOtherLead =
            (await db.collection('actions').countDocuments({ session_id: sid, lead_id: { $ne: leadId } }, { ...opts, limit: 1 })) > 0 ||
            (await db.collection('jobs').countDocuments({ session_id: sid, lead_id: { $ne: leadId } }, { ...opts, limit: 1 })) > 0;
          const sess = await db.collection('sessions').findOne({ _id: sid }, { ...opts, projection: { visitor_id: 1 } });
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
  };

  const sendJson = (res: ServerResponse, status: number, body: unknown) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(body));
  };

  const middleware: Connect.NextHandleFunction = (req: IncomingMessage, res: ServerResponse, next) => {
    const match = req.url ? ROUTE.exec(req.url) : null;
    if (!match) return next();
    if (req.method !== 'DELETE') {
      res.setHeader('Allow', 'DELETE');
      return sendJson(res, 405, { error: 'Method not allowed.' });
    }
    const tenantId = new URL(req.url!, 'http://localhost').searchParams.get('tenant_id');
    deleteLead(decodeURIComponent(match[1]), tenantId)
      .then((result) => sendJson(res, 200, result))
      .catch((err: unknown) => {
        const status = err instanceof HttpError ? err.status : 500;
        const message = err instanceof Error ? err.message : 'Failed to delete lead.';
        if (status === 500) console.error('[leads-admin] delete failed:', err);
        sendJson(res, status, { error: message });
      });
  };

  return {
    name: 'leads-admin',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}
