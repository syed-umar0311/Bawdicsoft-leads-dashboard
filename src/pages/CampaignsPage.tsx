import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  Play,
  RefreshCw,
  Rocket,
  Square,
} from 'lucide-react';
import { ConfirmModal } from '../components/common/ConfirmModal';
import {
  AuditScorePill,
  CampaignStageBadge,
  TemplateTierBadge,
} from '../components/common/HunterBadges';
import { PageHeader } from '../components/common/PageHeader';
import { useToast } from '../components/common/ToastProvider';
import { campaignsApi } from '../services/campaignsApi';
import type {
  CampaignMode,
  CampaignOverview,
  CampaignRun,
  LeadFileSummary,
} from '../types/campaigns';
import type { CrossNavIntent, NavSection } from '../types/integrations';
import { formatNumber } from '../utils/formatters';

interface CampaignsPageProps {
  onOpenMobileNav: () => void;
  activeNav: NavSection;
  onNavigate: (intent: Omit<CrossNavIntent, 'nonce'>) => void;
  initialLeadFile?: string;
  onCountsChange?: (counts: { leadFiles?: number; sent?: number }) => void;
}

const MODES: Array<{ id: CampaignMode; title: string; desc: string }> = [
  {
    id: 'preview',
    title: 'Preview only',
    desc: 'Audits each website and generates email previews. Nothing is sent.',
  },
  {
    id: 'test',
    title: 'Send tests to me',
    desc: 'Emails every preview to your test inbox so you can inspect live delivery.',
  },
  {
    id: 'send',
    title: 'Send to leads',
    desc: 'Sends personalized emails from your mailbox. Already-contacted leads are skipped.',
  },
];

export const CampaignsPage: React.FC<CampaignsPageProps> = ({
  onOpenMobileNav,
  activeNav,
  onNavigate,
  initialLeadFile,
  onCountsChange,
}) => {
  const toast = useToast();

  const [overview, setOverview] = useState<CampaignOverview | null>(null);
  const [files, setFiles] = useState<LeadFileSummary[]>([]);
  const [run, setRun] = useState<CampaignRun | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [selectedFile, setSelectedFile] = useState(initialLeadFile ?? '');
  const [mode, setMode] = useState<CampaignMode>('preview');
  const [testTo, setTestTo] = useState('');
  const [limit, setLimit] = useState('');
  const [refreshCache, setRefreshCache] = useState(false);

  const [starting, setStarting] = useState(false);
  const [confirmSendOpen, setConfirmSendOpen] = useState(false);
  const [confirmStopOpen, setConfirmStopOpen] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));

  const wasRunningRef = useRef(false);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialLeadFile) setSelectedFile(initialLeadFile);
  }, [initialLeadFile]);

  const loadStatic = useCallback(async () => {
    try {
      const [ov, leadFiles, settings] = await Promise.all([
        campaignsApi.overview(),
        campaignsApi.leadFiles(),
        campaignsApi.settings().catch(() => null),
      ]);
      setOverview(ov);
      const validFiles = leadFiles.filter((f) => !f.error);
      setFiles(validFiles);
      onCountsChange?.({ leadFiles: leadFiles.length, sent: ov.sent_total });
      setSelectedFile((prev) =>
        prev && validFiles.some((f) => f.name === prev)
          ? prev
          : initialLeadFile && validFiles.some((f) => f.name === initialLeadFile)
            ? initialLeadFile
            : validFiles[0]?.name || ''
      );
      if (settings?.smtp?.user) {
        setTestTo((prev) => prev || settings.smtp.user);
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Campaign Engine unreachable.');
    } finally {
      setLoading(false);
    }
  }, [initialLeadFile, onCountsChange]);

  const pollRun = useCallback(async () => {
    try {
      const next = await campaignsApi.runStatus();
      setRun(next);
      if (wasRunningRef.current && !next.running) {
        void loadStatic();
        if (next.error) toast.error('Campaign stopped', next.error);
        else toast.success('Campaign run finished');
      }
      wasRunningRef.current = Boolean(next.running);
    } catch {
      // ignore transient errors during dev server restart
    }
  }, [loadStatic, toast]);

  useEffect(() => {
    void loadStatic();
    void pollRun();
  }, [loadStatic, pollRun]);

  useEffect(() => {
    const ms = run?.running ? 1000 : 4000;
    const timer = setInterval(() => void pollRun(), ms);
    return () => clearInterval(timer);
  }, [run?.running, pollRun]);

  useEffect(() => {
    if (!run?.waiting_until) return;
    const t = setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, [run?.waiting_until]);

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [run?.log?.length]);

  const chosenFile = useMemo(
    () => files.find((f) => f.name === selectedFile),
    [files, selectedFile]
  );

  const plannedCount = useMemo(() => {
    const usable = chosenFile?.usable ?? 0;
    const lim = parseInt(limit, 10);
    return lim > 0 ? Math.min(usable, lim) : usable;
  }, [chosenFile, limit]);

  const executeStart = async () => {
    if (!selectedFile || run?.running || starting) return;
    setStarting(true);
    try {
      const next = await campaignsApi.startRun({
        file: selectedFile,
        mode,
        test_to: testTo.trim(),
        limit: parseInt(limit, 10) || 0,
        refresh: refreshCache,
      });
      setRun(next);
      wasRunningRef.current = true;
      toast.success(mode === 'preview' ? 'Preview run started' : 'Campaign started');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not start campaign.');
    } finally {
      setStarting(false);
      setConfirmSendOpen(false);
    }
  };

  const handleStop = async () => {
    setStopping(true);
    try {
      const next = await campaignsApi.stopRun();
      setRun(next);
      toast.info('Stop requested — current site will finish first');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not stop run.');
    } finally {
      setStopping(false);
      setConfirmStopOpen(false);
    }
  };

  const runLeads = run?.leads || [];
  const doneCount = runLeads.filter((l) =>
    ['sent', 'previewed', 'failed'].includes(l.stage)
  ).length;
  const sentCount = runLeads.filter((l) => l.stage === 'sent').length;
  const previewCount = runLeads.filter((l) => l.stage === 'previewed').length;
  const failCount = runLeads.filter((l) => l.stage === 'failed').length;
  const pct = run?.total ? Math.round((doneCount / run.total) * 100) : run?.running ? 0 : 100;
  const currentLead = run?.current != null ? runLeads[run.current] : null;
  const waitLeft = run?.waiting_until ? Math.max(0, Math.round(run.waiting_until - nowSec)) : 0;

  const todoChecks = (overview?.checks || []).filter((c) => !c.ok);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA]">
      <PageHeader
        title="BawdicSoft · Email Campaigns"
        description="Audit lead websites for AI visibility, generate score cards, and send personalized outreach"
        onOpenMobileNav={onOpenMobileNav}
        activeNav={activeNav}
        onSelectNav={(section) => onNavigate({ section })}
        actions={
          <>
            <button
              type="button"
              onClick={() => onNavigate({ section: 'lead-lists' })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Lead Lists ({files.length})
            </button>
            <button
              type="button"
              onClick={() => void loadStatic()}
              disabled={loading}
              className="p-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-600"
              title="Refresh"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </>
        }
      />

      <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 space-y-5 max-w-[1600px] w-full mx-auto">
        {error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 flex items-start gap-3 text-xs text-red-800">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">Campaign Engine Unavailable</div>
              <div className="mt-0.5">{error}</div>
            </div>
          </div>
        )}

        {/* Top 4 KPI Cards (matching Screenshot 3) */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-zinc-200/80 p-5">
            <div className="text-xs font-medium text-zinc-500">Emails sent</div>
            <div className="text-3xl font-bold tracking-tight text-zinc-950 tabular-nums mt-2">
              {overview ? formatNumber(overview.sent_total) : '—'}
            </div>
            <div className="text-[11px] text-zinc-400 mt-1">
              From {overview?.sender || 'not configured'}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-zinc-200/80 p-5">
            <div className="text-xs font-medium text-zinc-500">Sent today</div>
            <div className="text-3xl font-bold tracking-tight text-zinc-950 tabular-nums mt-2">
              {overview ? `${overview.sent_today}/${overview.daily_limit}` : '—'}
            </div>
            <div className="text-[11px] text-zinc-400 mt-1">Daily SMTP quota</div>
          </div>

          <div className="bg-white rounded-2xl border border-zinc-200/80 p-5">
            <div className="text-xs font-medium text-zinc-500">Avg. AI visibility score</div>
            <div className="text-3xl font-bold tracking-tight text-zinc-950 tabular-nums mt-2">
              {overview?.avg_score !== null && overview?.avg_score !== undefined
                ? `${overview.avg_score}/100`
                : '—'}
            </div>
            <div className="text-[11px] text-zinc-400 mt-1">Across sent campaigns</div>
          </div>

          <div className="bg-white rounded-2xl border border-zinc-200/80 p-5">
            <div className="text-xs font-medium text-zinc-500">Previews &amp; tests</div>
            <div className="text-3xl font-bold tracking-tight text-zinc-950 tabular-nums mt-2">
              {overview ? formatNumber(overview.previewed + overview.tests) : '—'}
            </div>
            <div className="text-[11px] text-zinc-400 mt-1">
              {overview
                ? `${overview.previewed} previews · ${overview.tests} tests · ${overview.failed} failed`
                : 'Log history'}
            </div>
          </div>
        </section>

        {/* Setup Warning Strip if incomplete */}
        {todoChecks.length > 0 && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-amber-900">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Finish setup before sending live emails:{' '}
                <b>{todoChecks.map((c) => c.label).join(', ')}</b>
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                onNavigate({
                  section:
                    todoChecks[0].key === 'leads'
                      ? 'lead-lists'
                      : todoChecks[0].key === 'templates'
                        ? 'templates'
                        : 'settings',
                })
              }
              className="px-3 py-1 rounded-lg bg-zinc-950 text-white text-xs font-semibold"
            >
              Fix Setup
            </button>
          </div>
        )}

        {/* Main 2-Column Layout: Launch Form + Live Progress Console */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Launch Form */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-zinc-200/80 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-zinc-950">Launch Campaign Run</h2>
              <button
                type="button"
                onClick={() => onNavigate({ section: 'lead-lists' })}
                className="text-xs font-semibold text-zinc-600 hover:text-zinc-950"
              >
                Manage CSVs →
              </button>
            </div>

            {files.length === 0 ? (
              <div className="rounded-xl border border-dashed border-zinc-300 p-8 text-center space-y-3">
                <FileSpreadsheet className="w-7 h-7 text-zinc-300 mx-auto" />
                <p className="text-xs text-zinc-500">
                  Upload a lead CSV (or push leads from Outbound Scraper / Domain Search) first.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate({ section: 'lead-lists' })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-950 text-white text-xs font-semibold"
                >
                  Upload Leads
                </button>
              </div>
            ) : (
              <>
                <div>
                  <label htmlFor="cmp-file" className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Lead list
                  </label>
                  <select
                    id="cmp-file"
                    value={selectedFile}
                    onChange={(e) => setSelectedFile(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg text-zinc-950 focus:outline-none focus:border-zinc-950"
                  >
                    {files.map((f) => (
                      <option key={f.name} value={f.name}>
                        {f.name} · {f.usable} usable leads
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="text-xs font-semibold text-zinc-700 mb-1.5">Execution mode</div>
                  <div className="space-y-2">
                    {MODES.map((m) => {
                      const active = mode === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setMode(m.id)}
                          className={`w-full text-left rounded-xl border p-3 transition-all ${
                            active
                              ? 'border-zinc-950 bg-zinc-950 text-white'
                              : 'border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-900'
                          }`}
                        >
                          <div className="text-xs font-bold">{m.title}</div>
                          <div
                            className={`text-[11px] mt-0.5 ${
                              active ? 'text-zinc-300' : 'text-zinc-500'
                            }`}
                          >
                            {m.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {mode === 'test' && (
                  <div>
                    <label htmlFor="cmp-test" className="block text-xs font-semibold text-zinc-700 mb-1.5">
                      Send test emails to
                    </label>
                    <input
                      id="cmp-test"
                      type="email"
                      value={testTo}
                      onChange={(e) => setTestTo(e.target.value)}
                      placeholder="you@company.com"
                      className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:bg-white focus:border-zinc-950"
                    />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="cmp-limit" className="block text-xs font-semibold text-zinc-700 mb-1.5">
                      Limit (optional)
                    </label>
                    <input
                      id="cmp-limit"
                      type="number"
                      min={0}
                      value={limit}
                      onChange={(e) => setLimit(e.target.value)}
                      placeholder="All leads"
                      className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-lg tabular-nums focus:outline-none focus:bg-white focus:border-zinc-950"
                    />
                  </div>
                  <div className="flex flex-col justify-end pb-2">
                    <label className="inline-flex items-center gap-2 text-xs text-zinc-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={refreshCache}
                        onChange={(e) => setRefreshCache(e.target.checked)}
                        className="w-3.5 h-3.5 rounded border-zinc-300 text-zinc-950"
                      />
                      Ignore 30-day audit cache
                    </label>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={starting || Boolean(run?.running) || !selectedFile}
                  onClick={() => {
                    if (mode === 'send') setConfirmSendOpen(true);
                    else void executeStart();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  {starting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Play className="w-4 h-4 fill-current" />
                  )}
                  {mode === 'preview'
                    ? `Preview ${plannedCount} email${plannedCount === 1 ? '' : 's'}`
                    : mode === 'test'
                      ? `Send ${plannedCount} test email${plannedCount === 1 ? '' : 's'}`
                      : `Send to ${plannedCount} lead${plannedCount === 1 ? '' : 's'}`}
                </button>
                <p className="text-[11px] text-zinc-400 text-center">
                  Sending pauses 1–3 min between emails and stops automatically at your daily limit.
                </p>
              </>
            )}
          </div>

          {/* Live Run Progress Console */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-100 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-zinc-950">Live Campaign Progress</h2>
                <p className="text-xs text-zinc-500">
                  {run?.mode
                    ? `${run.mode.toUpperCase()} · ${run.file || ''}`
                    : 'No campaign currently running'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                    run?.running
                      ? 'bg-zinc-950 text-white border-zinc-950'
                      : run?.error
                        ? 'bg-red-50 text-red-700 border-red-200'
                        : 'bg-zinc-100 text-zinc-700 border-zinc-200'
                  }`}
                >
                  {run?.running && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  )}
                  {run?.running
                    ? run.stopping
                      ? 'Stopping…'
                      : 'Running'
                    : run?.error
                      ? 'Stopped'
                      : run?.mode
                        ? 'Finished'
                        : 'Idle'}
                </span>
                {run?.running && (
                  <button
                    type="button"
                    onClick={() => setConfirmStopOpen(true)}
                    disabled={run.stopping || stopping}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 disabled:opacity-50"
                  >
                    <Square className="w-3 h-3 fill-current" />
                    Stop
                  </button>
                )}
              </div>
            </div>

            {!run?.mode ? (
              <div className="p-14 text-center space-y-2">
                <Rocket className="w-8 h-8 text-zinc-300 mx-auto" />
                <p className="text-xs text-zinc-500">
                  Start a preview, test, or live campaign run on the left to watch website audits and emails execute in real time.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="px-5 pt-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xl font-bold text-zinc-950 tabular-nums">
                      {doneCount}{' '}
                      <span className="text-xs font-medium text-zinc-400">
                        / {run.total || 0} done
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold tabular-nums">
                        {sentCount} sent
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-700 font-semibold tabular-nums">
                        {previewCount} preview
                      </span>
                      {failCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-700 font-semibold tabular-nums">
                          {failCount} failed
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="h-2 rounded-full bg-zinc-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-zinc-950 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  {run.running && currentLead && (
                    <div className="rounded-xl bg-zinc-950 text-white px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400 shrink-0" />
                        {run.waiting_until ? (
                          <span>
                            Cooldown before next email ·{' '}
                            <b className="font-mono">
                              {Math.floor(waitLeft / 60)}:{String(waitLeft % 60).padStart(2, '0')}
                            </b>
                          </span>
                        ) : (
                          <span className="truncate">
                            <b className="capitalize">{currentLead.stage}</b> {currentLead.domain}{' '}
                            <span className="text-zinc-400">({currentLead.email})</span>
                          </span>
                        )}
                      </div>
                      <CheckCircle2 className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                    </div>
                  )}

                  {run.error && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                      {run.error}
                    </div>
                  )}
                </div>

                {runLeads.length > 0 && (
                  <div className="overflow-x-auto max-h-72 border-t border-zinc-100">
                    <table className="w-full text-left border-collapse">
                      <thead className="sticky top-0 bg-zinc-50 border-b border-zinc-200/70 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                        <tr>
                          <th className="py-2.5 pl-5 pr-2 w-8">#</th>
                          <th className="py-2.5 px-3">Website</th>
                          <th className="py-2.5 px-3">Score</th>
                          <th className="py-2.5 px-3">Template</th>
                          <th className="py-2.5 px-4">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100 text-xs">
                        {runLeads.map((l, i) => (
                          <tr key={`${l.email}-${i}`} className="hover:bg-zinc-50/70">
                            <td className="py-2.5 pl-5 pr-2 text-zinc-400 tabular-nums">{i + 1}</td>
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-zinc-950">
                                {l.business || l.domain}
                              </div>
                              <div className="text-[11px] text-zinc-500">{l.email}</div>
                            </td>
                            <td className="py-2.5 px-3">
                              <AuditScorePill score={l.score} />
                            </td>
                            <td className="py-2.5 px-3">
                              {l.template ? (
                                <TemplateTierBadge tier={l.template} />
                              ) : (
                                <span className="text-zinc-300">—</span>
                              )}
                            </td>
                            <td className="py-2.5 px-4" title={l.note || ''}>
                              <CampaignStageBadge stage={l.stage} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div
                  ref={logRef}
                  className="bg-zinc-950 text-zinc-300 p-4 font-mono text-[11px] space-y-1 max-h-48 overflow-y-auto"
                >
                  {(run.log || []).length === 0 ? (
                    <div className="text-zinc-500">Activity logs will stream here…</div>
                  ) : (
                    (run.log || []).map((entry, idx) => (
                      <div
                        key={idx}
                        className={
                          entry.level === 'error'
                            ? 'text-rose-400'
                            : entry.level === 'warn'
                              ? 'text-amber-300'
                              : entry.level === 'muted'
                                ? 'text-zinc-500'
                                : 'text-zinc-200'
                        }
                      >
                        <span className="text-zinc-500 mr-2">
                          {new Date(entry.time * 1000).toLocaleTimeString()}
                        </span>
                        {entry.text}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      </main>

      <ConfirmModal
        open={confirmSendOpen}
        title="Send real outreach emails?"
        description={
          <>
            This will audit websites and send real emails to <b>{selectedFile}</b>
            {limit ? ` (first ${limit})` : ''} from{' '}
            <b>{overview?.sender || 'your configured mailbox'}</b>. Already-contacted leads are
            skipped.
          </>
        }
        confirmLabel="Yes, start sending"
        busy={starting}
        onConfirm={() => void executeStart()}
        onCancel={() => setConfirmSendOpen(false)}
      />

      <ConfirmModal
        open={confirmStopOpen}
        title="Stop this campaign?"
        description="The website currently being audited finishes first. Unprocessed leads can be run in a later campaign."
        confirmLabel="Stop campaign"
        danger
        busy={stopping}
        onConfirm={() => void handleStop()}
        onCancel={() => setConfirmStopOpen(false)}
      />
    </div>
  );
};
