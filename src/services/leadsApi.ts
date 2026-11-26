import type { Lead, LeadsApiResponse } from '../types/leads';

export interface FetchLeadsResult {
  data: LeadsApiResponse;
  fetchedAt: string;
}

export interface LeadsApiConfig {
  endpointUrl?: string;
  signal?: AbortSignal;
}

// Same-origin path served by api/leads.ts on Vercel and by the Vite plugin locally.
const DEFAULT_API_ENDPOINT =
  (import.meta.env.VITE_LEADS_API_URL as string | undefined) || '/api/leads?tenant_id=demo';

const ADMIN_KEY_STORAGE = 'leads-dashboard-admin-key';

/** Admin key remembered for this browser tab (only needed when the server sets ADMIN_KEY). */
export const adminKeyStore = {
  get: (): string => {
    try {
      return sessionStorage.getItem(ADMIN_KEY_STORAGE) || '';
    } catch {
      return '';
    }
  },
  set: (key: string) => {
    try {
      if (key) sessionStorage.setItem(ADMIN_KEY_STORAGE, key);
      else sessionStorage.removeItem(ADMIN_KEY_STORAGE);
    } catch {
      // storage unavailable
    }
  },
};

export class DeleteLeadError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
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
 * Permanently deletes a lead and all of its associated data (conversations,
 * messages, activity, follow-ups, visitors) via the server-side admin endpoint.
 */
export async function deleteLead(
  leadId: string,
  tenantId?: string | null,
  adminKey?: string
): Promise<DeleteLeadResult> {
  const query = tenantId ? `?tenant_id=${encodeURIComponent(tenantId)}` : '';
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (adminKey) headers['X-Admin-Key'] = adminKey;
  const response = await fetch(`/api/admin/leads/${encodeURIComponent(leadId)}${query}`, {
    method: 'DELETE',
    headers,
  });

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // non-JSON response
  }

  if (!response.ok) {
    const message =
      body && typeof body === 'object' && typeof (body as { error?: unknown }).error === 'string'
        ? (body as { error: string }).error
        : `${response.status} ${response.statusText || 'HTTP Error'}`;
    throw new DeleteLeadError(`Failed to delete lead: ${message}`, response.status);
  }

  return body as DeleteLeadResult;
}

/**
 * Validates that an incoming payload matches the expected Leads API contract
 * without stripping or mutating any nested or custom properties.
 */
export function validateLeadsResponse(payload: unknown): LeadsApiResponse {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Invalid API response: expected a JSON object.');
  }

  const record = payload as Record<string, unknown>;

  if (!Array.isArray(record.leads)) {
    throw new Error('Invalid API response: "leads" array is missing.');
  }

  for (let i = 0; i < record.leads.length; i += 1) {
    const item = record.leads[i];
    if (!item || typeof item !== 'object' || typeof (item as Lead)._id !== 'string') {
      throw new Error(`Invalid API response: lead at index ${i} is missing a valid "_id".`);
    }
  }

  const tenantId = typeof record.tenant_id === 'string' ? record.tenant_id : 'unknown';
  const count = typeof record.count === 'number' ? record.count : record.leads.length;

  return {
    tenant_id: tenantId,
    count,
    leads: record.leads as Lead[],
  };
}

/**
 * Fetches inbound leads from the configured API endpoint (VITE_LEADS_API_URL).
 */
export async function fetchInboundLeads(
  config: LeadsApiConfig = {}
): Promise<FetchLeadsResult> {
  const endpoint = config.endpointUrl?.trim() || DEFAULT_API_ENDPOINT?.trim();

  if (!endpoint) {
    throw new Error('Leads API URL is not configured. Set VITE_LEADS_API_URL in your .env file.');
  }

  const response = await fetch(endpoint, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
    },
    signal: config.signal,
  });

  if (!response.ok) {
    throw new Error(
      `Failed to fetch leads (${response.status} ${response.statusText || 'HTTP Error'})`
    );
  }

  const json: unknown = await response.json();

  return {
    data: validateLeadsResponse(json),
    fetchedAt: new Date().toISOString(),
  };
}
