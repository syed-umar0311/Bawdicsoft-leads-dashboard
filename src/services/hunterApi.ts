import type {
  BulkCreateResponse,
  BulkJobDetail,
  BulkJobSummary,
  BulkResultsJson,
  DomainDetail,
  DomainListItem,
  DomainSearchResponse,
  EmailFilters,
  EmailPage,
  FinderResponse,
  HunterApiErrorBody,
  HunterAppSettings,
  HunterAuthStatus,
  HunterHealthResponse,
  HunterJobDetail,
  HunterUser,
  JobStatus,
  Paged,
  TokenResponse,
  Verification,
  VerifyBulkResponse,
} from '../types/hunter';

export type { HunterStats } from '../types/hunter';

const API_BASE = '/api/hunter';
const TOKEN_KEY = 'bawdicsoft.hunter.token';

let manualToken: string | null = (() => {
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
})();

export function getHunterToken(): string | null {
  return manualToken;
}

export function setHunterToken(token: string | null): void {
  manualToken = token;
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

export class HunterApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId?: string;

  constructor(status: number, code: string, message: string, requestId?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

type RequestOptions = Omit<RequestInit, 'body'> & { body?: unknown; auth?: boolean };

async function toError(response: Response): Promise<HunterApiError> {
  let parsed: HunterApiErrorBody | null = null;
  try {
    parsed = (await response.json()) as HunterApiErrorBody;
  } catch {
    // non-JSON
  }
  const msg =
    parsed?.error?.message ||
    parsed?.detail ||
    (parsed && typeof (parsed as Record<string, unknown>).error === 'string'
      ? String((parsed as Record<string, unknown>).error)
      : null) ||
    `Request failed (${response.status}).`;
  return new HunterApiError(
    response.status,
    parsed?.error?.code ?? 'http_error',
    msg,
    parsed?.error?.request_id
  );
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, auth = true, headers, ...rest } = options;
  const finalHeaders = new Headers(headers);
  finalHeaders.set('Accept', 'application/json');
  let payload: BodyInit | undefined;
  if (body instanceof FormData) {
    payload = body;
  } else if (body !== undefined) {
    finalHeaders.set('Content-Type', 'application/json');
    payload = JSON.stringify(body);
  }
  if (auth && manualToken) {
    finalHeaders.set('Authorization', `Bearer ${manualToken}`);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, { ...rest, headers: finalHeaders, body: payload });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new HunterApiError(0, 'network_error', 'Cannot reach the Email Hunter service.');
  }

  if (response.status === 401 && manualToken) {
    setHunterToken(null);
  }
  if (!response.ok) throw await toError(response);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

function queryString(params: object): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

export async function downloadHunterFile(path: string, fallbackName: string): Promise<void> {
  const headers = new Headers();
  if (manualToken) headers.set('Authorization', `Bearer ${manualToken}`);
  const response = await fetch(`${API_BASE}${path}`, { headers });
  if (!response.ok) throw await toError(response);
  const disposition = response.headers.get('Content-Disposition') ?? '';
  const name = /filename="([^"]+)"/.exec(disposition)?.[1] ?? fallbackName;
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const hunterApi = {
  health: () => request<HunterHealthResponse>('/health', { auth: false }),
  authStatus: () => request<HunterAuthStatus>('/auth/status'),
  login: async (email: string, password: string) => {
    const res = await request<TokenResponse>('/auth/login', {
      method: 'POST',
      body: { email, password },
      auth: false,
    });
    setHunterToken(res.access_token);
    return res;
  },
  logout: () => {
    setHunterToken(null);
  },
  me: () => request<HunterUser>('/auth/me'),
  changePassword: (current_password: string, new_password: string) =>
    request<void>('/auth/change-password', {
      method: 'POST',
      body: { current_password, new_password },
    }),
  settings: () => request<HunterAppSettings>('/settings'),
  stats: () => request<import('../types/hunter').HunterStats>('/stats'),

  searchDomain: (domain: string, force = false) =>
    request<DomainSearchResponse>('/domains/search', {
      method: 'POST',
      body: { domain, force },
    }),
  recentDomains: (limit = 25) => request<DomainListItem[]>(`/domains${queryString({ limit })}`),
  domain: (domain: string) => request<DomainDetail>(`/domains/${encodeURIComponent(domain)}`),
  domainEmails: (domain: string, filters: EmailFilters) =>
    request<EmailPage>(`/domains/${encodeURIComponent(domain)}/emails${queryString(filters)}`),
  exportDomainEmails: (domain: string, format: 'csv' | 'xlsx', filters: EmailFilters) =>
    downloadHunterFile(
      `/domains/${encodeURIComponent(domain)}/emails/export${queryString({
        ...filters,
        page: undefined,
        size: undefined,
        format,
      })}`,
      `${domain}-emails.${format}`
    ),
  job: (id: number) => request<HunterJobDetail>(`/jobs/${id}`),

  findEmail: (first_name: string, last_name: string, domain: string) =>
    request<FinderResponse>('/emails/find', {
      method: 'POST',
      body: { first_name, last_name, domain },
    }),

  verify: (email: string) =>
    request<Verification>('/emails/verify', { method: 'POST', body: { email } }),
  verifyBulk: (emails: string[]) =>
    request<VerifyBulkResponse>('/emails/verify/bulk', { method: 'POST', body: { emails } }),

  bulkUpload: (file: File, options: { force?: boolean; column?: string }) => {
    const form = new FormData();
    form.append('file', file);
    if (options.force) form.append('force', 'true');
    if (options.column) form.append('column', options.column);
    return request<BulkCreateResponse>('/bulk/search', { method: 'POST', body: form });
  },
  bulkJobs: (page = 1, size = 20) =>
    request<Paged<BulkJobSummary>>(`/bulk/jobs${queryString({ page, size })}`),
  bulkJob: (id: number, params: { page?: number; size?: number; status?: JobStatus }) =>
    request<BulkJobDetail>(`/bulk/jobs/${id}${queryString(params)}`),
  cancelBulkJob: (id: number) =>
    request<BulkJobSummary>(`/bulk/jobs/${id}/cancel`, { method: 'POST' }),
  bulkResultsJson: (id: number) =>
    request<BulkResultsJson>(`/bulk/jobs/${id}/results?format=json`),
  downloadBulkResults: (id: number, format: 'csv' | 'xlsx' | 'json') =>
    downloadHunterFile(`/bulk/jobs/${id}/results${queryString({ format })}`, `bulk-${id}-results.${format}`),
};
