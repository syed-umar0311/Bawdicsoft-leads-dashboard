/**
 * Client for the Google Maps Lead Scraper API (gmaps-lead-scrapper-fast-API on Render).
 *
 *   POST /api/scrape          { query, limit, headless } -> { job_id }
 *   GET  /api/jobs/{job_id}   -> job status, progress message and leads
 *
 * The API allows any origin (CORS *), so the browser calls it directly.
 */

const SCRAPER_API_URL = (
  (import.meta.env.VITE_SCRAPER_API_URL as string | undefined) ||
  'https://gmaps-lead-scrapper-fast-api.onrender.com'
).replace(/\/+$/, '');

export type ScrapeJobStatus = 'pending' | 'running' | 'completed' | 'failed' | (string & {});

export interface ScrapedLead {
  name: string;
  category?: string;
  phone?: string;
  /** One or more emails separated by newlines. */
  email?: string;
  website?: string;
  linkedin?: string;
  facebook?: string;
  instagram?: string;
  twitter?: string;
  rating?: string;
  review_count?: string;
  address?: string;
  maps_url?: string;
  [key: string]: unknown;
}

export interface ScrapeJob {
  job_id: string;
  query: string;
  limit: number;
  status: ScrapeJobStatus;
  stage?: string;
  message?: string;
  total_leads?: number;
  emails_found?: number;
  leads?: ScrapedLead[];
  created_at?: string;
  completed_at?: string | null;
}

export class ScraperApiError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${SCRAPER_API_URL}${path}`, {
      ...init,
      headers: { Accept: 'application/json', ...(init?.headers || {}) },
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new ScraperApiError('Could not reach the scraper server. Check your connection and try again.');
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // non-JSON body
  }

  if (!response.ok) {
    const detail =
      body && typeof body === 'object' && 'detail' in body
        ? (body as { detail: unknown }).detail
        : null;
    const message =
      typeof detail === 'string'
        ? detail
        : Array.isArray(detail)
          ? detail.map((d) => (d && typeof d === 'object' && 'msg' in d ? String(d.msg) : String(d))).join('; ')
          : `${response.status} ${response.statusText || 'HTTP Error'}`;
    throw new ScraperApiError(message, response.status);
  }
  return body as T;
}

export function startScrapeJob(query: string, limit: number): Promise<{ job_id: string }> {
  return request('/api/scrape', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, limit, headless: true }),
  });
}

export function getScrapeJob(jobId: string, signal?: AbortSignal): Promise<ScrapeJob> {
  return request(`/api/jobs/${encodeURIComponent(jobId)}`, { signal });
}

/** Treats the scraper's "N/A" placeholders as empty. */
export function cleanValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  const s = String(value).trim();
  return s === 'N/A' ? '' : s;
}

export function leadEmails(lead: ScrapedLead): string[] {
  return cleanValue(lead.email)
    .split(/[\n,;]+/)
    .map((e) => e.trim())
    .filter(Boolean);
}

/* ------------------------------------------------------------------ */
/* CSV export                                                          */
/* ------------------------------------------------------------------ */

const CSV_COLUMNS: Array<{ header: string; value: (lead: ScrapedLead) => string }> = [
  { header: 'Name', value: (l) => cleanValue(l.name) },
  { header: 'Category', value: (l) => cleanValue(l.category) },
  { header: 'Phone', value: (l) => cleanValue(l.phone) },
  { header: 'Email', value: (l) => leadEmails(l).join('; ') },
  { header: 'Website', value: (l) => cleanValue(l.website) },
  { header: 'Rating', value: (l) => cleanValue(l.rating) },
  { header: 'Reviews', value: (l) => cleanValue(l.review_count) },
  { header: 'Address', value: (l) => cleanValue(l.address) },
  { header: 'LinkedIn', value: (l) => cleanValue(l.linkedin) },
  { header: 'Facebook', value: (l) => cleanValue(l.facebook) },
  { header: 'Instagram', value: (l) => cleanValue(l.instagram) },
  { header: 'Twitter', value: (l) => cleanValue(l.twitter) },
  { header: 'Google Maps URL', value: (l) => cleanValue(l.maps_url) },
];

const PHONE_LIKE = /^[+-][\d\s().-]+$/;

function csvCell(raw: string): string {
  let value = raw;
  // Stop spreadsheet apps from running scraped text as a formula (phone numbers stay as-is).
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
  // BOM so Excel opens UTF-8 (accents, non-Latin names) correctly.
  const blob = new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
