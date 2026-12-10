export interface HunterApiErrorBody {
  error?: {
    code?: string;
    message?: string;
    request_id?: string;
    details?: { loc: string[]; msg: string }[];
  };
  detail?: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: 'bearer';
  expires_in: number;
}

export interface HunterUser {
  id: number;
  email: string;
}

export interface HunterAuthStatus {
  authenticated: boolean;
  authMode: 'auto' | 'manual' | 'none';
  email: string | null;
}

export interface HunterHealthResponse {
  status: 'ok' | 'degraded';
  db: 'ok' | 'error';
  redis: 'ok' | 'error';
  version: string;
}

export interface HunterAppSettings {
  account: { email: string };
  crawler: Record<string, string | number | boolean>;
}

export type JobStatus = 'queued' | 'running' | 'completed' | 'partial' | 'failed' | 'cancelled';
export type DomainStatus = 'pending' | 'scanning' | 'scanned' | 'failed' | 'blocked';
export type EmailType = 'general' | 'sales' | 'support' | 'marketing' | 'hr' | 'other' | 'unknown';
export type DiscoveryMethod =
  | 'mailto'
  | 'page_text'
  | 'obfuscated'
  | 'sitemap_page'
  | 'document'
  | 'subdomain_page'
  | 'pattern_predicted';
export type VerificationStatus =
  | 'valid_format'
  | 'mail_capable_domain'
  | 'invalid_format'
  | 'no_mx_records'
  | 'disposable'
  | 'role_based'
  | 'unknown'
  | 'uncertain';
export type CheckStatus = 'pass' | 'fail' | 'unknown' | 'skipped';

export interface DomainSearchResponse {
  job_id: number;
  domain: string;
  status: JobStatus;
  reused: boolean;
}

export interface EmailSource {
  source_url: string;
  discovery_method: DiscoveryMethod;
  context_snippet: string | null;
  found_at: string;
}

export interface EmailItem {
  id: number;
  email_address: string;
  domain: string;
  email_type: EmailType;
  discovery_method: DiscoveryMethod;
  source_url: string | null;
  is_predicted: boolean;
  confidence_score: number;
  verification_status: VerificationStatus;
  discovered_at: string;
  updated_at: string;
  sources: EmailSource[];
  evidence: Record<string, unknown> | null;
}

export interface EmailPage {
  items: EmailItem[];
  total: number;
  page: number;
  size: number;
}

export interface JobSummary {
  id: number;
  job_status: JobStatus;
  pages_crawled: number;
  emails_found: number;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  error_message: string | null;
}

export interface DomainDetail {
  domain: string;
  status: DomainStatus;
  last_scanned_at: string | null;
  created_at: string;
  company: { id: number; name: string | null; website_url: string | null };
  email_count: number;
  discovered_count: number;
  predicted_count: number;
  emails_by_type: Record<string, number>;
  latest_job: JobSummary | null;
  email_format: {
    pattern: string;
    confidence: number;
    evidence_count: number;
    sufficient: boolean;
  } | null;
}

export interface DomainListItem {
  domain: string;
  company_name: string | null;
  status: DomainStatus;
  last_scanned_at: string | null;
  created_at: string;
  email_count: number;
}

export interface HunterJobDetail {
  id: number;
  domain: string;
  status: JobStatus;
  attempts: number;
  pages_crawled: number;
  emails_found: number;
  bulk_job_id: number | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  error_message: string | null;
  events: { level: string; message: string; created_at: string }[];
}

export interface EmailFilters {
  type?: EmailType;
  method?: DiscoveryMethod;
  predicted?: boolean;
  q?: string;
  page?: number;
  size?: number;
}

export type FinderClassification = 'publicly_discovered' | 'pattern_predicted' | 'unknown';

export interface FinderResult {
  email: string | null;
  classification: FinderClassification;
  confidence: number;
  sources: {
    source_url: string;
    discovery_method: string;
    context_snippet: string | null;
    found_at: string;
  }[];
  evidence: Record<string, unknown>;
}

export interface FinderResponse {
  status: 'completed' | 'scanning';
  job_id: number | null;
  domain: string;
  query: Record<string, string>;
  results: FinderResult[];
  person: {
    full_name: string;
    designation: string | null;
    department: string | null;
    source_url: string;
  } | null;
  pattern: {
    pattern: string;
    confidence: number;
    evidence_count: number;
    sample_size: number;
    share: number;
    sufficient: boolean;
  } | null;
  notes: string[];
}

export interface Verification {
  input: string;
  email: string | null;
  domain: string | null;
  overall_status: VerificationStatus;
  signals: { syntax: CheckStatus; dns: CheckStatus; mx: CheckStatus; smtp: CheckStatus };
  is_disposable: boolean;
  is_role_based: boolean;
  catch_all: boolean | null;
  mx_hosts: string[];
  notes: string[];
  result_id: number | null;
  checked_at: string | null;
}

export interface VerifyBulkResponse {
  total: number;
  duplicates_removed: number;
  summary: Partial<Record<VerificationStatus, number>>;
  results: Verification[];
}

export interface InvalidRow {
  row: number;
  value: string;
  reason: string;
}

export interface BulkJobSummary {
  id: number;
  filename: string;
  status: JobStatus;
  total_rows: number;
  total_domains: number;
  duplicate_rows: number;
  invalid_count: number;
  processed_domains: number;
  successful_domains: number;
  partial_domains: number;
  failed_domains: number;
  cancelled_domains: number;
  reused_domains: number;
  progress: number;
  force: boolean;
  created_at: string;
  completed_at: string | null;
}

export interface BulkCreateResponse extends BulkJobSummary {
  column: string | null;
  queued_domains: number;
  waiting_domains: number;
  invalid_rows: InvalidRow[];
}

export interface BulkDomain {
  domain: string;
  job_id: number;
  status: JobStatus;
  pages_crawled: number;
  emails_found: number;
  error_message: string | null;
  reused_from_job_id: number | null;
  started_at: string | null;
  completed_at: string | null;
}

export interface BulkJobDetail extends BulkJobSummary {
  invalid_rows: InvalidRow[];
  domains: BulkDomain[];
  domains_total: number;
  page: number;
  size: number;
}

export interface BulkResultsJson {
  bulk_job: BulkJobSummary;
  domains: Array<{
    domain: string;
    status: string;
    error_message: string | null;
    emails: Array<{
      email_address: string;
      email_type: string;
      discovery_method: string;
      confidence: number;
      verification_status: string;
      source_url: string | null;
      first_found: string;
    }>;
  }>;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  size: number;
}

export interface HunterStats {
  domains: { total: number; scanned: number; blocked: number; failed: number };
  emails: {
    discovered: number;
    predicted: number;
    verified: number;
    valid_syntax: number;
    mail_capable: number;
    by_verification_status: Record<string, number>;
    by_type: Record<string, number>;
  };
  jobs: {
    queued: number;
    running: number;
    completed_last_24h: number;
    failed_last_24h: number;
    bulk_active: number;
  };
  verifications_run: number;
  activity: { date: string; searches: number; emails_found: number }[];
  recent_searches: DomainListItem[];
  recent_bulk_jobs: BulkJobSummary[];
}
