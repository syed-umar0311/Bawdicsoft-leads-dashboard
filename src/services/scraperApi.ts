/**
 * Client for Email Hunter's Leads Finder API (/api/leads-finder/* -> http://127.0.0.1:7860/api/*).
 *
 *   GET  /health
 *   POST /scrape              { query, locations, limit, skip_seen, require_email, require_phone }
 *   GET  /jobs
 *   GET  /jobs/{job_id}
 *   POST /jobs/{job_id}/stop
 *   GET  /jobs/{job_id}/download?format=csv|xlsx&all=true|false
 */

const SCRAPER_API_BASE = '/api/leads-finder';

export type ScrapeJobStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'stopped'
  | 'failed'
  | (string & {});

export interface ScrapeProgress {
  stage: string;
  last_event?: string;
  businesses: number;
  businesses_target: number;
  searches_done: number;
  searches_total: number;
  sites_total: number;
  sites_done: number;
  emails: number;
}

export interface ScrapedLead {
  name: string;
  category?: string;
  phone?: string;
  phone_source?: string;
  other_phones?: string;
  all_phones?: string;
  phones_count?: number;
  phone_evidence?: string;
  /** Primary best email (plus legacy newline-separated compatibility). */
  email?: string;
  email_kind?: string;
  email_source?: string;
  other_emails?: string;
  all_emails?: string;
  emails?: string[];
  emails_count?: number;
  evidence?: string;
  website?: string;
  website_status?: string;
  domain?: string;
  rating?: string;
  review_count?: string;
  address?: string;
  country?: string;
  branches?: string;
  linkedin?: string;
  facebook?: string;
  instagram?: string;
  twitter?: string;
  youtube?: string;
  tiktok?: string;
  maps_url?: string;
  search_query?: string;
  notes?: string;
  place_id?: string;
  [key: string]: unknown;
}

export interface ScrapeJob {
  job_id: string;
  query: string;
  locations?: string[];
  limit: number;
  status: ScrapeJobStatus;
  stage?: string;
  message?: string;
  total_leads?: number;
  businesses_found?: number;
  require_email?: boolean;
  require_phone?: boolean;
  emails_found?: number;
  emails_total?: number;
  google_blocked?: boolean;
  progress?: ScrapeProgress;
  leads?: ScrapedLead[];
  created_at?: string;
  completed_at?: string | null;
}

export interface StartScrapePayload {
  query: string;
  locations: string[];
  limit: number;
  skip_seen?: boolean;
  require_email?: boolean;
  require_phone?: boolean;
}

export class ScraperApiError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${SCRAPER_API_BASE}${path}`, {
      ...init,
      headers: { Accept: 'application/json', ...(init?.headers || {}) },
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new ScraperApiError('Could not reach the Leads Finder server. Check that it is running.');
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // non-JSON body
  }

  if (!response.ok) {
    const rec = body && typeof body === 'object' ? (body as Record<string, unknown>) : null;
    const detail = rec?.detail ?? rec?.error ?? null;
    const message =
      typeof detail === 'string'
        ? detail
        : Array.isArray(detail)
          ? detail
              .map((d) => (d && typeof d === 'object' && 'msg' in d ? String(d.msg) : String(d)))
              .join('; ')
          : `${response.status} ${response.statusText || 'HTTP Error'}`;
    throw new ScraperApiError(message, response.status);
  }
  return body as T;
}

export function startScrapeJob(payload: StartScrapePayload): Promise<{ job_id: string; status: string; message: string }> {
  return request('/scrape', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, headless: true }),
  });
}

export function listScrapeJobs(signal?: AbortSignal): Promise<ScrapeJob[]> {
  return request('/jobs', { signal });
}

export function getScrapeJob(jobId: string, signal?: AbortSignal): Promise<ScrapeJob> {
  return request(`/jobs/${encodeURIComponent(jobId)}`, { signal });
}

export function stopScrapeJob(jobId: string): Promise<{ job_id: string; stopped: boolean }> {
  return request(`/jobs/${encodeURIComponent(jobId)}/stop`, { method: 'POST' });
}

export async function downloadScrapeExport(
  jobId: string,
  format: 'csv' | 'xlsx',
  all = false
): Promise<void> {
  const qs = new URLSearchParams({ format, all: String(all) });
  const response = await fetch(`${SCRAPER_API_BASE}/jobs/${encodeURIComponent(jobId)}/download?${qs}`);
  if (!response.ok) {
    throw new ScraperApiError(`Download failed (${response.status})`, response.status);
  }
  const disposition = response.headers.get('Content-Disposition') ?? '';
  const match = /filename="?([^"]+)"?/.exec(disposition);
  const name = match?.[1] || `leads-${jobId.slice(0, 8)}${all ? '_all' : ''}.${format}`;
  const url = URL.createObjectURL(await response.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Treats "N/A" placeholders as empty. */
export function cleanValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  const s = String(value).trim();
  return s === 'N/A' ? '' : s;
}

export function leadEmails(lead: ScrapedLead): string[] {
  if (Array.isArray(lead.emails) && lead.emails.length > 0) {
    return lead.emails.map((e) => cleanValue(e)).filter(Boolean);
  }
  const source = cleanValue(lead.all_emails) || cleanValue(lead.email);
  return source
    .split(/[\n,;]+/)
    .map((e) => e.trim())
    .filter(Boolean);
}

export function leadPhones(lead: ScrapedLead): string[] {
  const source = cleanValue(lead.all_phones) || cleanValue(lead.phone);
  return source
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/* ------------------------------------------------------------------ */
/* CSV export                                                          */
/* ------------------------------------------------------------------ */

const CSV_COLUMNS: Array<{ header: string; value: (lead: ScrapedLead) => string }> = [
  { header: 'Name', value: (l) => cleanValue(l.name) },
  { header: 'Category', value: (l) => cleanValue(l.category) },
  { header: 'Country', value: (l) => cleanValue(l.country) },
  { header: 'Phone', value: (l) => leadPhones(l).join('; ') },
  { header: 'Email', value: (l) => leadEmails(l).join('; ') },
  { header: 'Website', value: (l) => cleanValue(l.website) },
  { header: 'Rating', value: (l) => cleanValue(l.rating) },
  { header: 'Reviews', value: (l) => cleanValue(l.review_count) },
  { header: 'Address', value: (l) => cleanValue(l.address) },
  { header: 'LinkedIn', value: (l) => cleanValue(l.linkedin) },
  { header: 'Facebook', value: (l) => cleanValue(l.facebook) },
  { header: 'Instagram', value: (l) => cleanValue(l.instagram) },
  { header: 'Twitter', value: (l) => cleanValue(l.twitter) },
  { header: 'YouTube', value: (l) => cleanValue(l.youtube) },
  { header: 'TikTok', value: (l) => cleanValue(l.tiktok) },
  { header: 'Google Maps URL', value: (l) => cleanValue(l.maps_url) },
];

const PHONE_LIKE = /^[+-][\d\s().-]+$/;

function csvCell(raw: string): string {
  let value = raw;
  if (/^[=@\t\r]/.test(value) || (/^[+-]/.test(value) && !PHONE_LIKE.test(value))) {
    value = `'${value}`;
  }
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function leadsToCsv(leads: ScrapedLead[]): string {
  const lines = [
    CSV_COLUMNS.map((c) => csvCell(c.header)).join(','),
    ...leads.map((lead) => CSV_COLUMNS.map((c) => csvCell(c.value(lead))).join(',')),
  ];
  return lines.join('\r\n');
}

export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
