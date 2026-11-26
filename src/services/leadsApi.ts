import type { Lead, LeadsApiResponse } from '../types/leads';

export interface FetchLeadsResult {
  data: LeadsApiResponse;
  fetchedAt: string;
}

export interface LeadsApiConfig {
  endpointUrl?: string;
  signal?: AbortSignal;
}

const DEFAULT_API_ENDPOINT = import.meta.env.VITE_LEADS_API_URL as string | undefined;


/**
 * Validates that an incoming payload matches the expected Leads API contract
 * without stripping or mutating any nested or custom properties.
 */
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
export async function deleteLead(leadId: string, tenantId?: string | null): Promise<DeleteLeadResult> {
  const query = tenantId ? `?tenant_id=${encodeURIComponent(tenantId)}` : '';
  const response = await fetch(`/admin-api/leads/${encodeURIComponent(leadId)}${query}`, {
    method: 'DELETE',
    headers: { Accept: 'application/json' },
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
    throw new Error(`Failed to delete lead: ${message}`);
  }

  return body as DeleteLeadResult;
}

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
