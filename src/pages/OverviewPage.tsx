import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Globe,
  MapPinned,
  RefreshCw,
  Rocket,
  Search,
  ShieldCheck,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { campaignsApi } from '../services/campaignsApi';
import { hunterApi } from '../services/hunterApi';
import { fetchInboundLeads } from '../services/leadsApi';
import { listScrapeJobs, type ScrapeJob } from '../services/scraperApi';
import type { CampaignOverview, SentEmailRecord } from '../types/campaigns';
import type { HunterStats } from '../types/hunter';
import type { CrossNavIntent, IntegrationsStatus, NavSection } from '../types/integrations';
import type { Lead } from '../types/leads';
import { formatNumber, formatRelativeDate } from '../utils/formatters';
import {
  AuditScorePill,
  EmailLogStatusBadge,
  JobStatusBadge,
  TemplateTierBadge,
} from '../components/common/HunterBadges';
import { PageHeader } from '../components/common/PageHeader';

interface OverviewPageProps {
  onOpenMobileNav: () => void;
  status: IntegrationsStatus | null;
  onRefreshStatus: () => void;
  onNavigate: (intent: Omit<CrossNavIntent, 'nonce'>) => void;
  activeNav: NavSection;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  onOpenMobileNav,
  status,
  onRefreshStatus,
  onNavigate,
  activeNav,
}) => {
  const [loading, setLoading] = useState(true);
  const [quickQuery, setQuickQuery] = useState('');
  const [hunterStats, setHunterStats] = useState<HunterStats | null>(null);
  const [campaignOverview, setCampaignOverview] = useState<CampaignOverview | null>(null);
  const [recentEmails, setRecentEmails] = useState<SentEmailRecord[]>([]);
  const [scrapeJobs, setScrapeJobs] = useState<ScrapeJob[]>([]);
  const [inboundLeads, setInboundLeads] = useState<Lead[] | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    onRefreshStatus();
    const shouldFetchInbound = status ? status.inbound.configured : false;
    const [hRes, cRes, eRes, sRes, iRes] = await Promise.allSettled([
      hunterApi.stats(),
      campaignsApi.overview(),
      campaignsApi.emails(),
      listScrapeJobs(),
      shouldFetchInbound ? fetchInboundLeads() : Promise.reject(new Error('not_configured')),
    ]);
    if (hRes.status === 'fulfilled') setHunterStats(hRes.value);
    if (cRes.status === 'fulfilled') setCampaignOverview(cRes.value);
    if (eRes.status === 'fulfilled') setRecentEmails(eRes.value.slice(0, 6));
    if (sRes.status === 'fulfilled') setScrapeJobs(sRes.value.slice(0, 6));
    if (iRes.status === 'fulfilled') setInboundLeads(iRes.value.data.leads);
    setLoading(false);
  }, [onRefreshStatus, status?.inbound.configured]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const navTo = (section: NavSection) => onNavigate({ section });

  const handleQuickJump = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickQuery.trim();
    if (!q) return;
    if (q.includes('@')) {
      onNavigate({ section: 'verify', email: q });
    } else if (q.includes('.')) {
      onNavigate({ section: 'domain-search', domain: q });
    } else {
      navTo('outbound');
    }
  };

  const inboundHot = inboundLeads
    ? inboundLeads.filter((l) => (l.stage || '').toLowerCase() === 'hot').length
    : 0;
  const inboundBooked = inboundLeads
    ? inboundLeads.filter((l) => l.call_booked || (l.stage || '').toLowerCase() === 'booked').length
    : 0;

  const totalScrapeLeads = scrapeJobs.reduce((acc, j) => acc + (j.total_leads || 0), 0);
  const totalScrapedBusinesses = scrapeJobs.reduce((acc, j) => acc + (j.businesses_found || 0), 0);

  const dailyPct = campaignOverview?.daily_limit
    ? Math.min(100, Math.round((campaignOverview.sent_today / campaignOverview.daily_limit) * 100))
    : 0;

  const activityData = (hunterStats?.activity || []).map((d) => ({
    day: d.date.slice(5),
    searches: d.searches,
    emails: d.emails_found,
  }));
  const maxEmailsDay = activityData.reduce((mx, d) => Math.max(mx, d.emails), 0);

  const serviceCards: Array<{
    key: string;
    title: string;
    subtitle: string;
    ok: boolean;
    badge: string;
    detail: string;
    target: NavSection;
  }> = [
    {
      key: 'inbound',
      title: 'Inbound CRM',
      subtitle: 'Qualification & Conversations',
      ok: Boolean(status?.inbound.configured),
      badge: status?.inbound.configured ? 'Connected' : 'Token needed',
      detail: inboundLeads
        ? `${formatNumber(inboundLeads.length)} leads · ${inboundHot} hot · ${inboundBooked} booked`
        : status?.inbound.configured
          ? 'Ready to sync'
          : 'Set LEADS_API_TOKEN in .env',
      target: 'inbound',
    },
    {
      key: 'finder',
      title: 'Leads Finder',
      subtitle: 'Google Maps & Website Crawler',
      ok: Boolean(status?.leadsFinder.ok),
      badge: status?.leadsFinder.ok
        ? status.leadsFinder.activeRuns
          ? `${status.leadsFinder.activeRuns} live`
          : 'Running'
        : 'Offline',
      detail: status?.leadsFinder.ok
        ? `${scrapeJobs.length} recent jobs · ${formatNumber(totalScrapeLeads)} qualified leads`
        : status?.leadsFinder.error || 'Port 7860 unreachable',
      target: 'outbound',
    },
    {
      key: 'hunter',
      title: 'Email Hunter',
      subtitle: 'Domain Search, Finder & Verify',
      ok: Boolean(status?.emailHunter.ok),
      badge: status?.emailHunter.ok
        ? status.emailHunter.authenticated
          ? 'Authenticated'
          : 'Auth needed'
        : 'Offline',
      detail: status?.emailHunter.ok
        ? `DB ${status.emailHunter.db} · Queue ${status.emailHunter.redis}`
        : status?.emailHunter.error || 'Port 8010 unreachable',
      target: 'domain-search',
    },
    {
      key: 'campaigns',
      title: 'Campaign Engine',
      subtitle: 'AI Website Audit & SMTP Sender',
      ok: Boolean(status?.campaigns.ok),
      badge: status?.campaigns.ok
        ? status.campaigns.running
          ? 'Sending'
          : 'Ready'
        : 'Offline',
      detail: status?.campaigns.ok
        ? `From ${status.campaigns.sender || 'not set'}`
        : status?.campaigns.error || 'Port 3001 unreachable',
      target: 'campaigns',
    },
  ];

  const todoChecks = (campaignOverview?.checks || []).filter((c) => !c.ok);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA]">
      <PageHeader
        title="BawdicSoft · Control Room"
        description="Unified telemetry across Inbound CRM, Google Maps Scraper, Email Hunter, and Email Campaigns"
        onOpenMobileNav={onOpenMobileNav}
        activeNav={activeNav}
        onSelectNav={navTo}
        actions={
          <>
            <form onSubmit={handleQuickJump} className="hidden sm:flex relative">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Search domain or verify email…"
                className="w-56 pl-8 pr-3 py-1.5 text-xs bg-zinc-50 border border-zinc-200 rounded-lg text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:bg-white focus:border-zinc-900"
              />
            </form>
            <button
              type="button"
              onClick={() => navTo('campaigns')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold shadow-2xs transition-colors"
            >
              <Rocket className="w-3.5 h-3.5" />
              New Campaign
            </button>
            <button
              type="button"
              onClick={() => void loadAll()}
              disabled={loading}
              className="p-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-600 disabled:opacity-50"
              title="Refresh all engines"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </>
        }
      />

      <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 space-y-6 max-w-[1600px] w-full mx-auto">
        {/* Top 4 KPI Cards (Obsidian / Alabaster minimalist aesthetic) */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-zinc-200/80 p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="text-xs font-medium text-zinc-500">Emails discovered</div>
            <div className="text-3xl font-bold tracking-tight text-zinc-950 tabular-nums mt-2">
              {hunterStats ? formatNumber(hunterStats.emails.discovered) : '—'}
            </div>
            <div className="text-[11px] text-zinc-400 mt-1.5">
              {hunterStats
                ? `${formatNumber(hunterStats.domains.scanned)} domains scanned · ${formatNumber(hunterStats.emails.mail_capable)} mail-capable`
                : 'Email Hunter intelligence'}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-zinc-200/80 p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="text-xs font-medium text-zinc-500">Scraped leads</div>
            <div className="text-3xl font-bold tracking-tight text-zinc-950 tabular-nums mt-2">
              {formatNumber(totalScrapeLeads)}
            </div>
            <div className="text-[11px] text-zinc-400 mt-1.5">
              {formatNumber(totalScrapedBusinesses)} businesses scanned across {scrapeJobs.length} runs
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-zinc-200/80 p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="text-xs font-medium text-zinc-500">Campaign outreach</div>
            <div className="text-3xl font-bold tracking-tight text-zinc-950 tabular-nums mt-2">
              {campaignOverview ? formatNumber(campaignOverview.sent_total) : '—'}
            </div>
            <div className="text-[11px] text-zinc-400 mt-1.5">
              {campaignOverview
                ? `${campaignOverview.sent_today}/${campaignOverview.daily_limit} today · ${campaignOverview.previewed} previews`
                : 'Outreach engine'}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-zinc-200/80 p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="text-xs font-medium text-zinc-500">Inbound leads</div>
            <div className="text-3xl font-bold tracking-tight text-zinc-950 tabular-nums mt-2">
              {inboundLeads ? formatNumber(inboundLeads.length) : '—'}
            </div>
            <div className="text-[11px] text-zinc-400 mt-1.5">
              {inboundLeads
                ? `${inboundHot} hot · ${inboundBooked} calls booked`
                : 'Set LEADS_API_TOKEN to sync'}
            </div>
          </div>
        </section>

        {/* Connected Engine Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {serviceCards.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => navTo(s.target)}
              className="text-left bg-white rounded-2xl border border-zinc-200/80 hover:border-zinc-900 p-4 transition-all group"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-zinc-950 flex items-center gap-1.5">
                    {s.title}
                    <ArrowRight className="w-3 h-3 text-zinc-300 group-hover:text-zinc-950 group-hover:translate-x-0.5 transition-all" />
                  </div>
                  <div className="text-[11px] text-zinc-500">{s.subtitle}</div>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${
                    s.ok
                      ? 'bg-zinc-950 text-white border-zinc-950'
                      : 'bg-zinc-100 text-zinc-600 border-zinc-200'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      s.ok ? 'bg-emerald-400' : 'bg-amber-500'
                    }`}
                  />
                  {s.badge}
                </span>
              </div>
              <div className="mt-3 text-xs text-zinc-600 truncate">{s.detail}</div>
            </button>
          ))}
        </section>

        {/* Main 2-Column Split (matching Screenshot 3: Sequences/Readiness Left + Monochrome Bar Chart Right) */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: Pipeline Progress & Readiness */}
          <div className="lg:col-span-6 bg-white rounded-2xl border border-zinc-200/80 p-5 flex flex-col justify-between space-y-5">
            <div>
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-zinc-950">Outreach Pipeline &amp; Readiness</h2>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Active lead lists, score-band mix, and SMTP pre-flight checks
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navTo('lead-lists')}
                  className="text-xs font-semibold text-zinc-950 hover:underline"
                >
                  Lead lists →
                </button>
              </div>

              {/* Monochrome Horizontal Progress Bars (like Screenshot 3) */}
              <div className="mt-5 space-y-4">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-zinc-950">Daily Sending Quota</span>
                    <span className="text-zinc-500 tabular-nums">
                      {campaignOverview
                        ? `${campaignOverview.sent_today} of ${campaignOverview.daily_limit} sent`
                        : '—'}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-zinc-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-zinc-950 transition-all"
                      style={{ width: `${Math.max(dailyPct, campaignOverview?.sent_today ? 4 : 0)}%` }}
                    />
                  </div>
                </div>

                {(['low', 'medium', 'high'] as const).map((tier) => {
                  const count = campaignOverview?.by_template?.[tier] ?? 0;
                  const total = Math.max(
                    1,
                    (campaignOverview?.by_template?.low ?? 0) +
                      (campaignOverview?.by_template?.medium ?? 0) +
                      (campaignOverview?.by_template?.high ?? 0)
                  );
                  const pct = Math.round((count / total) * 100);
                  const label =
                    tier === 'low'
                      ? 'Low AI Visibility (<50)'
                      : tier === 'medium'
                        ? 'Medium AI Visibility (50–69)'
                        : 'High AI Visibility (70+)';
                  return (
                    <div key={tier}>
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-medium text-zinc-700">{label}</span>
                        <span className="text-zinc-500 tabular-nums">
                          {count} sent · <b className="text-zinc-950">{pct}%</b>
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-zinc-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-zinc-950 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Setup Checks */}
            <div className="pt-4 border-t border-zinc-100 grid grid-cols-2 gap-2">
              {(campaignOverview?.checks || []).map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() =>
                    navTo(
                      c.key === 'leads'
                        ? 'lead-lists'
                        : c.key === 'templates'
                          ? 'templates'
                          : 'settings'
                    )
                  }
                  className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200/80 px-3 py-2 text-xs hover:bg-zinc-50 transition-colors"
                >
                  <span className="flex items-center gap-1.5 truncate text-zinc-700">
                    {c.ok ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    )}
                    <span className="truncate">{c.label}</span>
                  </span>
                  {!c.ok && <span className="text-[10px] font-bold text-zinc-950">Fix</span>}
                </button>
              ))}
              {!campaignOverview && (
                <div className="col-span-2 text-xs text-zinc-400">
                  Start the Campaign Engine backend to view setup checks.
                </div>
              )}
            </div>
          </div>

          {/* Right: Monochrome Bar Chart + Dark Pill Footer (matching Screenshot 3) */}
          <div className="lg:col-span-6 bg-white rounded-2xl border border-zinc-200/80 p-5 flex flex-col justify-between space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-zinc-950">Email Discovery Activity</h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Published addresses discovered per day (peak day highlighted)
                </p>
              </div>
              <button
                type="button"
                onClick={() => navTo('domain-search')}
                className="text-xs font-semibold text-zinc-950 hover:underline"
              >
                Domain Search →
              </button>
            </div>

            <div className="h-56 w-full min-w-0">
              {activityData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart data={activityData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" vertical={false} />
                    <XAxis
                      dataKey="day"
                      tick={{ fontSize: 11, fill: '#71717a' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#71717a' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: '#f4f4f5' }}
                      contentStyle={{
                        backgroundColor: '#09090b',
                        borderColor: '#09090b',
                        color: '#ffffff',
                        borderRadius: '0.75rem',
                        fontSize: '12px',
                      }}
                      itemStyle={{ color: '#ffffff' }}
                      labelStyle={{ color: '#a1a1aa' }}
                    />
                    <Bar dataKey="emails" name="Emails found" radius={[6, 6, 0, 0]}>
                      {activityData.map((entry) => (
                        <Cell
                          key={entry.day}
                          fill={entry.emails > 0 && entry.emails === maxEmailsDay ? '#09090b' : '#d4d4d8'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-xs text-zinc-400">
                  {status?.emailHunter.ok ? 'No 14-day scan activity yet.' : 'Email Hunter offline.'}
                </div>
              )}
            </div>

            {/* Dark Obsidian Pill Summary Strip */}
            <div className="rounded-xl bg-zinc-950 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-2 font-medium text-zinc-300">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                {todoChecks.length === 0 && campaignOverview
                  ? 'All systems armed for outreach'
                  : `${todoChecks.length} setup item(s) remaining`}
              </span>
              <span className="font-mono text-zinc-200 tabular-nums">
                {hunterStats
                  ? `${formatNumber(hunterStats.verifications_run)} verifications · ${formatNumber(hunterStats.jobs.completed_last_24h)} scans/24h`
                  : 'BawdicSoft Telemetry'}
              </span>
            </div>
          </div>
        </section>

        {/* Bottom Recent Tables */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Recent Scrapes */}
          <div className="bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MapPinned className="w-4 h-4 text-zinc-900" />
                <h3 className="text-sm font-bold text-zinc-950">Recent Scrapes</h3>
              </div>
              <button
                type="button"
                onClick={() => navTo('outbound')}
                className="text-xs font-semibold text-zinc-600 hover:text-zinc-950"
              >
                Open →
              </button>
            </div>
            <div className="divide-y divide-zinc-100">
              {scrapeJobs.length === 0 ? (
                <div className="p-6 text-center text-xs text-zinc-400">No scrape runs yet.</div>
              ) : (
                scrapeJobs.slice(0, 5).map((j) => (
                  <button
                    key={j.job_id}
                    type="button"
                    onClick={() => navTo('outbound')}
                    className="w-full text-left px-5 py-3 hover:bg-zinc-50 transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-zinc-900 truncate">
                        {j.query.replace(/\n/g, ', ')}
                        {j.locations?.length ? ` · ${j.locations.join(', ')}` : ''}
                      </div>
                      <div className="text-[11px] text-zinc-500 mt-0.5 tabular-nums">
                        {j.total_leads ?? 0} leads · {j.emails_found ?? 0} emails ·{' '}
                        {formatRelativeDate(j.created_at)}
                      </div>
                    </div>
                    <JobStatusBadge status={j.status} />
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Recent Domain Scans */}
          <div className="bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-zinc-900" />
                <h3 className="text-sm font-bold text-zinc-950">Recent Domains</h3>
              </div>
              <button
                type="button"
                onClick={() => navTo('domain-search')}
                className="text-xs font-semibold text-zinc-600 hover:text-zinc-950"
              >
                Explore →
              </button>
            </div>
            <div className="divide-y divide-zinc-100">
              {!hunterStats?.recent_searches?.length ? (
                <div className="p-6 text-center text-xs text-zinc-400">No domains scanned yet.</div>
              ) : (
                hunterStats.recent_searches.slice(0, 5).map((d) => (
                  <button
                    key={d.domain}
                    type="button"
                    onClick={() => onNavigate({ section: 'domain-search', domain: d.domain })}
                    className="w-full text-left px-5 py-3 hover:bg-zinc-50 transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-zinc-900 truncate">{d.domain}</div>
                      <div className="text-[11px] text-zinc-500 truncate mt-0.5">
                        {d.company_name || 'Company'} · {formatRelativeDate(d.last_scanned_at)}
                      </div>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-zinc-100 text-zinc-800 text-[11px] font-semibold tabular-nums shrink-0">
                      {d.email_count}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Recent Outreach */}
          <div className="bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-zinc-900" />
                <h3 className="text-sm font-bold text-zinc-950">Outreach Activity</h3>
              </div>
              <button
                type="button"
                onClick={() => navTo('sent-emails')}
                className="text-xs font-semibold text-zinc-600 hover:text-zinc-950"
              >
                All logs →
              </button>
            </div>
            <div className="divide-y divide-zinc-100">
              {recentEmails.length === 0 ? (
                <div className="p-6 text-center text-xs text-zinc-400">No campaign emails yet.</div>
              ) : (
                recentEmails.slice(0, 5).map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => navTo('sent-emails')}
                    className="w-full text-left px-5 py-3 hover:bg-zinc-50 transition-colors flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-zinc-900 truncate">
                        {e.business_name || e.domain}
                      </div>
                      <div className="text-[11px] text-zinc-500 truncate mt-0.5">{e.email}</div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {e.score && <AuditScorePill score={e.score} />}
                      {e.template && <TemplateTierBadge tier={e.template} />}
                      <EmailLogStatusBadge status={e.status} />
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
