import type { CampaignLeadExportRow, IntegrationsStatus } from '../types/integrations';
import { getHunterToken } from './hunterApi';

export async function fetchIntegrationsStatus(signal?: AbortSignal): Promise<IntegrationsStatus> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  const token = getHunterToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch('/api/integrations/status', { headers, signal });
  if (!res.ok) {
    throw new Error(`Failed to load integration status (${res.status})`);
  }
  return (await res.json()) as IntegrationsStatus;
}

const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'yahoo.co.uk',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'msn.com',
  'icloud.com',
  'me.com',
  'aol.com',
  'proton.me',
  'protonmail.com',
  'yandex.com',
  'zoho.com',
  'gmx.com',
  'mail.com',
]);

export function domainFromEmail(email: string | null | undefined): string | null {
  if (!email) return null;
  const parts = email.trim().toLowerCase().split('@');
  if (parts.length !== 2 || !parts[1].includes('.')) return null;
  if (FREE_EMAIL_DOMAINS.has(parts[1])) return null;
  return parts[1];
}

export function domainFromUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  try {
    const withProto = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    const host = new URL(withProto).hostname.toLowerCase().replace(/^www\./, '');
    return host.includes('.') ? host : null;
  } catch {
    return null;
  }
}

function escapeCsvField(raw: string): string {
  const value = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/**
 * Produces a clean CSV compatible with Hashfor Email Sender's parseLeads()
 * (business_name, email, website, category, city, contact_name, phone).
 */
export function buildCampaignCsv(rows: CampaignLeadExportRow[]): string {
  const headers = ['business_name', 'email', 'website', 'category', 'city', 'contact_name', 'phone'];
  const lines = [headers.join(',')];
  for (const r of rows) {
    if (!r.email || !r.website) continue;
    lines.push(
      [
        r.business_name || '',
        r.email,
        r.website,
        r.category || '',
        r.city || '',
        r.contact_name || '',
        r.phone || '',
      ]
        .map((v) => escapeCsvField(String(v)))
        .join(',')
    );
  }
  return lines.join('\r\n');
}
