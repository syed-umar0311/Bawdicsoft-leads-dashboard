import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  Facebook,
  Globe,
  Instagram,
  Linkedin,
  Loader2,
  Mail,
  MapPin,
  Menu,
  Phone,
  Search,
  SlidersHorizontal,
  Star,
  Twitter,
} from 'lucide-react';
import {
  cleanValue,
  downloadCsv,
  getScrapeJob,
  leadEmails,
  leadsToCsv,
  ScraperApiError,
  startScrapeJob,
  type ScrapedLead,
  type ScrapeJob,
} from '../services/scraperApi';

interface OutboundLeadsPageProps {
  onOpenMobileNav?: () => void;
}

interface SearchParams {
  keyword: string;
  location: string;
  limit: number;
}

interface ResultFilters {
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

const STORAGE_KEY = 'outbound-scrape-state';
const POLL_INTERVAL_MS = 3000;
const MAX_OFFLINE_MS = 120_000;

const DEFAULT_FILTERS: ResultFilters = {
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
    // storage full or unavailable: results just won't survive a reload
  }
};

const isFinished = (job: ScrapeJob | null) =>
  !!job && (job.status === 'completed' || job.status === 'failed');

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

/** Turns known scraper server failures into an actionable message. */
const describeJobFailure = (message?: string): string => {
  const raw = (message || '').replace(/^Error:\s*/, '').trim();
  if (/Executable doesn't exist|playwright install/i.test(raw)) {
    return 'The scraper server is missing its Chromium browser, so it cannot open Google Maps. ' +
      'Redeploy the scraper on Render with Chromium installed (see the scraper README, "Deploy on Render").';
  }
  if (/Target (page|closed)|browser has been closed|out of memory|Killed/i.test(raw)) {
    return 'The scraper server ran out of resources while scraping. Try a smaller "Max results".';
  }
  return raw || 'The scrape job failed.';
};

/** Server-side duration of a finished job (both timestamps are in the server's clock). */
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

const PROGRESS_STEPS: Array<{ id: string; label: string }> = [
  { id: 'queued', label: 'Queued' },
  { id: 'scraping_maps', label: 'Scraping Google Maps' },
  { id: 'enriching_websites', label: 'Finding emails & socials' },
  { id: 'finished', label: 'Done' },
];

const inputClass =
  'w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 disabled:bg-slate-50 disabled:text-slate-500';

const labelClass = 'block text-xs font-semibold text-slate-600 mb-1.5';

export const OutboundLeadsPage: React.FC<OutboundLeadsPageProps> = ({ onOpenMobileNav }) => {
  const persisted = useMemo(loadPersisted, []);

  const [params, setParams] = useState<SearchParams>(
    persisted?.submitted ?? { keyword: '', location: '', limit: 10 }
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
  const [slowStart, setSlowStart] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connectionIssue, setConnectionIssue] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const running = starting || !!pollingJobId;

  // Persist the current search so results survive a page reload.
  useEffect(() => {
    if (jobId && submitted && startedAt) {
      savePersisted({ jobId, submitted, startedAt, job: isFinished(job) ? job : null });
    }
  }, [jobId, submitted, startedAt, job]);

  // Poll the job until it completes or fails.
  useEffect(() => {
    if (!pollingJobId) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let failingSince: number | null = null;
    let lostContact = false;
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
          if (next.status === 'failed') {
            setError(describeJobFailure(next.message));
          }
          return;
        }
      } catch (err) {
        if (cancelled || (err instanceof DOMException && err.name === 'AbortError')) return;
        if (err instanceof ScraperApiError && err.status === 404) {
          setConnectionIssue(false);
          setError(
            lostContact
              ? 'The scraper server crashed and restarted during this search, so the results were lost. ' +
                  'This usually means it ran out of memory: try a smaller "Max results" (10 or fewer on the free Render plan).'
              : 'The scraper server no longer has this job (it probably restarted). Please run the search again.'
          );
          setPollingJobId(null);
          return;
        }
        // Network error, 502/503 while Render restarts the server, etc.: keep retrying for a while.
        lostContact = true;
        setConnectionIssue(true);
        failingSince ??= Date.now();
        if (Date.now() - failingSince > MAX_OFFLINE_MS) {
          setConnectionIssue(false);
          setError(
            'Lost contact with the scraper server for over 2 minutes. It may have crashed (often from running out of memory). ' +
              'Try again with a smaller "Max results".'
          );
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
  }, [pollingJobId]);

  // Elapsed-time ticker while a job is running.
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (running) return;
    const keyword = params.keyword.trim();
    const location = params.location.trim();
    const limit = Math.min(120, Math.max(1, Math.round(params.limit || 1)));
    if (!keyword || !location) return;

    const search = { keyword, location, limit };
    setParams(search);
    setError(null);
    setConnectionIssue(false);
    setJob(null);
    setStarting(true);
    setSlowStart(false);
    const slowTimer = setTimeout(() => setSlowStart(true), 6000);
    const t0 = Date.now();
    setNow(t0);

    try {
      const { job_id } = await startScrapeJob(`${keyword} in ${location}`, limit);
      setSubmitted(search);
      setStartedAt(t0);
      setJobId(job_id);
      setJob({ job_id, query: `${keyword} in ${location}`, limit, status: 'pending', stage: 'queued' });
      setPollingJobId(job_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start the scrape job.');
    } finally {
      clearTimeout(slowTimer);
      setStarting(false);
      setSlowStart(false);
    }
  };

  const handleStopWaiting = () => {
    setPollingJobId(null);
    setConnectionIssue(false);
    setError('Stopped waiting for results. The job may still finish on the server; run the search again to get new results.');
  };

  const allLeads = useMemo<ScrapedLead[]>(
    () => (job?.status === 'completed' && Array.isArray(job.leads) ? job.leads : []),
    [job]
  );

  const visibleLeads = useMemo(
    () =>
      allLeads.filter((lead) => {
        if (filters.minRating > 0 && (toNumber(lead.rating) ?? 0) < filters.minRating) return false;
        if (filters.minReviews > 0 && (toNumber(lead.review_count) ?? 0) < filters.minReviews) return false;
        if (filters.requireEmail && leadEmails(lead).length === 0) return false;
        if (filters.requirePhone && !cleanValue(lead.phone)) return false;
        if (filters.requireWebsite && !cleanValue(lead.website)) return false;
        return true;
      }),
    [allLeads, filters]
  );

  const filtersActive =
    filters.minRating > 0 ||
    filters.minReviews > 0 ||
    filters.requireEmail ||
    filters.requirePhone ||
    filters.requireWebsite;

  const handleDownload = () => {
    if (!submitted || visibleLeads.length === 0) return;
    const date = new Date().toISOString().slice(0, 10);
    downloadCsv(
      `outbound-leads_${slug(submitted.keyword)}_${slug(submitted.location)}_${date}.csv`,
      leadsToCsv(visibleLeads)
    );
  };

  const currentStage = starting ? 'queued' : job?.stage || 'queued';
  const currentStepIndex = Math.max(
    0,
    PROGRESS_STEPS.findIndex((s) => s.id === currentStage)
  );

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200/80 px-4 sm:px-6 lg:px-8 h-16 flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileNav}
          className="md:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">Outbound Leads</h1>
          <p className="text-xs text-slate-500 hidden sm:block">
            Find businesses on Google Maps with their phone, email, website &amp; socials
          </p>
        </div>
      </header>

      <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        {/* Search Form */}
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-xl border border-slate-200/90 shadow-2xs p-4 sm:p-5 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-5">
              <label htmlFor="ob-keyword" className={labelClass}>
                Business type / keyword
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="ob-keyword"
                  type="text"
                  required
                  value={params.keyword}
                  onChange={(e) => setParams((p) => ({ ...p, keyword: e.target.value }))}
                  disabled={running}
                  placeholder="e.g. dentists, real estate agents, gyms"
                  className={`${inputClass} pl-9`}
                />
              </div>
            </div>
            <div className="md:col-span-4">
              <label htmlFor="ob-location" className={labelClass}>
                Location
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="ob-location"
                  type="text"
                  required
                  value={params.location}
                  onChange={(e) => setParams((p) => ({ ...p, location: e.target.value }))}
                  disabled={running}
                  placeholder="e.g. Austin TX, Karachi, London"
                  className={`${inputClass} pl-9`}
                />
              </div>
            </div>
            <div className="md:col-span-1">
              <label htmlFor="ob-limit" className={labelClass}>
                Max results
              </label>
              <input
                id="ob-limit"
                type="number"
                min={1}
                max={120}
                required
                value={Number.isFinite(params.limit) ? params.limit : ''}
                onChange={(e) => setParams((p) => ({ ...p, limit: parseInt(e.target.value, 10) }))}
                disabled={running}
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={running}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                {running ? 'Searching…' : 'Find leads'}
              </button>
            </div>
          </div>

          {/* Result filters (applied instantly to the scraped results) */}
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Filter results
            </span>
            <label className="inline-flex items-center gap-2 text-xs text-slate-600">
              Min rating
              <select
                value={filters.minRating}
                onChange={(e) => setFilters((f) => ({ ...f, minRating: parseFloat(e.target.value) }))}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-indigo-500"
              >
                {RATING_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-slate-600">
              Min reviews
              <input
                type="number"
                min={0}
                value={filters.minReviews || ''}
                placeholder="0"
                onChange={(e) =>
                  setFilters((f) => ({ ...f, minReviews: Math.max(0, parseInt(e.target.value, 10) || 0) }))
                }
                className="w-20 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 tabular-nums focus:outline-none focus:border-indigo-500"
              />
            </label>
            {(
              [
                ['requireEmail', 'Has email'],
                ['requirePhone', 'Has phone'],
                ['requireWebsite', 'Has website'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={filters[key]}
                  onChange={(e) => setFilters((f) => ({ ...f, [key]: e.target.checked }))}
                  className="w-3.5 h-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500/30"
                />
                {label}
              </label>
            ))}
            {filtersActive && (
              <button
                type="button"
                onClick={() => setFilters(DEFAULT_FILTERS)}
                className="text-xs font-medium text-indigo-600 hover:text-indigo-800"
              >
                Clear filters
              </button>
            )}
          </div>
        </form>

        {/* Progress */}
        {running && (
          <section className="bg-white rounded-xl border border-slate-200/90 shadow-2xs p-4 sm:p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                  {connectionIssue
                    ? 'Lost contact with the scraper server, retrying…'
                    : starting
                    ? slowStart
                      ? 'Waking up the scraper server…'
                      : 'Starting search…'
                    : job?.message || 'Working…'}
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {connectionIssue
                    ? 'The server is not responding (it may be restarting). Waiting up to 2 minutes before giving up.'
                    : starting && slowStart
                    ? 'Free Render servers sleep when idle and can take up to a minute to start.'
                    : 'Scraping takes roughly 15–30 seconds per business. You can switch pages; results will be here.'}
                  {startedAt && !starting && (
                    <span className="ml-1 tabular-nums">Elapsed {formatElapsed(now - startedAt)}.</span>
                  )}
                </p>
              </div>
              {!starting && (
                <button
                  type="button"
                  onClick={handleStopWaiting}
                  className="self-start sm:self-auto px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Stop waiting
                </button>
              )}
            </div>
            <ol className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
              {PROGRESS_STEPS.map((step, i) => {
                const done = i < currentStepIndex;
                const active = i === currentStepIndex;
                return (
                  <li
                    key={step.id}
                    className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium border ${
                      done
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : active
                          ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                          : 'bg-slate-50 border-slate-200 text-slate-400'
                    }`}
                  >
                    {done ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    ) : active ? (
                      <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                    ) : (
                      <span className="w-3.5 h-3.5 shrink-0 rounded-full border border-current" />
                    )}
                    {step.label}
                  </li>
                );
              })}
            </ol>
          </section>
        )}

        {/* Error */}
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-red-900">Search didn't complete</h2>
              <p className="text-xs text-red-700 mt-0.5 break-words whitespace-pre-line">{error}</p>
            </div>
          </div>
        )}

        {/* Results */}
        {job?.status === 'completed' && submitted && (
          <section className="bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900 truncate">
                  {submitted.keyword} in {submitted.location}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {visibleLeads.length} lead{visibleLeads.length === 1 ? '' : 's'}
                  {filtersActive && ` (filtered from ${allLeads.length})`}
                  {' · '}
                  {visibleLeads.filter((l) => leadEmails(l).length > 0).length} with email
                  {jobDurationMs(job) !== null && ` · took ${formatElapsed(jobDurationMs(job)!)}`}
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownload}
                disabled={visibleLeads.length === 0}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Download className="w-4 h-4" />
                Download CSV
              </button>
            </div>

            {visibleLeads.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <p className="text-sm font-medium text-slate-700">
                  {allLeads.length === 0 ? 'No businesses found for this search.' : 'No leads match the filters.'}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {allLeads.length === 0
                    ? 'Try a broader keyword or a different location.'
                    : 'Loosen or clear the filters to see more results.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[1100px]">
                  <thead>
                    <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3 pl-4 pr-2 w-10">#</th>
                      <th className="py-3 px-3">Business</th>
                      <th className="py-3 px-3">Phone</th>
                      <th className="py-3 px-3">Email</th>
                      <th className="py-3 px-3">Website</th>
                      <th className="py-3 px-3">Socials</th>
                      <th className="py-3 px-3">Rating</th>
                      <th className="py-3 px-3">Address</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                    {visibleLeads.map((lead, i) => (
                      <LeadRow key={`${cleanValue(lead.maps_url) || lead.name}-${i}`} lead={lead} index={i} />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* Empty state before the first search */}
        {!job && !running && !error && (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white/60 px-6 py-14 text-center">
            <Search className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="mt-3 text-sm font-medium text-slate-700">Search Google Maps for new leads</p>
            <p className="mt-1 text-xs text-slate-500">
              Enter a business type and location, then press Enter. Results appear in a table you can
              filter and download as CSV.
            </p>
          </div>
        )}
      </main>
    </div>
  );
};

const LeadRow: React.FC<{ lead: ScrapedLead; index: number }> = ({ lead, index }) => {
  const phone = cleanValue(lead.phone);
  const emails = leadEmails(lead);
  const website = cleanValue(lead.website);
  const rating = cleanValue(lead.rating);
  const reviews = cleanValue(lead.review_count);
  const address = cleanValue(lead.address);
  const mapsUrl = cleanValue(lead.maps_url);
  const socials = [
    { url: cleanValue(lead.linkedin), icon: Linkedin, label: 'LinkedIn' },
    { url: cleanValue(lead.facebook), icon: Facebook, label: 'Facebook' },
    { url: cleanValue(lead.instagram), icon: Instagram, label: 'Instagram' },
    { url: cleanValue(lead.twitter), icon: Twitter, label: 'Twitter / X' },
  ].filter((s) => safeHref(s.url));
  const dash = <span className="text-slate-300">—</span>;

  return (
    <tr className="hover:bg-slate-50/70 align-top">
      <td className="py-3 pl-4 pr-2 text-slate-400 tabular-nums">{index + 1}</td>
      <td className="py-3 px-3 max-w-[240px]">
        <div className="font-semibold text-slate-900 break-words">{cleanValue(lead.name) || 'Unnamed'}</div>
        {cleanValue(lead.category) && (
          <div className="text-[11px] text-slate-500 mt-0.5">{cleanValue(lead.category)}</div>
        )}
        {safeHref(mapsUrl) && (
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] text-indigo-600 hover:underline mt-1"
          >
            <MapPin className="w-3 h-3" />
            Google Maps
          </a>
        )}
      </td>
      <td className="py-3 px-3 whitespace-nowrap">
        {phone ? (
          <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} className="inline-flex items-center gap-1.5 font-mono text-slate-800 hover:text-indigo-700">
            <Phone className="w-3 h-3 text-slate-400" />
            {phone}
          </a>
        ) : (
          dash
        )}
      </td>
      <td className="py-3 px-3 max-w-[220px]">
        {emails.length ? (
          <div className="space-y-1">
            {emails.map((email) => (
              <a
                key={email}
                href={`mailto:${email}`}
                className="flex items-center gap-1.5 text-emerald-700 hover:underline break-all"
              >
                <Mail className="w-3 h-3 shrink-0" />
                {email}
              </a>
            ))}
          </div>
        ) : (
          dash
        )}
      </td>
      <td className="py-3 px-3 max-w-[200px]">
        {safeHref(website) ? (
          <a
            href={website}
            target="_blank"
            rel="noopener noreferrer"
            title={website}
            className="inline-flex items-center gap-1.5 text-indigo-600 hover:underline max-w-full"
          >
            <Globe className="w-3 h-3 shrink-0" />
            <span className="truncate">{prettyUrl(website)}</span>
            <ExternalLink className="w-3 h-3 shrink-0 opacity-60" />
          </a>
        ) : (
          dash
        )}
      </td>
      <td className="py-3 px-3">
        {socials.length ? (
          <div className="flex items-center gap-1.5">
            {socials.map(({ url, icon: Icon, label }) => (
              <a
                key={label}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                title={`${label}: ${url}`}
                aria-label={label}
                className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:text-indigo-600 hover:border-indigo-200 hover:bg-indigo-50"
              >
                <Icon className="w-3.5 h-3.5" />
              </a>
            ))}
          </div>
        ) : (
          dash
        )}
      </td>
      <td className="py-3 px-3 whitespace-nowrap">
        {rating ? (
          <span className="inline-flex items-center gap-1">
            <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
            <span className="font-semibold text-slate-800 tabular-nums">{rating}</span>
            {reviews && (
              <span className="text-slate-400 tabular-nums">
                ({Number.isFinite(Number(reviews)) ? Number(reviews).toLocaleString() : reviews})
              </span>
            )}
          </span>
        ) : (
          dash
        )}
      </td>
      <td className="py-3 px-3 max-w-[260px] text-slate-600 break-words">{address || dash}</td>
    </tr>
  );
};
