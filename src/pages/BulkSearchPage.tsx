import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  Download,
  FileSpreadsheet,
  Loader2,
  Send,
  Upload,
} from 'lucide-react';
import { JOB_STATUS_LABEL, JobStatusBadge } from '../components/common/HunterBadges';
import { PageHeader } from '../components/common/PageHeader';
import { PushToCampaignModal } from '../components/common/PushToCampaignModal';
import { useToast } from '../components/common/ToastProvider';
import { hunterApi } from '../services/hunterApi';
import type {
  BulkCreateResponse,
  BulkJobDetail,
  BulkJobSummary,
  InvalidRow,
  JobStatus,
  Paged,
} from '../types/hunter';
import type { CampaignLeadExportRow, CrossNavIntent, NavSection } from '../types/integrations';
import {
  formatBytes,
  formatDuration,
  formatNumber,
  formatPercent,
  formatRelativeDate,
} from '../utils/formatters';

interface BulkSearchPageProps {
  onOpenMobileNav: () => void;
  activeNav: NavSection;
  onNavigate: (intent: Omit<CrossNavIntent, 'nonce'>) => void;
  initialJobId?: number;
  onActiveBulkCountChange?: (count: number) => void;
}

const ACCEPT = '.csv,.txt,.xlsx';
const PAGE_SIZE = 20;

function InvalidRowsPanel({ rows }: { rows: InvalidRow[] }) {
  if (rows.length === 0) return null;
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 space-y-2">
      <div className="text-xs font-bold text-amber-900">
        Skipped invalid rows ({rows.length})
      </div>
      <div className="max-h-40 overflow-y-auto space-y-1 text-[11px] text-amber-800">
        {rows.slice(0, 50).map((r) => (
          <div key={`${r.row}-${r.value}`} className="font-mono">
            Row {r.row}: &ldquo;{r.value}&rdquo; — {r.reason}
          </div>
        ))}
        {rows.length > 50 && <div>…and {rows.length - 50} more</div>}
      </div>
    </div>
  );
}

export const BulkSearchPage: React.FC<BulkSearchPageProps> = ({
  onOpenMobileNav,
  activeNav,
  onNavigate,
  initialJobId,
  onActiveBulkCountChange,
}) => {
  const toast = useToast();
  const [selectedJobId, setSelectedJobId] = useState<number | null>(initialJobId ?? null);

  // List & Upload state
  const [file, setFile] = useState<File | null>(null);
  const [force, setForce] = useState(false);
  const [column, setColumn] = useState('');
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [limits, setLimits] = useState({ bytes: 2_000_000, rows: 1000 });
  const [createdReport, setCreatedReport] = useState<BulkCreateResponse | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [listPage, setListPage] = useState(1);
  const [jobs, setJobs] = useState<Paged<BulkJobSummary> | null>(null);
  const [jobsError, setJobsError] = useState<string | null>(null);

  // Detail state
  const [detailPage, setDetailPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [jobDetail, setJobDetail] = useState<BulkJobDetail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  // Push to Campaigns
  const [pushOpen, setPushOpen] = useState(false);
  const [pushRows, setPushRows] = useState<CampaignLeadExportRow[]>([]);
  const [preparingPush, setPreparingPush] = useState(false);

  useEffect(() => {
    if (initialJobId) setSelectedJobId(initialJobId);
  }, [initialJobId]);

  useEffect(() => {
    hunterApi
      .settings()
      .then((s) =>
        setLimits({
          bytes: Number(s.crawler.upload_max_bytes ?? 2_000_000),
          rows: Number(s.crawler.bulk_max_domains ?? 1000),
        })
      )
      .catch(() => undefined);
  }, []);

  const loadJobs = useCallback(async () => {
    try {
      const res = await hunterApi.bulkJobs(listPage, PAGE_SIZE);
      setJobs(res);
      setJobsError(null);
      const active = res.items.filter((j) => j.status === 'queued' || j.status === 'running').length;
      onActiveBulkCountChange?.(active);
    } catch (err) {
      setJobsError(err instanceof Error ? err.message : 'Could not load bulk jobs.');
    }
  }, [listPage, onActiveBulkCountChange]);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  const anyActiveList = !!jobs?.items.some((j) => j.status === 'queued' || j.status === 'running');
  useEffect(() => {
    if (!anyActiveList) return;
    const t = setInterval(() => void loadJobs(), 3500);
    return () => clearInterval(t);
  }, [anyActiveList, loadJobs]);

  const loadDetail = useCallback(async () => {
    if (!selectedJobId) return;
    try {
      const res = await hunterApi.bulkJob(selectedJobId, {
        page: detailPage,
        size: 50,
        status: statusFilter === 'all' ? undefined : (statusFilter as JobStatus),
      });
      setJobDetail(res);
      setDetailError(null);
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'Could not load bulk job.');
    }
  }, [selectedJobId, detailPage, statusFilter]);

  useEffect(() => {
    if (!selectedJobId) {
      setJobDetail(null);
      return;
    }
    void loadDetail();
  }, [selectedJobId, loadDetail]);

  const activeDetail =
    jobDetail?.status === 'queued' || jobDetail?.status === 'running';
  useEffect(() => {
    if (!activeDetail) return;
    const t = setInterval(() => void loadDetail(), 3000);
    return () => clearInterval(t);
  }, [activeDetail, loadDetail]);

  const pickFile = (f?: File | null) => {
    setUploadError(null);
    if (!f) return;
    if (!/\.(csv|txt|xlsx)$/i.test(f.name)) {
      setUploadError('Choose a .csv, .txt, or .xlsx file.');
      return;
    }
    if (f.size > limits.bytes) {
      setUploadError(`The file exceeds the ${limits.bytes / 1_000_000} MB limit.`);
      return;
    }
    setFile(f);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || uploading) return;
    setUploading(true);
    setUploadError(null);
    try {
      const created = await hunterApi.bulkUpload(file, {
        force,
        column: column.trim() || undefined,
      });
      setCreatedReport(created);
      toast.success(`Bulk job #${created.id} queued`, `${created.total_domains} unique domains`);
      setFile(null);
      if (inputRef.current) inputRef.current.value = '';
      setListPage(1);
      void loadJobs();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Bulk upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleCancelJob = async () => {
    if (!selectedJobId) return;
    setCancelling(true);
    try {
      const res = await hunterApi.cancelBulkJob(selectedJobId);
      toast.info(`Cancelled ${res.cancelled_domains} queued domains.`);
      await loadDetail();
      void loadJobs();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not cancel bulk job.');
    } finally {
      setCancelling(false);
    }
  };

  const handlePushBulkToCampaign = async (id: number) => {
    setPreparingPush(true);
    try {
      const data = await hunterApi.bulkResultsJson(id);
      const rows: CampaignLeadExportRow[] = [];
      for (const dom of data.domains) {
        if (!dom.emails || dom.emails.length === 0) continue;
        // Prefer general/sales or highest confidence email per domain
        const sorted = [...dom.emails].sort((a, b) => b.confidence - a.confidence);
        const best = sorted[0];
        rows.push({
          business_name: dom.domain,
          email: best.email_address,
          website: `https://${dom.domain}`,
          category: best.email_type,
        });
      }
      if (rows.length === 0) {
        toast.info('No discovered emails in this bulk job yet.');
        return;
      }
      setPushRows(rows);
      setPushOpen(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load bulk results.');
    } finally {
      setPreparingPush(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA]">
      <PageHeader
        title={selectedJobId ? `BawdicSoft · Bulk Job #${selectedJobId}` : 'BawdicSoft · Bulk Domain Search'}
        description="Upload spreadsheets of domains to crawl in parallel and push discovered emails into campaigns"
        onOpenMobileNav={onOpenMobileNav}
        activeNav={activeNav}
        onSelectNav={(section) => onNavigate({ section })}
        actions={
          selectedJobId && jobDetail ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setSelectedJobId(null);
                  setJobDetail(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                All Bulk Jobs
              </button>
              {activeDetail && (
                <button
                  type="button"
                  onClick={() => void handleCancelJob()}
                  disabled={cancelling}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-semibold"
                >
                  {cancelling ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Ban className="w-3.5 h-3.5" />
                  )}
                  Cancel
                </button>
              )}
              <button
                type="button"
                onClick={() => void handlePushBulkToCampaign(jobDetail.id)}
                disabled={preparingPush}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold disabled:opacity-50"
              >
                {preparingPush ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                Send to Campaigns
              </button>
            </>
          ) : undefined
        }
      />

      <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 space-y-5 max-w-[1600px] w-full mx-auto">
        {selectedJobId ? (
          <>
            {detailError && (
              <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-800">
                {detailError}
              </div>
            )}
            {jobDetail && (
              <>
                <section className="bg-white rounded-2xl border border-zinc-200/80 p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-sm font-bold text-zinc-950">{jobDetail.filename}</h2>
                        <JobStatusBadge status={jobDetail.status} />
                      </div>
                      <p className="text-xs text-zinc-500 mt-0.5 tabular-nums">
                        {formatNumber(jobDetail.processed_domains)} of{' '}
                        {formatNumber(jobDetail.total_domains)} domains ·{' '}
                        {formatPercent(jobDetail.progress)} ·{' '}
                        {formatDuration(jobDetail.created_at, jobDetail.completed_at)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void hunterApi.downloadBulkResults(jobDetail.id, 'csv')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700"
                      >
                        <Download className="w-3.5 h-3.5" />
                        CSV
                      </button>
                      <button
                        type="button"
                        onClick={() => void hunterApi.downloadBulkResults(jobDetail.id, 'xlsx')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Excel
                      </button>
                      <button
                        type="button"
                        onClick={() => void hunterApi.downloadBulkResults(jobDetail.id, 'json')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700"
                      >
                        JSON
                      </button>
                    </div>
                  </div>

                  <div className="h-2 rounded-full bg-zinc-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-zinc-950 transition-all"
                      style={{ width: `${Math.round(jobDetail.progress * 100)}%` }}
                    />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                    {[
                      ['Completed', jobDetail.successful_domains],
                      ['Partial', jobDetail.partial_domains],
                      ['Failed', jobDetail.failed_domains],
                      ['Cancelled', jobDetail.cancelled_domains],
                      ['Reused', jobDetail.reused_domains],
                      ['Duplicates', jobDetail.duplicate_rows],
                    ].map(([lbl, val]) => (
                      <div key={String(lbl)} className="rounded-xl border border-zinc-200/80 p-3">
                        <div className="text-[11px] text-zinc-500">{lbl}</div>
                        <div className="text-lg font-bold text-zinc-950 tabular-nums mt-0.5">
                          {formatNumber(Number(val))}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-zinc-100 flex items-center justify-between">
                    <h3 className="text-sm font-bold text-zinc-950">Domains</h3>
                    <select
                      value={statusFilter}
                      onChange={(e) => {
                        setStatusFilter(e.target.value);
                        setDetailPage(1);
                      }}
                      className="px-2.5 py-1.5 text-xs bg-white border border-zinc-200 rounded-lg"
                    >
                      <option value="all">All statuses</option>
                      {Object.entries(JOB_STATUS_LABEL).map(([val, lbl]) => (
                        <option key={val} value={val}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[680px]">
                      <thead>
                        <tr className="bg-zinc-50/70 border-b border-zinc-200/70 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                          <th className="py-3 px-5">Domain</th>
                          <th className="py-3 px-3">Status</th>
                          <th className="py-3 px-3 text-right">Pages</th>
                          <th className="py-3 px-3 text-right">Emails</th>
                          <th className="py-3 px-3">Time</th>
                          <th className="py-3 px-4">Note</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100 text-xs">
                        {jobDetail.domains.map((d) => (
                          <tr key={d.job_id} className="hover:bg-zinc-50/80">
                            <td className="py-3 px-5">
                              <button
                                type="button"
                                onClick={() =>
                                  onNavigate({ section: 'domain-search', domain: d.domain })
                                }
                                className="font-semibold text-zinc-950 hover:underline"
                              >
                                {d.domain}
                              </button>
                            </td>
                            <td className="py-3 px-3">
                              <JobStatusBadge status={d.status} />
                            </td>
                            <td className="py-3 px-3 text-right tabular-nums">
                              {formatNumber(d.pages_crawled)}
                            </td>
                            <td className="py-3 px-3 text-right font-bold tabular-nums text-zinc-950">
                              {formatNumber(d.emails_found)}
                            </td>
                            <td className="py-3 px-3 text-zinc-500">
                              {d.reused_from_job_id
                                ? 'Reused'
                                : formatDuration(d.started_at, d.completed_at)}
                            </td>
                            <td className="py-3 px-4 text-zinc-500 max-w-xs truncate">
                              {d.error_message ??
                                (d.reused_from_job_id ? `Scan #${d.reused_from_job_id}` : '')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <InvalidRowsPanel rows={jobDetail.invalid_rows} />
              </>
            )}
          </>
        ) : (
          <>
            {/* Upload Card */}
            <form
              onSubmit={handleUpload}
              className="bg-white rounded-2xl border border-zinc-200/80 p-5 space-y-4"
            >
              <div>
                <h2 className="text-sm font-bold text-zinc-950">Upload a list of domains</h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  CSV, TXT, or Excel up to {limits.bytes / 1_000_000} MB and{' '}
                  {formatNumber(limits.rows)} rows.
                </p>
              </div>

              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  pickFile(e.dataTransfer.files[0]);
                }}
                className={`flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-8 text-center text-xs cursor-pointer transition-colors ${
                  dragging ? 'border-zinc-950 bg-zinc-100' : 'border-zinc-300 hover:bg-zinc-50'
                }`}
              >
                <FileSpreadsheet className="w-6 h-6 text-zinc-400" />
                {file ? (
                  <span className="font-semibold text-zinc-950">
                    {file.name}{' '}
                    <span className="text-zinc-500 font-normal">({formatBytes(file.size)})</span>
                  </span>
                ) : (
                  <span className="text-zinc-500">
                    Drop a CSV/Excel file here, or click to browse
                  </span>
                )}
                <input
                  ref={inputRef}
                  type="file"
                  accept={ACCEPT}
                  className="sr-only"
                  onChange={(e) => pickFile(e.target.files?.[0])}
                />
              </label>

              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="flex flex-wrap items-end gap-4">
                  <div>
                    <label htmlFor="bs-col" className="block text-xs font-semibold text-zinc-700 mb-1">
                      Column name (optional)
                    </label>
                    <input
                      id="bs-col"
                      type="text"
                      value={column}
                      onChange={(e) => setColumn(e.target.value)}
                      placeholder="auto-detect"
                      className="w-44 px-3 py-1.5 text-xs bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:bg-white focus:border-zinc-950"
                    />
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-zinc-700 pb-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={force}
                      onChange={(e) => setForce(e.target.checked)}
                      className="w-3.5 h-3.5 rounded border-zinc-300 text-zinc-950"
                    />
                    Re-scan domains checked in last 24h
                  </label>
                </div>
                <button
                  type="submit"
                  disabled={!file || uploading}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold disabled:opacity-50"
                >
                  {uploading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  Start Bulk Search
                </button>
              </div>

              {uploadError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 flex items-center gap-2 text-xs text-red-800">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{uploadError}</span>
                </div>
              )}
            </form>

            {createdReport && (
              <div className="bg-white rounded-2xl border border-zinc-200/80 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <button
                      type="button"
                      onClick={() => setSelectedJobId(createdReport.id)}
                      className="text-sm font-bold text-zinc-950 hover:underline"
                    >
                      {createdReport.filename} accepted (#{createdReport.id})
                    </button>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      {createdReport.total_rows} rows · {createdReport.total_domains} unique domains ·{' '}
                      {createdReport.duplicate_rows} duplicates · {createdReport.invalid_count} invalid ·{' '}
                      {createdReport.queued_domains} queued · {createdReport.reused_domains} reused
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedJobId(createdReport.id)}
                    className="px-3 py-1.5 rounded-lg bg-zinc-950 text-white text-xs font-semibold"
                  >
                    Open Job
                  </button>
                </div>
                <InvalidRowsPanel rows={createdReport.invalid_rows} />
              </div>
            )}

            {/* Bulk Jobs Table */}
            <section className="bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-zinc-100 flex items-center justify-between">
                <h2 className="text-sm font-bold text-zinc-950">Bulk Jobs</h2>
                <span className="text-xs text-zinc-400">
                  {jobs ? `${jobs.total} total` : 'Loading…'}
                </span>
              </div>

              {jobsError && (
                <div className="p-4 text-xs text-red-700 bg-red-50">{jobsError}</div>
              )}

              {jobs && jobs.items.length === 0 ? (
                <div className="p-10 text-center text-xs text-zinc-400">No bulk jobs yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[720px]">
                    <thead>
                      <tr className="bg-zinc-50/70 border-b border-zinc-200/70 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                        <th className="py-3 px-5">File</th>
                        <th className="py-3 px-3">Status</th>
                        <th className="py-3 px-3 min-w-[160px]">Progress</th>
                        <th className="py-3 px-3">Results</th>
                        <th className="py-3 px-3">Started</th>
                        <th className="py-3 px-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 text-xs">
                      {jobs?.items.map((j) => (
                        <tr key={j.id} className="hover:bg-zinc-50/80">
                          <td className="py-3 px-5">
                            <button
                              type="button"
                              onClick={() => setSelectedJobId(j.id)}
                              className="font-semibold text-zinc-950 hover:underline text-left"
                            >
                              {j.filename}
                            </button>
                            <div className="text-[11px] text-zinc-400">#{j.id}</div>
                          </td>
                          <td className="py-3 px-3">
                            <JobStatusBadge status={j.status} />
                          </td>
                          <td className="py-3 px-3">
                            <div className="h-1.5 rounded-full bg-zinc-100 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-zinc-950"
                                style={{ width: `${Math.round(j.progress * 100)}%` }}
                              />
                            </div>
                            <div className="text-[11px] text-zinc-500 mt-1 tabular-nums">
                              {formatNumber(j.processed_domains)} / {formatNumber(j.total_domains)}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-zinc-600 tabular-nums">
                            {formatNumber(j.successful_domains + j.partial_domains)} ok ·{' '}
                            {formatNumber(j.failed_domains)} failed
                          </td>
                          <td className="py-3 px-3 text-zinc-500">
                            {formatRelativeDate(j.created_at)}
                          </td>
                          <td className="py-3 px-5 text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedJobId(j.id)}
                              className="px-2.5 py-1 rounded-lg bg-zinc-950 text-white text-[11px] font-semibold hover:bg-zinc-800"
                            >
                              Inspect
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </main>

      <PushToCampaignModal
        open={pushOpen}
        defaultFilename={`bulk-${jobDetail?.id ?? 'results'}-leads.csv`}
        rows={pushRows}
        sourceLabel={`${pushRows.length} domains with discovered emails`}
        onClose={() => setPushOpen(false)}
        onSuccess={(leadFile, openCampaigns) => {
          if (openCampaigns) onNavigate({ section: 'campaigns', leadFile });
        }}
      />
    </div>
  );
};
