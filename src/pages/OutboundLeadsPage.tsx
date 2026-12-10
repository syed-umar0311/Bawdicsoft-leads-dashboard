import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  Facebook,
  FileSpreadsheet,
  Globe,
  History,
  Instagram,
  Linkedin,
  Loader2,
  Mail,
  MailCheck,
  MapPin,
  Phone,
  Search,
  Send,
  SlidersHorizontal,
  Square,
  Star,
  Twitter,
  Youtube,
} from 'lucide-react';
import { JobStatusBadge, VerificationBadge } from '../components/common/HunterBadges';
import { PageHeader } from '../components/common/PageHeader';
import { PushToCampaignModal } from '../components/common/PushToCampaignModal';
import { useToast } from '../components/common/ToastProvider';
import { hunterApi } from '../services/hunterApi';
import { domainFromUrl } from '../services/integrationsApi';
import {
  cleanValue,
  downloadCsv,
  downloadScrapeExport,
  getScrapeJob,
  leadEmails,
  leadPhones,
  leadsToCsv,
  listScrapeJobs,
  ScraperApiError,
  startScrapeJob,
  stopScrapeJob,
  type ScrapedLead,
  type ScrapeJob,
} from '../services/scraperApi';
import type { VerificationStatus } from '../types/hunter';
import type { CampaignLeadExportRow, CrossNavIntent, NavSection } from '../types/integrations';
import { formatNumber, formatRelativeDate } from '../utils/formatters';

interface OutboundLeadsPageProps {
  onOpenMobileNav?: () => void;
  activeNav: NavSection;
  onNavigate: (intent: Omit<CrossNavIntent, 'nonce'>) => void;
}

interface SearchParams {
  keywords: string;
  locations: string;
  limit: number;
  skipSeen: boolean;
  requireEmail: boolean;
  requirePhone: boolean;
}

interface ResultFilters {
  query: string;
  minRating: number;
  minReviews: number;
  requireEmail: boolean;
  requirePhone: boolean;
  requireWebsite: boolean;
}

interface PersistedState {
  jobId: string;
  submitted: SearchParams;
  startedAt: number;
  job: ScrapeJob | null;
}

const STORAGE_KEY = 'bawdicsoft-outbound-scrape-state';
const POLL_INTERVAL_MS = 2500;
const MAX_OFFLINE_MS = 120_000;

const DEFAULT_FILTERS: ResultFilters = {
  query: '',
  minRating: 0,
  minReviews: 0,
  requireEmail: false,
  requirePhone: false,
  requireWebsite: false,
};

const RATING_OPTIONS = [
  { value: 0, label: 'Any rating' },
  { value: 3, label: '3.0+' },
  { value: 3.5, label: '3.5+' },
  { value: 4, label: '4.0+' },
  { value: 4.5, label: '4.5+' },
];

const loadPersisted = (): PersistedState | null => {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PersistedState) : null;
  } catch {
    return null;
  }
};

const savePersisted = (state: PersistedState | null) => {
  try {
    if (state) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage limits
  }
};

const isFinished = (job: ScrapeJob | null) =>
  !!job && (job.status === 'completed' || job.status === 'stopped' || job.status === 'failed');

const toNumber = (value: unknown): number | null => {
  const n = parseFloat(cleanValue(value).replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
};

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'leads';

const formatElapsed = (ms: number) => {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m ? `${m}m ${s.toString().padStart(2, '0')}s` : `${s}s`;
};

const jobDurationMs = (job: ScrapeJob): number | null => {
  if (!job.created_at || !job.completed_at) return null;
  const ms = Date.parse(job.completed_at) - Date.parse(job.created_at);
  return Number.isFinite(ms) && ms >= 0 ? ms : null;
};

const prettyUrl = (url: string) => {
  try {
    const u = new URL(url);
    return (u.hostname + (u.pathname === '/' ? '' : u.pathname)).replace(/^www\./, '');
  } catch {
    return url;
  }
};

const safeHref = (url: string) => (/^https?:\/\//i.test(url) ? url : undefined);

const splitLines = (raw: string) =>
  raw
    .split(/[\n,]+/)
    .map((x) => x.trim())
    .filter(Boolean);

const inputClass =
  'w-full px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950 focus:ring-2 focus:ring-zinc-950/10 disabled:bg-zinc-50 disabled:text-zinc-500';

export const OutboundLeadsPage: React.FC<OutboundLeadsPageProps> = ({
  onOpenMobileNav,
  activeNav,
  onNavigate,
}) => {
  const toast = useToast();
  const persisted = useMemo(loadPersisted, []);

  const [tab, setTab] = useState<'scraper' | 'history'>('scraper');
  const [params, setParams] = useState<SearchParams>(
    persisted?.submitted ?? {
      keywords: '',
      locations: '',
      limit: 20,
      skipSeen: false,
      requireEmail: true,
      requirePhone: true,
    }
  );
  const [filters, setFilters] = useState<ResultFilters>(DEFAULT_FILTERS);

  const [submitted, setSubmitted] = useState<SearchParams | null>(persisted?.submitted ?? null);
  const [jobId, setJobId] = useState<string | null>(persisted?.jobId ?? null);
  const [job, setJob] = useState<ScrapeJob | null>(persisted?.job ?? null);
  const [startedAt, setStartedAt] = useState<number | null>(persisted?.startedAt ?? null);
  const [pollingJobId, setPollingJobId] = useState<string | null>(
    persisted && !isFinished(persisted.job) ? persisted.jobId : null
  );

  const [starting, setStarting] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connectionIssue, setConnectionIssue] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  // History state
  const [historyJobs, setHistoryJobs] = useState<ScrapeJob[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [loadingJobId, setLoadingJobId] = useState<string | null>(null);

  // Email verification overlay map (email -> status)
  const [verifiedMap, setVerifiedMap] = useState<Record<string, VerificationStatus>>({});
  const [verifyingAll, setVerifyingAll] = useState(false);
  const [pushOpen, setPushOpen] = useState(false);

  const running = starting || !!pollingJobId;

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const list = await listScrapeJobs();
      setHistoryJobs(list);
      // Reconnect automatically if a scrape is running on the server and user hasn't picked one
      if (!jobId) {
        const active = list.find((j) => j.status === 'running' || j.status === 'pending');
        if (active) {
          setJobId(active.job_id);
          setJob(active);
          setStartedAt(Date.parse(active.created_at || '') || Date.now());
          setSubmitted({
            keywords: active.query,
            locations: (active.locations || []).join('\n'),
            limit: active.limit,
            skipSeen: false,
            requireEmail: active.require_email ?? true,
            requirePhone: active.require_phone ?? true,
          });
          setPollingJobId(active.job_id);
        }
      }
    } catch {
      // ignore initial offline
    } finally {
      setHistoryLoading(false);
    }
  }, [jobId]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    if (jobId && submitted && startedAt) {
      savePersisted({ jobId, submitted, startedAt, job: isFinished(job) ? job : null });
    }
  }, [jobId, submitted, startedAt, job]);

  // Poll running job
  useEffect(() => {
    if (!pollingJobId) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let failingSince: number | null = null;
    let cancelled = false;

    const poll = async () => {
      try {
        const next = await getScrapeJob(pollingJobId, controller.signal);
        if (cancelled) return;
        failingSince = null;
        setConnectionIssue(false);
        setJob(next);
        if (isFinished(next)) {
          setPollingJobId(null);
          setStopping(false);
          void loadHistory();
          if (next.status === 'failed') {
            setError(next.message || 'The scrape job failed.');
          }
          return;
        }
      } catch (err) {
        if (cancelled || (err instanceof DOMException && err.name === 'AbortError')) return;
        if (err instanceof ScraperApiError && err.status === 404) {
          setConnectionIssue(false);
          setError('Job not found on Leads Finder server.');
          setPollingJobId(null);
          return;
        }
        setConnectionIssue(true);
        failingSince ??= Date.now();
        if (Date.now() - failingSince > MAX_OFFLINE_MS) {
          setConnectionIssue(false);
          setError('Lost contact with Leads Finder server for over 2 minutes.');
          setPollingJobId(null);
          return;
        }
      }
      timer = setTimeout(poll, POLL_INTERVAL_MS);
    };

    void poll();
    return () => {
      cancelled = true;
      controller.abort();
      if (timer) clearTimeout(timer);
    };
  }, [pollingJobId, loadHistory]);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (running) return;
    const keywordsList = params.keywords
      .split(/\n+/)
      .map((k) => k.trim())
      .filter(Boolean);
    const locationsList = params.locations
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);
    const limit = Math.min(2000, Math.max(1, Math.round(params.limit || 20)));
    if (keywordsList.length === 0) return;

    const search = { ...params, limit };
    setParams(search);
    setError(null);
    setConnectionIssue(false);
    setJob(null);
    setStarting(true);
    const t0 = Date.now();
    setNow(t0);

    try {
      const res = await startScrapeJob({
        query: keywordsList.join('\n'),
        locations: locationsList,
        limit,
        skip_seen: params.skipSeen,
        require_email: params.requireEmail,
        require_phone: params.requirePhone,
      });
      setSubmitted(search);
      setStartedAt(t0);
      setJobId(res.job_id);
      setJob({
        job_id: res.job_id,
        query: keywordsList.join('\n'),
        locations: locationsList,
        limit,
        status: 'pending',
        stage: 'queued',
      });
      setPollingJobId(res.job_id);
      toast.info('Leads Finder job started');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start scrape job.');
    } finally {
      setStarting(false);
    }
  };

  const handleStopJob = async () => {
    if (!jobId || stopping) return;
    setStopping(true);
    try {
      await stopScrapeJob(jobId);
      toast.info('Stopping scrape job — keeping businesses found so far');
    } catch (err) {
      setStopping(false);
      toast.error(err instanceof Error ? err.message : 'Could not stop job');
    }
  };

  const handleOpenHistoryJob = async (item: ScrapeJob) => {
    setLoadingJobId(item.job_id);
    setError(null);
    try {
      const full = await getScrapeJob(item.job_id);
      setJob(full);
      setJobId(full.job_id);
      setSubmitted({
        keywords: full.query,
        locations: (full.locations || []).join('\n'),
        limit: full.limit,
        skipSeen: false,
        requireEmail: full.require_email ?? true,
        requirePhone: full.require_phone ?? true,
      });
      setStartedAt(Date.parse(full.created_at || '') || Date.now());
      if (!isFinished(full)) {
        setPollingJobId(full.job_id);
      } else {
        setPollingJobId(null);
      }
      setTab('scraper');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load scrape run');
    } finally {
      setLoadingJobId(null);
    }
  };

  const allLeads = useMemo<ScrapedLead[]>(
    () => (isFinished(job) && Array.isArray(job?.leads) ? job!.leads! : []),
    [job]
  );

  const visibleLeads = useMemo(
    () =>
      allLeads.filter((lead) => {
        if (filters.query.trim()) {
          const q = filters.query.trim().toLowerCase();
          const hay = [
            lead.name,
            lead.category,
            lead.email,
            lead.all_emails,
            lead.website,
            lead.address,
            lead.country,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (filters.minRating > 0 && (toNumber(lead.rating) ?? 0) < filters.minRating) return false;
        if (filters.minReviews > 0 && (toNumber(lead.review_count) ?? 0) < filters.minReviews)
          return false;
        if (filters.requireEmail && leadEmails(lead).length === 0) return false;
        if (filters.requirePhone && leadPhones(lead).length === 0) return false;
        if (filters.requireWebsite && !cleanValue(lead.website)) return false;
        return true;
      }),
    [allLeads, filters]
  );

  const handleVerifyVisibleEmails = async () => {
    const emails = Array.from(
      new Set(visibleLeads.flatMap((l) => leadEmails(l)).map((e) => e.toLowerCase()))
    ).slice(0, 100);
    if (emails.length === 0) {
      toast.info('No emails in visible leads to verify');
      return;
    }
    setVerifyingAll(true);
    try {
      const res = await hunterApi.verifyBulk(emails);
      const next: Record<string, VerificationStatus> = { ...verifiedMap };
      for (const r of res.results) {
        if (r.email) next[r.email.toLowerCase()] = r.overall_status;
        next[r.input.toLowerCase()] = r.overall_status;
      }
      setVerifiedMap(next);
      toast.success(`Verified ${res.total} email addresses via Email Hunter`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Bulk email verification failed');
    } finally {
      setVerifyingAll(false);
    }
  };

  const campaignExportRows = useMemo<CampaignLeadExportRow[]>(() => {
    const rows: CampaignLeadExportRow[] = [];
    for (const l of visibleLeads) {
      const primaryEmail = leadEmails(l)[0];
      const website = cleanValue(l.website);
      if (!primaryEmail || !website) continue;
      rows.push({
        business_name: cleanValue(l.name),
        email: primaryEmail,
        website,
        category: cleanValue(l.category),
        city: cleanValue(l.country) || cleanValue(l.address).split(',').slice(-2, -1)[0]?.trim() || '',
        phone: leadPhones(l)[0] || '',
      });
    }
    return rows;
  }, [visibleLeads]);

  const queryCombinations = useMemo(() => {
    const ks = splitLines(params.keywords);
    const ls = splitLines(params.locations);
    if (!ks.length) return 0;
    return ls.length ? ks.length * ls.length : ks.length;
  }, [params.keywords, params.locations]);

  const progress = job?.progress;
  const pct = useMemo(() => {
    if (!progress) return 0;
    if (progress.sites_total > 0) {
      return Math.min(99, Math.round((progress.sites_done / progress.sites_total) * 100));
    }
    if (progress.businesses_target > 0) {
      return Math.min(80, Math.round((progress.businesses / progress.businesses_target) * 70));
    }
    return 10;
  }, [progress]);

  const filtersActive =
    filters.query !== '' ||
    filters.minRating > 0 ||
    filters.minReviews > 0 ||
    filters.requireEmail ||
    filters.requirePhone ||
    filters.requireWebsite;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA]">
      <PageHeader
        title="BawdicSoft · Outbound Scraper"
        description="Google Maps business discovery + deep website email & phone extraction"
        onOpenMobileNav={onOpenMobileNav}
        activeNav={activeNav}
        onSelectNav={(section) => onNavigate({ section })}
        actions={
          <>
            <div className="inline-flex items-center rounded-full bg-zinc-100 border border-zinc-200 p-0.5">
              <button
                type="button"
                onClick={() => setTab('scraper')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                  tab === 'scraper'
                    ? 'bg-zinc-950 text-white'
                    : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                <Search className="w-3.5 h-3.5" />
                Scraper
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('history');
                  void loadHistory();
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                  tab === 'history'
                    ? 'bg-zinc-950 text-white'
                    : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                History ({historyJobs.length})
              </button>
            </div>

            {campaignExportRows.length > 0 && tab === 'scraper' && (
              <button
                type="button"
                onClick={() => setPushOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold"
              >
                <Send className="w-3.5 h-3.5" />
                Send to Campaigns ({campaignExportRows.length})
              </button>
            )}
          </>
        }
      />

      <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 space-y-5 max-w-[1600px] w-full mx-auto">
        {tab === 'history' ? (
          <section className="bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-100 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-zinc-950">Scrape Run History</h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Every run saved in Leads Finder SQLite. Open any run to inspect, verify, or push to Email Campaigns.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadHistory()}
                disabled={historyLoading}
                className="px-3 py-1.5 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                {historyLoading ? 'Loading…' : 'Refresh'}
              </button>
            </div>

            {historyJobs.length === 0 ? (
              <div className="p-12 text-center text-xs text-zinc-500">
                No scrape runs found yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[820px]">
                  <thead>
                    <tr className="bg-zinc-50/80 border-b border-zinc-200/70 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      <th className="py-3 px-4">Keywords &amp; Locations</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3 text-right">Businesses</th>
                      <th className="py-3 px-3 text-right">Kept Leads</th>
                      <th className="py-3 px-3 text-right">Emails</th>
                      <th className="py-3 px-3">Created</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 text-xs text-zinc-700">
                    {historyJobs.map((h) => (
                      <tr key={h.job_id} className="hover:bg-zinc-50/70">
                        <td className="py-3 px-4 max-w-[300px]">
                          <div className="font-semibold text-zinc-950 truncate">
                            {h.query.replace(/\n/g, ', ')}
                          </div>
                          {h.locations?.length ? (
                            <div className="text-[11px] text-zinc-500 truncate mt-0.5">
                              {h.locations.join(', ')}
                            </div>
                          ) : null}
                        </td>
                        <td className="py-3 px-3">
                          <JobStatusBadge status={h.status} />
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums">
                          {formatNumber(h.businesses_found)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums font-semibold text-zinc-950">
                          {formatNumber(h.total_leads)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-emerald-700 font-semibold">
                          {formatNumber(h.emails_total ?? h.emails_found)}
                        </td>
                        <td className="py-3 px-3 text-zinc-500 whitespace-nowrap">
                          {formatRelativeDate(h.created_at)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleOpenHistoryJob(h)}
                              disabled={loadingJobId === h.job_id}
                              className="px-2.5 py-1 rounded-lg bg-zinc-950 text-white text-[11px] font-semibold hover:bg-zinc-800 disabled:opacity-50"
                            >
                              {loadingJobId === h.job_id ? 'Loading…' : 'Open'}
                            </button>
                            {(h.status === 'completed' || h.status === 'stopped') && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void downloadScrapeExport(h.job_id, 'csv', false)}
                                  className="px-2 py-1 rounded-lg border border-zinc-200 text-[11px] font-medium hover:bg-zinc-50"
                                >
                                  CSV
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void downloadScrapeExport(h.job_id, 'xlsx', false)}
                                  className="px-2 py-1 rounded-lg border border-zinc-200 text-[11px] font-medium hover:bg-zinc-50"
                                >
                                  Excel
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ) : (
          <>
            {/* Search & Scrape Controls */}
            <form
              onSubmit={handleSubmit}
              className="bg-white rounded-2xl border border-zinc-200/80 shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 space-y-4"
            >
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="md:col-span-5">
                  <label htmlFor="ob-keywords" className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Keywords (one per line)
                  </label>
                  <textarea
                    id="ob-keywords"
                    rows={2}
                    required
                    value={params.keywords}
                    onChange={(e) => setParams((p) => ({ ...p, keywords: e.target.value }))}
                    disabled={running}
                    placeholder={'dentist\northodontist'}
                    className={inputClass}
                  />
                </div>
                <div className="md:col-span-4">
                  <label htmlFor="ob-locations" className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Locations (one per line, optional)
                  </label>
                  <textarea
                    id="ob-locations"
                    rows={2}
                    value={params.locations}
                    onChange={(e) => setParams((p) => ({ ...p, locations: e.target.value }))}
                    disabled={running}
                    placeholder={'Austin TX\nDallas TX'}
                    className={inputClass}
                  />
                </div>
                <div className="md:col-span-3 flex flex-col justify-between gap-2">
                  <div>
                    <label htmlFor="ob-limit" className="block text-xs font-semibold text-zinc-700 mb-1.5">
                      Max businesses (1–2000)
                    </label>
                    <input
                      id="ob-limit"
                      type="number"
                      min={1}
                      max={2000}
                      required
                      value={Number.isFinite(params.limit) ? params.limit : ''}
                      onChange={(e) =>
                        setParams((p) => ({ ...p, limit: parseInt(e.target.value, 10) }))
                      }
                      disabled={running}
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={running}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    {running ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Search className="w-4 h-4" />
                    )}
                    {running ? 'Scraping…' : 'Find leads'}
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-600">
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={params.requireEmail}
                      disabled={running}
                      onChange={(e) =>
                        setParams((p) => ({ ...p, requireEmail: e.target.checked }))
                      }
                      className="w-3.5 h-3.5 rounded border-zinc-300 text-zinc-950 focus:ring-zinc-950"
                    />
                    Require published website email
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={params.requirePhone}
                      disabled={running}
                      onChange={(e) =>
                        setParams((p) => ({ ...p, requirePhone: e.target.checked }))
                      }
                      className="w-3.5 h-3.5 rounded border-zinc-300 text-zinc-950 focus:ring-zinc-950"
                    />
                    Require real phone number
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={params.skipSeen}
                      disabled={running}
                      onChange={(e) => setParams((p) => ({ ...p, skipSeen: e.target.checked }))}
                      className="w-3.5 h-3.5 rounded border-zinc-300 text-zinc-950 focus:ring-zinc-950"
                    />
                    Skip seen businesses
                  </label>
                </div>
                {queryCombinations > 0 && (
                  <span className="text-[11px] text-zinc-400 tabular-nums">
                    {queryCombinations} Google Maps search(es) · up to{' '}
                    {Math.min(queryCombinations * 120, params.limit || 20)} businesses
                  </span>
                )}
              </div>
            </form>

            {/* Live Progress */}
            {running && (
              <section className="bg-white rounded-2xl border border-zinc-200/80 p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-zinc-950 flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-zinc-950" />
                      {connectionIssue
                        ? 'Reconnecting to Leads Finder…'
                        : progress?.last_event || job?.message || 'Searching Google Maps…'}
                    </div>
                    <p className="text-xs text-zinc-500 mt-1 tabular-nums">
                      {progress
                        ? `Maps ${progress.businesses}/${progress.businesses_target} · Websites ${progress.sites_done}/${progress.sites_total} · Emails ${progress.emails}`
                        : 'Starting browser & website workers…'}
                      {startedAt && ` · Elapsed ${formatElapsed(now - startedAt)}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleStopJob()}
                    disabled={stopping || starting}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 disabled:opacity-50 self-start"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    {stopping ? 'Stopping…' : 'Stop & Keep Results'}
                  </button>
                </div>
                <div className="h-2 rounded-full bg-zinc-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-zinc-950 transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </section>
            )}

            {/* Error */}
            {error && (
              <div className="rounded-2xl border border-red-200 bg-red-50 p-4 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-semibold text-red-900">Scrape status</h2>
                  <p className="text-xs text-red-700 mt-0.5">{error}</p>
                </div>
              </div>
            )}

            {/* Results Section (matching Screenshot 2 Scout Lead Database) */}
            {isFinished(job) && job && (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white rounded-2xl border border-zinc-200/80 p-4">
                    <div className="text-xs font-medium text-zinc-500">Leads kept</div>
                    <div className="text-2xl font-bold text-zinc-950 tabular-nums mt-1.5">
                      {formatNumber(allLeads.length)}
                    </div>
                    <div className="text-[11px] text-zinc-400 mt-0.5">
                      From {formatNumber(job.businesses_found ?? allLeads.length)} businesses found
                    </div>
                  </div>
                  <div className="bg-white rounded-2xl border border-zinc-200/80 p-4">
                    <div className="text-xs font-medium text-zinc-500">With published email</div>
                    <div className="text-2xl font-bold text-zinc-950 tabular-nums mt-1.5">
                      {formatNumber(allLeads.filter((l) => leadEmails(l).length > 0).length)}
                    </div>
                    <div className="text-[11px] text-zinc-400 mt-0.5">
                      {allLeads.length
                        ? `${Math.round((allLeads.filter((l) => leadEmails(l).length > 0).length / allLeads.length) * 100)}% coverage`
                        : '—'}
                    </div>
                  </div>
                  <div className="bg-white rounded-2xl border border-zinc-200/80 p-4">
                    <div className="text-xs font-medium text-zinc-500">With phone</div>
                    <div className="text-2xl font-bold text-zinc-950 tabular-nums mt-1.5">
                      {formatNumber(allLeads.filter((l) => leadPhones(l).length > 0).length)}
                    </div>
                    <div className="text-[11px] text-zinc-400 mt-0.5">Maps + website tel: links</div>
                  </div>
                  <div className="bg-white rounded-2xl border border-zinc-200/80 p-4">
                    <div className="text-xs font-medium text-zinc-500">Run status</div>
                    <div className="mt-2">
                      <JobStatusBadge status={job.status} />
                    </div>
                    <div className="text-[11px] text-zinc-400 mt-1.5">
                      {jobDurationMs(job) !== null ? `Completed in ${formatElapsed(jobDurationMs(job)!)}` : job.message}
                    </div>
                  </div>
                </div>

                <section className="bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
                  {/* Filter Pills + Export Toolbar */}
                  <div className="px-5 py-4 border-b border-zinc-100 flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setFilters(DEFAULT_FILTERS)}
                          className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                            !filtersActive
                              ? 'bg-zinc-950 text-white'
                              : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
                          }`}
                        >
                          All ({allLeads.length})
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setFilters((f) => ({ ...f, requireEmail: !f.requireEmail }))
                          }
                          className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                            filters.requireEmail
                              ? 'bg-zinc-950 text-white'
                              : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
                          }`}
                        >
                          Has email
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setFilters((f) => ({ ...f, requirePhone: !f.requirePhone }))
                          }
                          className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                            filters.requirePhone
                              ? 'bg-zinc-950 text-white'
                              : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
                          }`}
                        >
                          Has phone
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setFilters((f) => ({ ...f, requireWebsite: !f.requireWebsite }))
                          }
                          className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                            filters.requireWebsite
                              ? 'bg-zinc-950 text-white'
                              : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
                          }`}
                        >
                          Has website
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleVerifyVisibleEmails()}
                          disabled={verifyingAll || visibleLeads.length === 0}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-800 disabled:opacity-50"
                        >
                          {verifyingAll ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <MailCheck className="w-3.5 h-3.5 text-emerald-600" />
                          )}
                          Verify Emails
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadCsv(
                              `leads_${slug(submitted?.keywords || 'export')}.csv`,
                              leadsToCsv(visibleLeads)
                            )
                          }
                          disabled={visibleLeads.length === 0}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700 disabled:opacity-50"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Filtered CSV
                        </button>
                        <button
                          type="button"
                          onClick={() => void downloadScrapeExport(job.job_id, 'xlsx', false)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          Excel
                        </button>
                        <button
                          type="button"
                          onClick={() => void downloadScrapeExport(job.job_id, 'csv', true)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700"
                        >
                          All Businesses CSV
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <div className="relative flex-1 min-w-[200px] max-w-sm">
                        <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={filters.query}
                          onChange={(e) => setFilters((f) => ({ ...f, query: e.target.value }))}
                          placeholder="Filter businesses, email, country…"
                          className="w-full pl-8 pr-3 py-1.5 text-xs bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:bg-white focus:border-zinc-900"
                        />
                      </div>
                      <label className="inline-flex items-center gap-1.5 text-xs text-zinc-600">
                        <SlidersHorizontal className="w-3.5 h-3.5 text-zinc-400" />
                        Rating
                        <select
                          value={filters.minRating}
                          onChange={(e) =>
                            setFilters((f) => ({ ...f, minRating: parseFloat(e.target.value) }))
                          }
                          className="px-2 py-1 text-xs border border-zinc-200 rounded-lg bg-white"
                        >
                          {RATING_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-xs text-zinc-600">
                        Min reviews
                        <input
                          type="number"
                          min={0}
                          value={filters.minReviews || ''}
                          placeholder="0"
                          onChange={(e) =>
                            setFilters((f) => ({
                              ...f,
                              minReviews: Math.max(0, parseInt(e.target.value, 10) || 0),
                            }))
                          }
                          className="w-20 px-2 py-1 text-xs border border-zinc-200 rounded-lg tabular-nums"
                        />
                      </label>
                    </div>
                  </div>

                  {visibleLeads.length === 0 ? (
                    <div className="p-12 text-center text-xs text-zinc-500">
                      No businesses match the current filters.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse min-w-[1180px]">
                        <thead>
                          <tr className="bg-zinc-50/70 border-b border-zinc-200/70 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                            <th className="py-3 pl-5 pr-2 w-10">#</th>
                            <th className="py-3 px-3">Business</th>
                            <th className="py-3 px-3">Emails</th>
                            <th className="py-3 px-3">Phones</th>
                            <th className="py-3 px-3">Website</th>
                            <th className="py-3 px-3">Socials</th>
                            <th className="py-3 px-3">Rating</th>
                            <th className="py-3 px-3">Country / Address</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-100 text-xs text-zinc-700">
                          {visibleLeads.map((lead, i) => (
                            <LeadRow
                              key={`${cleanValue(lead.maps_url) || lead.name}-${i}`}
                              lead={lead}
                              index={i}
                              verifiedMap={verifiedMap}
                              onInspectDomain={(dom) =>
                                onNavigate({ section: 'domain-search', domain: dom })
                              }
                            />
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </>
            )}

            {!job && !running && !error && (
              <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-6 py-16 text-center">
                <Search className="w-8 h-8 text-zinc-300 mx-auto" />
                <p className="mt-3 text-sm font-semibold text-zinc-800">
                  Discover Google Maps businesses &amp; verified site contacts
                </p>
                <p className="mt-1 text-xs text-zinc-500 max-w-md mx-auto">
                  Enter one or more keywords and locations above, then push discovered leads directly into Email Hunter or BawdicSoft Campaigns.
                </p>
              </div>
            )}
          </>
        )}
      </main>

      <PushToCampaignModal
        open={pushOpen}
        defaultFilename={`scraper-${slug(submitted?.keywords || 'leads')}-${new Date().toISOString().slice(0, 10)}.csv`}
        rows={campaignExportRows}
        sourceLabel={`${campaignExportRows.length} scraped businesses`}
        onClose={() => setPushOpen(false)}
        onSuccess={(leadFile, openCampaigns) => {
          if (openCampaigns) onNavigate({ section: 'campaigns', leadFile });
        }}
      />
    </div>
  );
};

const LeadRow: React.FC<{
  lead: ScrapedLead;
  index: number;
  verifiedMap: Record<string, VerificationStatus>;
  onInspectDomain: (domain: string) => void;
}> = ({ lead, index, verifiedMap, onInspectDomain }) => {
  const phones = leadPhones(lead);
  const emails = leadEmails(lead);
  const website = cleanValue(lead.website);
  const rating = cleanValue(lead.rating);
  const reviews = cleanValue(lead.review_count);
  const address = cleanValue(lead.address);
  const country = cleanValue(lead.country);
  const mapsUrl = cleanValue(lead.maps_url);
  const branches = cleanValue(lead.branches);
  const domain = cleanValue(lead.domain) || domainFromUrl(website) || '';

  const socials = [
    { url: cleanValue(lead.linkedin), icon: Linkedin, label: 'LinkedIn' },
    { url: cleanValue(lead.facebook), icon: Facebook, label: 'Facebook' },
    { url: cleanValue(lead.instagram), icon: Instagram, label: 'Instagram' },
    { url: cleanValue(lead.twitter), icon: Twitter, label: 'Twitter / X' },
    { url: cleanValue(lead.youtube), icon: Youtube, label: 'YouTube' },
  ].filter((s) => safeHref(s.url));

  const dash = <span className="text-zinc-300">—</span>;

  return (
    <tr className="hover:bg-zinc-50/80 align-top">
      <td className="py-3.5 pl-5 pr-2 text-zinc-400 tabular-nums">{index + 1}</td>
      <td className="py-3.5 px-3 max-w-[230px]">
        <div className="font-semibold text-zinc-950 break-words">
          {cleanValue(lead.name) || 'Unnamed'}
        </div>
        {cleanValue(lead.category) && (
          <div className="text-[11px] text-zinc-500 mt-0.5">{cleanValue(lead.category)}</div>
        )}
        <div className="flex flex-wrap items-center gap-2 mt-1">
          {safeHref(mapsUrl) && (
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] text-zinc-600 hover:text-zinc-950 hover:underline"
            >
              <MapPin className="w-3 h-3" />
              Maps
            </a>
          )}
          {branches && (
            <span className="px-1.5 py-0.5 rounded bg-zinc-100 text-[10px] font-medium text-zinc-600">
              + branches
            </span>
          )}
        </div>
      </td>
      <td className="py-3.5 px-3 max-w-[260px]">
        {emails.length ? (
          <div className="space-y-1.5">
            {emails.map((email) => {
              const v = verifiedMap[email.toLowerCase()];
              return (
                <div key={email} className="space-y-0.5">
                  <a
                    href={`mailto:${email}`}
                    className="inline-flex items-center gap-1.5 text-zinc-900 font-medium hover:underline break-words"
                  >
                    <Mail className="w-3 h-3 shrink-0 text-emerald-600" />
                    {email}
                  </a>
                  {v && (
                    <div>
                      <VerificationBadge status={v} />
                    </div>
                  )}
                </div>
              );
            })}
            {cleanValue(lead.email_kind) && (
              <div className="text-[10px] text-zinc-400">{cleanValue(lead.email_kind)}</div>
            )}
          </div>
        ) : (
          dash
        )}
      </td>
      <td className="py-3.5 px-3 whitespace-nowrap">
        {phones.length ? (
          <div className="space-y-1">
            {phones.slice(0, 3).map((phone) => (
              <a
                key={phone}
                href={`tel:${phone.replace(/[^\d+]/g, '')}`}
                className="flex items-center gap-1.5 font-mono text-zinc-800 hover:text-zinc-950"
              >
                <Phone className="w-3 h-3 text-zinc-400" />
                {phone}
              </a>
            ))}
            {phones.length > 3 && (
              <div className="text-[10px] text-zinc-400">+{phones.length - 3} more</div>
            )}
          </div>
        ) : (
          dash
        )}
      </td>
      <td className="py-3.5 px-3 max-w-[210px]">
        {safeHref(website) ? (
          <div className="space-y-1">
            <a
              href={website}
              target="_blank"
              rel="noopener noreferrer"
              title={website}
              className="inline-flex items-center gap-1 text-zinc-900 font-medium hover:underline max-w-full"
            >
              <Globe className="w-3 h-3 shrink-0 text-zinc-400" />
              <span className="truncate">{prettyUrl(website)}</span>
              <ExternalLink className="w-3 h-3 shrink-0 opacity-50" />
            </a>
            {domain && (
              <div>
                <button
                  type="button"
                  onClick={() => onInspectDomain(domain)}
                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-zinc-700 hover:text-zinc-950 bg-zinc-100 hover:bg-zinc-200 px-2 py-0.5 rounded-md transition-colors"
                >
                  <CheckCircle2 className="w-2.5 h-2.5" />
                  Inspect in Email Hunter
                </button>
              </div>
            )}
          </div>
        ) : (
          dash
        )}
      </td>
      <td className="py-3.5 px-3">
        {socials.length ? (
          <div className="flex items-center gap-1">
            {socials.map(({ url, icon: Icon, label }) => (
              <a
                key={label}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                title={`${label}: ${url}`}
                aria-label={label}
                className="p-1.5 rounded-md border border-zinc-200 text-zinc-500 hover:text-zinc-950 hover:border-zinc-400"
              >
                <Icon className="w-3.5 h-3.5" />
              </a>
            ))}
          </div>
        ) : (
          dash
        )}
      </td>
      <td className="py-3.5 px-3 whitespace-nowrap">
        {rating ? (
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1">
              <Star className="w-3.5 h-3.5 text-zinc-900 fill-zinc-900" />
              <span className="font-bold text-zinc-950 tabular-nums">{rating}</span>
            </span>
            {reviews && (
              <span className="text-zinc-400 tabular-nums">
                ({Number.isFinite(Number(reviews)) ? Number(reviews).toLocaleString() : reviews})
              </span>
            )}
          </div>
        ) : (
          dash
        )}
      </td>
      <td className="py-3.5 px-3 max-w-[260px]">
        {country && <div className="font-semibold text-zinc-800">{country}</div>}
        <div className="text-zinc-500 break-words">{address || (!country ? dash : '')}</div>
      </td>
    </tr>
  );
};
