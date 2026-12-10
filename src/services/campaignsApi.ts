import type {
  CampaignMode,
  CampaignOverview,
  CampaignRun,
  CampaignSettingsPayload,
  CampaignSettingsUpdate,
  LeadFileDetail,
  LeadFileSummary,
  SentEmailRecord,
  TemplatePreviewResult,
  TemplatesMap,
  TemplateTier,
} from '../types/campaigns';

const API_BASE = '/api/campaigns';

export class CampaignApiError extends Error {
  readonly status: number;

  constructor(message: string, status = 0) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  const h = new Headers(headers);
  let body = rest.body;
  if (json !== undefined) {
    h.set('Content-Type', 'application/json');
    body = JSON.stringify(json);
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...rest, headers: h, body });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new CampaignApiError('Could not reach the Email Campaign Engine.');
  }

  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    const data = (await res.json()) as { error?: string } & T;
    if (!res.ok) throw new CampaignApiError(data?.error || `Request failed (${res.status})`, res.status);
    return data;
  }

  const text = await res.text();
  if (!res.ok) throw new CampaignApiError(text || `Request failed (${res.status})`, res.status);
  return text as unknown as T;
}

export const campaignsApi = {
  healthz: () => request<{ ok: boolean }>('/healthz'),
  overview: () => request<CampaignOverview>('/overview'),
  runStatus: () => request<CampaignRun>('/run'),
  startRun: (payload: {
    file: string;
    mode: CampaignMode;
    test_to?: string;
    limit?: number;
    refresh?: boolean;
  }) => request<CampaignRun>('/run', { method: 'POST', json: payload }),
  stopRun: () => request<CampaignRun>('/run/stop', { method: 'POST' }),

  leadFiles: () => request<LeadFileSummary[]>('/leads'),
  uploadLeadFile: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return request<LeadFileSummary>('/leads', { method: 'POST', body: fd });
  },
  uploadLeadCsvText: (filename: string, csvText: string) => {
    const safe = filename.toLowerCase().endsWith('.csv') ? filename : `${filename}.csv`;
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
    const file = new File([blob], safe, { type: 'text/csv' });
    return campaignsApi.uploadLeadFile(file);
  },
  leadFileDetail: (name: string) => request<LeadFileDetail>(`/leads/${encodeURIComponent(name)}`),
  deleteLeadFile: (name: string) =>
    request<{ ok: boolean }>(`/leads/${encodeURIComponent(name)}`, { method: 'DELETE' }),

  emails: () => request<SentEmailRecord[]>('/emails'),
  emailHtml: (id: number) => request<string>(`/emails/${id}/html`),

  templates: () => request<TemplatesMap>('/templates'),
  saveTemplate: (name: TemplateTier, payload: { subject: string; body: string }) =>
    request<{ ok: boolean }>(`/templates/${name}`, { method: 'PUT', json: payload }),
  previewTemplate: (name: TemplateTier, payload: { subject: string; body: string }) =>
    request<TemplatePreviewResult>(`/templates/${name}/preview`, { method: 'POST', json: payload }),

  settings: () => request<CampaignSettingsPayload>('/settings'),
  saveSettings: (payload: CampaignSettingsUpdate) =>
    request<CampaignSettingsPayload>('/settings', { method: 'POST', json: payload }),
  testMailbox: (payload: { host?: string; port?: string; user?: string; password?: string }) =>
    request<{ ok: boolean; message: string }>('/settings/test-mailbox', {
      method: 'POST',
      json: payload,
    }),
};
