export type CampaignMode = 'preview' | 'test' | 'send';
export type TemplateTier = 'low' | 'medium' | 'high';
export type CampaignLeadStage =
  | 'queued'
  | 'auditing'
  | 'audited'
  | 'sending'
  | 'sent'
  | 'previewed'
  | 'failed';

export interface CampaignRunLead {
  email: string;
  domain: string;
  business?: string;
  stage: CampaignLeadStage;
  score?: number;
  template?: TemplateTier;
  note?: string;
  subject?: string;
  to?: string;
}

export interface CampaignRunLogEntry {
  time: number;
  level: 'info' | 'warn' | 'error' | 'muted' | string;
  text: string;
}

export interface CampaignRunStats {
  sent: number;
  previewed: number;
  failed: number;
  skipped: number;
  total: number;
}

export interface CampaignRun {
  id?: string;
  running: boolean;
  stopping?: boolean;
  mode?: CampaignMode;
  file?: string;
  started_at?: number;
  finished_at?: number;
  total?: number;
  leads?: CampaignRunLead[];
  log?: CampaignRunLogEntry[];
  current?: number | null;
  waiting_until?: number | null;
  stats?: CampaignRunStats | null;
  error?: string | null;
  test_to?: string;
}

export interface SetupCheck {
  key: 'mailbox' | 'sender' | 'leads' | 'templates' | string;
  label: string;
  ok: boolean;
}

export interface CampaignOverview {
  sent_total: number;
  sent_today: number;
  daily_limit: number;
  avg_score: number | null;
  by_template: Record<TemplateTier, number>;
  previewed: number;
  tests: number;
  failed: number;
  lead_files: number;
  checks: SetupCheck[];
  sender: string;
  run: CampaignRun;
}

export interface LeadFileSummary {
  name: string;
  usable: number;
  skipped: number;
  modified?: number;
  size?: number;
  error?: string;
}

export interface LeadFileRow {
  business: string;
  email: string;
  website: string;
  domain: string;
  category: string;
  city: string;
  contacted: boolean;
}

export interface LeadFileDetail {
  name: string;
  usable: number;
  skipped: number;
  reasons: Record<string, number>;
  leads: LeadFileRow[];
}

export interface SentEmailRecord {
  id: number;
  time: string;
  email: string;
  website: string;
  business_name: string;
  score: string;
  template: TemplateTier | '';
  status: 'sent' | 'test_sent' | 'previewed' | 'audit_failed' | 'send_failed' | string;
  note: string;
  domain: string;
  has_copy: boolean;
}

export interface TemplateItem {
  subject: string;
  body: string;
  range: string;
}

export type TemplatesMap = Record<TemplateTier, TemplateItem>;

export interface TemplatePreviewResult {
  subject: string;
  html: string;
  score: number;
}

export interface CampaignConfig {
  sender: {
    name: string;
    email: string;
    reply_to?: string;
  };
  company: {
    name: string;
    website: string;
    address?: string;
  };
  score_bands: {
    low_below: number;
    high_from: number;
  };
  audit: {
    max_pages: number;
    timeout_minutes: number;
    retries: number;
  };
  sending: {
    daily_limit: number;
    delay_seconds_min: number;
    delay_seconds_max: number;
    score_image?: boolean;
    attach_pdf_report?: boolean;
    skip_already_contacted?: boolean;
  };
}

export interface CampaignSettingsPayload {
  config: CampaignConfig;
  smtp: {
    host: string;
    port: string;
    user: string;
    password_set: boolean;
  };
  dnc: string;
  problems: string[];
}

export interface CampaignSettingsUpdate {
  sender?: Partial<CampaignConfig['sender']>;
  company?: Partial<CampaignConfig['company']>;
  score_bands?: { low_below: number | string; high_from: number | string };
  sending?: {
    daily_limit: number | string;
    delay_seconds_min: number | string;
    delay_seconds_max: number | string;
    skip_already_contacted?: boolean;
    score_image?: boolean;
    attach_pdf_report?: boolean;
  };
  audit?: {
    max_pages: number | string;
    timeout_minutes: number | string;
    retries: number | string;
  };
  smtp?: {
    host?: string;
    port?: string;
    user?: string;
    password?: string;
  };
  dnc?: string;
}
