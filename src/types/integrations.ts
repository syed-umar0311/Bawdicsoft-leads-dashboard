export type NavSection =
  | 'overview'
  | 'inbound'
  | 'outbound'
  | 'domain-search'
  | 'email-finder'
  | 'verify'
  | 'bulk-search'
  | 'campaigns'
  | 'lead-lists'
  | 'sent-emails'
  | 'templates'
  | 'settings';

export interface IntegrationsStatus {
  inbound: {
    configured: boolean;
    origin: string;
    mongoConfigured: boolean;
    adminKeyRequired: boolean;
  };
  leadsFinder: {
    ok: boolean;
    url: string;
    activeRuns: number;
    error?: string;
  };
  emailHunter: {
    ok: boolean;
    db: string;
    redis: string;
    version: string;
    url: string;
    authenticated: boolean;
    authMode: 'auto' | 'manual' | 'none';
    userEmail: string | null;
    error?: string;
  };
  campaigns: {
    ok: boolean;
    url: string;
    running: boolean;
    sender?: string;
    error?: string;
  };
}

export interface CrossNavIntent {
  section: NavSection;
  domain?: string;
  email?: string;
  emails?: string[];
  firstName?: string;
  lastName?: string;
  leadFile?: string;
  bulkJobId?: number;
  nonce: number;
}

export interface CampaignLeadExportRow {
  business_name: string;
  email: string;
  website: string;
  category?: string;
  city?: string;
  contact_name?: string;
  phone?: string;
}
