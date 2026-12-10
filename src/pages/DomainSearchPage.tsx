import React, { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  Globe,
  Loader2,
  MailCheck,
  Search,
  Send,
} from 'lucide-react';
import { CopyButton } from '../components/common/CopyButton';
import {
  EMAIL_TYPE_LABEL,
  JobStatusBadge,
  METHOD_LABEL,
  PredictedBadge,
  VerificationBadge,
} from '../components/common/HunterBadges';
import { PageHeader } from '../components/common/PageHeader';
import { PushToCampaignModal } from '../components/common/PushToCampaignModal';
import { useToast } from '../components/common/ToastProvider';
import { hunterApi } from '../services/hunterApi';
import type {
  DiscoveryMethod,
  DomainDetail,
  DomainListItem,
  EmailFilters,
  EmailItem,
  EmailPage,
  EmailType,
  HunterJobDetail,
} from '../types/hunter';
import type { CampaignLeadExportRow, CrossNavIntent, NavSection } from '../types/integrations';
import { formatDuration, formatNumber, formatRelativeDate, shortUrl } from '../utils/formatters';

interface DomainSearchPageProps {
  onOpenMobileNav: () => void;
  activeNav: NavSection;
  onNavigate: (intent: Omit<CrossNavIntent, 'nonce'>) => void;
  initialDomain?: string;
}

const ACTIVE_JOB = new Set(['queued', 'running']);
const PAGE_SIZE = 25;

export const DomainSearchPage: React.FC<DomainSearchPageProps> = ({
  onOpenMobileNav,
  activeNav,
  onNavigate,
  initialDomain,
}) => {
  const toast = useToast();
  const [input, setInput] = useState(initialDomain ?? '');
  const [force, setForce] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [selectedDomain, setSelectedDomain] = useState<string | null>(initialDomain ?? null);
  const [job, setJob] = useState<HunterJobDetail | null>(null);
  const [detail, setDetail] = useState<DomainDetail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [recent, setRecent] = useState<DomainListItem[] | null>(null);
  const [pushOpen, setPushOpen] = useState(false);
  const [exportRows, setExportRows] = useState<CampaignLeadExportRow[]>([]);

  // Email table state
  const [kind, setKind] = useState<'discovered' | 'predicted' | 'all'>('discovered');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [methodFilter, setMethodFilter] = useState<string>('all');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [emailsPage, setEmailsPage] = useState<EmailPage | null>(null);
  const [emailsError, setEmailsError] = useState<string | null>(null);
  const [openRows, setOpenRows] = useState<Set<number>>(new Set());
  const [verifyingId, setVerifyingId] = useState<number | null>(null);
  const [tableVersion, setTableVersion] = useState(0);

  // Sync external initialDomain navigation
  useEffect(() => {
    if (initialDomain) {
      setInput(initialDomain);
      setSelectedDomain(initialDomain);
      setPage(1);
    }
  }, [initialDomain]);

  const loadRecent = useCallback(() => {
    hunterApi
      .recentDomains(40)
      .then(setRecent)
      .catch(() => setRecent([]));
  }, []);

  useEffect(() => {
    loadRecent();
  }, [loadRecent]);

  const loadDetail = useCallback(async (domainName: string) => {
    setDetailError(null);
    try {
      const d = await hunterApi.domain(domainName);
      setDetail(d);
      if (d.latest_job && ACTIVE_JOB.has(d.latest_job.job_status)) {
        const j = await hunterApi.job(d.latest_job.id);
        setJob(j);
      } else {
        setJob(null);
      }
    } catch (err) {
      setDetail(null);
      setDetailError(err instanceof Error ? err.message : 'Could not load domain details.');
    }
  }, []);

  useEffect(() => {
    if (!selectedDomain) {
      setDetail(null);
      setJob(null);
      return;
    }
    void loadDetail(selectedDomain);
  }, [selectedDomain, loadDetail]);

  // Poll active crawl job
  const activeJobRunning = !!job && ACTIVE_JOB.has(job.status);
  useEffect(() => {
    if (!activeJobRunning || !job) return;
    const timer = setInterval(async () => {
      try {
        const next = await hunterApi.job(job.id);
        setJob(next);
        if (!ACTIVE_JOB.has(next.status)) {
          await loadDetail(next.domain);
          setTableVersion((v) => v + 1);
          loadRecent();
          if (next.status === 'failed') {
            toast.error('Domain scan failed', next.error_message ?? undefined);
          } else {
            toast.success(`Scanned ${next.domain}`, `${next.emails_found} emails discovered.`);
          }
        }
      } catch {
        // ignore transient errors
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [activeJobRunning, job, loadDetail, loadRecent, toast]);

  const emailFilters = useMemo<EmailFilters>(
    () => ({
      type: typeFilter === 'all' ? undefined : (typeFilter as EmailType),
      method: methodFilter === 'all' ? undefined : (methodFilter as DiscoveryMethod),
      predicted: kind === 'all' ? undefined : kind === 'predicted',
      q: q.trim() || undefined,
    }),
    [typeFilter, methodFilter, kind, q]
  );

  // Load emails table
  useEffect(() => {
    if (!detail || activeJobRunning) return;
    let stale = false;
    hunterApi
      .domainEmails(detail.domain, { ...emailFilters, page, size: PAGE_SIZE })
      .then((res) => {
        if (!stale) {
          setEmailsPage(res);
          setEmailsError(null);
        }
      })
      .catch((err) => {
        if (!stale) setEmailsError(err instanceof Error ? err.message : 'Could not load emails.');
      });
    return () => {
      stale = true;
    };
  }, [detail, activeJobRunning, emailFilters, page, tableVersion]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || submitting) return;
    setSubmitting(true);
    setSearchError(null);
    try {
      const res = await hunterApi.searchDomain(input.trim(), force);
      setSelectedDomain(res.domain);
      setPage(1);
      if (res.reused && !ACTIVE_JOB.has(res.status)) {
        toast.info(`Loaded recent scan for ${res.domain}`, 'Enable "Re-scan" to crawl again.');
      }
      if (ACTIVE_JOB.has(res.status)) {
        const j = await hunterApi.job(res.job_id);
        setJob(j);
      } else {
        await loadDetail(res.domain);
      }
      loadRecent();
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Domain search failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyRow = async (email: EmailItem) => {
    setVerifyingId(email.id);
    try {
      const res = await hunterApi.verify(email.email_address);
      setEmailsPage((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((item) =>
                item.id === email.id ? { ...item, verification_status: res.overall_status } : item
              ),
            }
          : prev
      );
      toast.success(email.email_address, res.notes[0] || res.overall_status);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setVerifyingId(null);
    }
  };

  const handleOpenPushModal = () => {
    if (!detail || !emailsPage) return;
    const website = detail.company.website_url || `https://${detail.domain}`;
    const rows: CampaignLeadExportRow[] = emailsPage.items
      .filter((e) => !e.is_predicted)
      .map((e) => ({
        business_name: detail.company.name || detail.domain,
        email: e.email_address,
        website,
        category: e.email_type,
      }));
    setExportRows(rows);
    setPushOpen(true);
  };

  const totalPages = emailsPage ? Math.max(1, Math.ceil(emailsPage.total / PAGE_SIZE)) : 1;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA]">
      <PageHeader
        title="BawdicSoft · Domain Search"
        description="Crawl any company website for published emails, source URLs, and email format patterns"
        onOpenMobileNav={onOpenMobileNav}
        activeNav={activeNav}
        onSelectNav={(section) => onNavigate({ section })}
        actions={
          selectedDomain && (
            <button
              type="button"
              onClick={() => {
                setSelectedDomain(null);
                setInput('');
                setDetail(null);
                setJob(null);
              }}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700"
            >
              All Domains
            </button>
          )
        }
      />

      <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 space-y-5 max-w-[1600px] w-full mx-auto">
        {/* Search Form */}
        <form
          onSubmit={handleSearch}
          className="bg-white rounded-2xl border border-zinc-200/80 p-4 sm:p-5 flex flex-col md:flex-row md:items-center gap-3"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="example.com or https://www.example.com"
              className="w-full pl-9 pr-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-lg text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:bg-white focus:border-zinc-950"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 cursor-pointer select-none px-1">
            <input
              type="checkbox"
              checked={force}
              onChange={(e) => setForce(e.target.checked)}
              className="w-3.5 h-3.5 rounded border-zinc-300 text-zinc-950"
            />
            Re-scan (bypass 24h cache)
          </label>
          <button
            type="submit"
            disabled={submitting || !input.trim()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold disabled:opacity-50"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Globe className="w-4 h-4" />}
            Search Domain
          </button>
        </form>

        {searchError && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 flex items-start gap-2.5 text-xs text-red-800">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{searchError}</span>
          </div>
        )}

        {detailError && !activeJobRunning && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 flex items-start gap-2.5 text-xs text-red-800">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{detailError}</span>
          </div>
        )}

        {/* Active Job Progress */}
        {job && activeJobRunning && (
          <section className="bg-white rounded-2xl border border-zinc-200/80 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-zinc-950">
                Crawling {job.domain}
                <JobStatusBadge status={job.status} />
              </div>
              <span className="text-xs text-zinc-500 tabular-nums">
                {formatNumber(job.pages_crawled)} pages · {formatNumber(job.emails_found)} emails ·{' '}
                {formatDuration(job.started_at ?? job.created_at, job.completed_at)}
              </span>
            </div>
            <div className="rounded-xl bg-zinc-950 text-zinc-300 p-3.5 font-mono text-[11px] space-y-1 max-h-40 overflow-y-auto">
              {job.events.slice(-8).map((ev, i) => (
                <div
                  key={i}
                  className={
                    ev.level === 'error'
                      ? 'text-rose-400'
                      : ev.level === 'warning'
                        ? 'text-amber-300'
                        : ''
                  }
                >
                  {ev.message}
                </div>
              ))}
              {job.events.length === 0 && <div className="text-zinc-500">Queued for worker…</div>}
            </div>
          </section>
        )}

        {/* Domain Summary & Email Table */}
        {detail && (
          <>
            <section className="bg-white rounded-2xl border border-zinc-200/80 p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-zinc-950">
                      {detail.company.name || detail.domain}
                    </h2>
                    {detail.latest_job && <JobStatusBadge status={detail.latest_job.job_status} />}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-500 mt-1">
                    <span className="font-mono text-zinc-700">{detail.domain}</span>
                    {detail.company.website_url && (
                      <a
                        href={detail.company.website_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 hover:text-zinc-950 hover:underline"
                      >
                        Visit site <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    <span>Last scanned {formatRelativeDate(detail.last_scanned_at)}</span>
                  </div>
                </div>

                {emailsPage && emailsPage.items.some((e) => !e.is_predicted) && (
                  <button
                    type="button"
                    onClick={handleOpenPushModal}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Send to Campaigns
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-zinc-100">
                <div>
                  <div className="text-[11px] font-medium text-zinc-500">Publicly discovered</div>
                  <div className="text-2xl font-bold text-zinc-950 tabular-nums mt-1">
                    {formatNumber(detail.discovered_count)}
                  </div>
                  {detail.predicted_count > 0 && (
                    <div className="text-[11px] text-zinc-400">
                      + {formatNumber(detail.predicted_count)} pattern predicted
                    </div>
                  )}
                </div>
                <div>
                  <div className="text-[11px] font-medium text-zinc-500">By department</div>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {Object.entries(detail.emails_by_type).length === 0 ? (
                      <span className="text-xs text-zinc-400">—</span>
                    ) : (
                      Object.entries(detail.emails_by_type)
                        .sort((a, b) => b[1] - a[1])
                        .map(([t, n]) => (
                          <span
                            key={t}
                            className="px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-700 text-[11px] font-medium"
                          >
                            {EMAIL_TYPE_LABEL[t as EmailType] ?? t}: {n}
                          </span>
                        ))
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-zinc-500">Detected email format</div>
                  {detail.email_format?.sufficient ? (
                    <div className="mt-1">
                      <code className="px-2 py-0.5 rounded bg-zinc-100 text-zinc-900 text-xs font-mono">
                        {detail.email_format.pattern}@{detail.domain}
                      </code>
                      <div className="text-[11px] text-zinc-400 mt-1">
                        Learned from {detail.email_format.evidence_count} named addresses
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-zinc-400 mt-1">Not enough named examples</div>
                  )}
                </div>
              </div>
            </section>

            {!activeJobRunning && (
              <section className="bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
                <div className="px-5 py-4 border-b border-zinc-100 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-zinc-950">Email Addresses</h3>
                      <p className="text-xs text-zinc-500">
                        Expand any address to inspect source pages and surrounding text snippets
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void hunterApi.exportDomainEmails(detail.domain, 'csv', emailFilters)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700"
                      >
                        <Download className="w-3.5 h-3.5" />
                        CSV
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void hunterApi.exportDomainEmails(detail.domain, 'xlsx', emailFilters)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Excel
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    <input
                      type="text"
                      value={q}
                      onChange={(e) => {
                        setQ(e.target.value);
                        setPage(1);
                      }}
                      placeholder="Filter addresses…"
                      className="px-3 py-1.5 text-xs bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:bg-white focus:border-zinc-900"
                    />
                    <select
                      value={kind}
                      onChange={(e) => {
                        setKind(e.target.value as 'discovered' | 'predicted' | 'all');
                        setPage(1);
                      }}
                      className="px-3 py-1.5 text-xs bg-white border border-zinc-200 rounded-lg"
                    >
                      <option value="discovered">Discovered only</option>
                      <option value="predicted">Predicted only</option>
                      <option value="all">Discovered &amp; predicted</option>
                    </select>
                    <select
                      value={typeFilter}
                      onChange={(e) => {
                        setTypeFilter(e.target.value);
                        setPage(1);
                      }}
                      className="px-3 py-1.5 text-xs bg-white border border-zinc-200 rounded-lg"
                    >
                      <option value="all">All types</option>
                      {Object.entries(EMAIL_TYPE_LABEL).map(([val, lbl]) => (
                        <option key={val} value={val}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                    <select
                      value={methodFilter}
                      onChange={(e) => {
                        setMethodFilter(e.target.value);
                        setPage(1);
                      }}
                      className="px-3 py-1.5 text-xs bg-white border border-zinc-200 rounded-lg"
                    >
                      <option value="all">All methods</option>
                      {Object.entries(METHOD_LABEL).map(([val, lbl]) => (
                        <option key={val} value={val}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {emailsError && (
                  <div className="p-4 text-xs text-red-700 bg-red-50">{emailsError}</div>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[820px]">
                    <thead>
                      <tr className="bg-zinc-50/70 border-b border-zinc-200/70 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                        <th className="py-3 pl-4 w-8" />
                        <th className="py-3 px-3">Email</th>
                        <th className="py-3 px-3">Type</th>
                        <th className="py-3 px-3">Found on</th>
                        <th className="py-3 px-3 text-right">Confidence</th>
                        <th className="py-3 px-4">Verification</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 text-xs text-zinc-700">
                      {emailsPage?.items.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-zinc-400">
                            No addresses match these filters.
                          </td>
                        </tr>
                      )}
                      {emailsPage?.items.map((email) => {
                        const expanded = openRows.has(email.id);
                        return (
                          <Fragment key={email.id}>
                            <tr className="hover:bg-zinc-50/80">
                              <td className="py-3 pl-4">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOpenRows((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(email.id)) next.delete(email.id);
                                      else next.add(email.id);
                                      return next;
                                    })
                                  }
                                  className="p-1 rounded hover:bg-zinc-100 text-zinc-500"
                                >
                                  {expanded ? (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </td>
                              <td className="py-3 px-3">
                                <div className="flex items-center gap-1">
                                  <span className="font-semibold text-zinc-950">
                                    {email.email_address}
                                  </span>
                                  <CopyButton value={email.email_address} />
                                </div>
                              </td>
                              <td className="py-3 px-3">
                                <div className="flex items-center gap-1.5">
                                  <span>{EMAIL_TYPE_LABEL[email.email_type]}</span>
                                  <PredictedBadge predicted={email.is_predicted} />
                                </div>
                              </td>
                              <td className="py-3 px-3 max-w-[260px]">
                                {email.source_url ? (
                                  <a
                                    href={email.source_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-zinc-600 hover:text-zinc-950 hover:underline truncate block"
                                  >
                                    {shortUrl(email.source_url)}
                                  </a>
                                ) : (
                                  <span className="text-zinc-400">Not published</span>
                                )}
                                <div className="text-[10px] text-zinc-400">
                                  {METHOD_LABEL[email.discovery_method]}
                                  {email.sources.length > 1 && ` · ${email.sources.length} pages`}
                                </div>
                              </td>
                              <td className="py-3 px-3 text-right font-semibold tabular-nums">
                                {email.confidence_score}
                              </td>
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-1.5">
                                  <VerificationBadge status={email.verification_status} />
                                  <button
                                    type="button"
                                    onClick={() => void handleVerifyRow(email)}
                                    disabled={verifyingId === email.id}
                                    title="Verify address now"
                                    className="p-1 rounded-md border border-zinc-200 hover:bg-zinc-100 text-zinc-700 disabled:opacity-50"
                                  >
                                    {verifyingId === email.id ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <MailCheck className="w-3 h-3" />
                                    )}
                                  </button>
                                </div>
                              </td>
                            </tr>
                            {expanded && (
                              <tr className="bg-zinc-50/70">
                                <td />
                                <td colSpan={5} className="py-3 px-3">
                                  {email.is_predicted ? (
                                    <div className="text-xs text-zinc-600">
                                      Predicted with format{' '}
                                      <code className="font-mono bg-zinc-200 px-1 rounded">
                                        {String(email.evidence?.pattern ?? '')}
                                      </code>{' '}
                                      from {String(email.evidence?.evidence_count ?? '?')} published examples.
                                    </div>
                                  ) : (
                                    <ul className="space-y-1.5 text-xs">
                                      {email.sources.map((s) => (
                                        <li key={s.source_url}>
                                          <a
                                            href={s.source_url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="font-medium text-zinc-900 hover:underline inline-flex items-center gap-1"
                                          >
                                            {s.source_url}
                                            <ExternalLink className="w-3 h-3" />
                                          </a>
                                          <span className="text-zinc-500">
                                            {' '}
                                            · {METHOD_LABEL[s.discovery_method]} ·{' '}
                                            {formatRelativeDate(s.found_at)}
                                          </span>
                                          {s.context_snippet && (
                                            <p className="text-zinc-500 mt-0.5">“{s.context_snippet}”</p>
                                          )}
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {emailsPage && emailsPage.total > PAGE_SIZE && (
                  <div className="px-5 py-3 border-t border-zinc-100 flex items-center justify-between text-xs text-zinc-500">
                    <span>
                      Page {page} of {totalPages} · {formatNumber(emailsPage.total)} addresses
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => p - 1)}
                        className="px-3 py-1 rounded-lg border border-zinc-200 bg-white disabled:opacity-40"
                      >
                        Prev
                      </button>
                      <button
                        type="button"
                        disabled={page >= totalPages}
                        onClick={() => setPage((p) => p + 1)}
                        className="px-3 py-1 rounded-lg border border-zinc-200 bg-white disabled:opacity-40"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}
          </>
        )}

        {/* Recent Domains List (when no domain selected) */}
        {!selectedDomain && (
          <section className="bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-100 flex items-center justify-between">
              <h2 className="text-sm font-bold text-zinc-950">Recently Searched Domains</h2>
              <span className="text-xs text-zinc-400">
                {recent ? `${recent.length} domains` : 'Loading…'}
              </span>
            </div>
            {recent && recent.length === 0 ? (
              <div className="p-10 text-center text-xs text-zinc-400">
                No domains searched yet. Enter any domain above to crawl it.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[640px]">
                  <thead>
                    <tr className="bg-zinc-50/70 border-b border-zinc-200/70 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      <th className="py-3 px-5">Domain</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3">Last scanned</th>
                      <th className="py-3 px-5 text-right">Discovered</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 text-xs">
                    {recent?.map((d) => (
                      <tr
                        key={d.domain}
                        onClick={() => {
                          setSelectedDomain(d.domain);
                          setInput(d.domain);
                          setPage(1);
                        }}
                        className="hover:bg-zinc-50 cursor-pointer"
                      >
                        <td className="py-3 px-5">
                          <div className="font-semibold text-zinc-950">{d.domain}</div>
                          {d.company_name && (
                            <div className="text-[11px] text-zinc-500">{d.company_name}</div>
                          )}
                        </td>
                        <td className="py-3 px-3 capitalize text-zinc-600">{d.status}</td>
                        <td className="py-3 px-3 text-zinc-500">
                          {formatRelativeDate(d.last_scanned_at)}
                        </td>
                        <td className="py-3 px-5 text-right font-bold tabular-nums text-zinc-950">
                          {formatNumber(d.email_count)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>

      <PushToCampaignModal
        open={pushOpen}
        defaultFilename={`${selectedDomain || 'domain'}-contacts.csv`}
        rows={exportRows}
        sourceLabel={`${exportRows.length} discovered contacts from ${selectedDomain}`}
        onClose={() => setPushOpen(false)}
        onSuccess={(leadFile, openCampaigns) => {
          if (openCampaigns) onNavigate({ section: 'campaigns', leadFile });
        }}
      />
    </div>
  );
};
