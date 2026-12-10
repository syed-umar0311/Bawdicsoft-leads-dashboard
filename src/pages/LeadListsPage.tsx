import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FileSpreadsheet,
  Loader2,
  MailCheck,
  Play,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { ConfirmModal } from '../components/common/ConfirmModal';
import { VerificationBadge } from '../components/common/HunterBadges';
import { PageHeader } from '../components/common/PageHeader';
import { useToast } from '../components/common/ToastProvider';
import { campaignsApi } from '../services/campaignsApi';
import { hunterApi } from '../services/hunterApi';
import type { LeadFileDetail, LeadFileSummary } from '../types/campaigns';
import type { VerificationStatus } from '../types/hunter';
import type { CrossNavIntent, NavSection } from '../types/integrations';

interface LeadListsPageProps {
  onOpenMobileNav: () => void;
  activeNav: NavSection;
  onNavigate: (intent: Omit<CrossNavIntent, 'nonce'>) => void;
  onLeadFilesCountChange?: (count: number) => void;
}

export const LeadListsPage: React.FC<LeadListsPageProps> = ({
  onOpenMobileNav,
  activeNav,
  onNavigate,
  onLeadFilesCountChange,
}) => {
  const toast = useToast();
  const [files, setFiles] = useState<LeadFileSummary[]>([]);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [detail, setDetail] = useState<LeadFileDetail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [search, setSearch] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [verifying, setVerifying] = useState(false);
  const [verifiedMap, setVerifiedMap] = useState<Record<string, VerificationStatus>>({});
  const inputRef = useRef<HTMLInputElement>(null);

  const loadFiles = useCallback(async () => {
    try {
      const list = await campaignsApi.leadFiles();
      setFiles(list);
      onLeadFilesCountChange?.(list.length);
      setSelectedName((prev) =>
        prev && list.some((f) => f.name === prev) ? prev : list[0]?.name ?? null
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load lead files.');
    }
  }, [onLeadFilesCountChange, toast]);

  useEffect(() => {
    void loadFiles();
  }, [loadFiles]);

  useEffect(() => {
    if (!selectedName) {
      setDetail(null);
      return;
    }
    setLoadingDetail(true);
    setDetailError(null);
    campaignsApi
      .leadFileDetail(selectedName)
      .then((d) => setDetail(d))
      .catch((err) => {
        setDetail(null);
        setDetailError(err instanceof Error ? err.message : 'Could not inspect lead file.');
      })
      .finally(() => setLoadingDetail(false));
  }, [selectedName]);

  const handleUpload = async (file: File) => {
    setUploading(true);
    try {
      const info = await campaignsApi.uploadLeadFile(file);
      toast.success(
        `${info.name} uploaded`,
        `${info.usable} usable leads${info.skipped ? `, ${info.skipped} skipped` : ''}`
      );
      setSelectedName(info.name);
      await loadFiles();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleDelete = async () => {
    if (!detail) return;
    setDeleting(true);
    try {
      await campaignsApi.deleteLeadFile(detail.name);
      toast.success(`${detail.name} deleted`);
      setSelectedName(null);
      setConfirmDeleteOpen(false);
      await loadFiles();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setDeleting(false);
    }
  };

  const handleVerifyList = async () => {
    if (!detail || detail.leads.length === 0) return;
    const emails = Array.from(new Set(detail.leads.map((l) => l.email.toLowerCase()))).slice(0, 100);
    setVerifying(true);
    try {
      const res = await hunterApi.verifyBulk(emails);
      const next: Record<string, VerificationStatus> = { ...verifiedMap };
      for (const r of res.results) {
        if (r.email) next[r.email.toLowerCase()] = r.overall_status;
        next[r.input.toLowerCase()] = r.overall_status;
      }
      setVerifiedMap(next);
      toast.success(`Verified ${res.total} addresses via Email Hunter`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Bulk verification failed.');
    } finally {
      setVerifying(false);
    }
  };

  const filteredLeads = useMemo(() => {
    if (!detail) return [];
    const q = search.trim().toLowerCase();
    if (!q) return detail.leads;
    return detail.leads.filter((l) =>
      `${l.business} ${l.email} ${l.domain} ${l.category}`.toLowerCase().includes(q)
    );
  }, [detail, search]);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA]">
      <PageHeader
        title="BawdicSoft · Campaign Lead Lists"
        description="Upload CSV exports, verify email deliverability with Email Hunter, and launch outreach"
        onOpenMobileNav={onOpenMobileNav}
        activeNav={activeNav}
        onSelectNav={(section) => onNavigate({ section })}
      />

      <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 space-y-5 max-w-[1600px] w-full mx-auto">
        {/* Dropzone */}
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const f = e.dataTransfer.files[0];
            if (f) void handleUpload(f);
          }}
          className={`bg-white rounded-2xl border border-dashed p-7 flex flex-col items-center justify-center gap-2 text-center cursor-pointer transition-colors ${
            dragging ? 'border-zinc-950 bg-zinc-100' : 'border-zinc-300 hover:bg-zinc-50'
          }`}
        >
          {uploading ? (
            <Loader2 className="w-6 h-6 animate-spin text-zinc-700" />
          ) : (
            <Upload className="w-6 h-6 text-zinc-400" />
          )}
          <div className="text-xs font-bold text-zinc-950">
            {uploading ? 'Uploading & detecting columns…' : 'Drop a lead CSV here or click to upload'}
          </div>
          <div className="text-[11px] text-zinc-500 max-w-lg">
            Email and website columns are detected automatically. Rows without an email or with only social URLs are skipped.
          </div>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleUpload(f);
            }}
          />
        </label>

        {/* Split Files + Detail */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Files List */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
            <div className="px-4 py-3.5 border-b border-zinc-100 flex items-center justify-between">
              <h2 className="text-sm font-bold text-zinc-950">Saved CSV Files</h2>
              <span className="text-xs text-zinc-400">{files.length}</span>
            </div>
            {files.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-400">No CSV files yet.</div>
            ) : (
              <div className="divide-y divide-zinc-100">
                {files.map((f) => {
                  const active = f.name === selectedName;
                  return (
                    <button
                      key={f.name}
                      type="button"
                      onClick={() => setSelectedName(f.name)}
                      className={`w-full text-left px-4 py-3 transition-colors ${
                        active ? 'bg-zinc-950 text-white' : 'hover:bg-zinc-50 text-zinc-900'
                      }`}
                    >
                      <div className="text-xs font-semibold break-all">{f.name}</div>
                      <div
                        className={`text-[11px] mt-0.5 ${
                          f.error
                            ? 'text-red-400'
                            : active
                              ? 'text-zinc-300'
                              : 'text-zinc-500'
                        }`}
                      >
                        {f.error ? 'Missing email/website column' : `${f.usable} usable · ${f.skipped} skipped`}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* File Inspector */}
          <div className="lg:col-span-8 bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
            {loadingDetail ? (
              <div className="p-12 text-center text-xs text-zinc-400">Loading lead list…</div>
            ) : detailError ? (
              <div className="p-6 text-xs text-red-700 bg-red-50">{detailError}</div>
            ) : !detail ? (
              <div className="p-12 text-center space-y-2">
                <FileSpreadsheet className="w-7 h-7 text-zinc-300 mx-auto" />
                <p className="text-xs text-zinc-500">Select a lead file to inspect its contacts.</p>
              </div>
            ) : (
              <>
                <div className="px-5 py-4 border-b border-zinc-100 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-zinc-950 break-all">{detail.name}</h2>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      {detail.usable} usable · {detail.leads.filter((l) => l.contacted).length} already contacted · {detail.skipped} skipped
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleVerifyList()}
                      disabled={verifying || detail.leads.length === 0}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700 disabled:opacity-50"
                    >
                      {verifying ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <MailCheck className="w-3.5 h-3.5 text-emerald-600" />
                      )}
                      Verify Emails
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate({ section: 'campaigns', leadFile: detail.name })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Use in Campaign
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteOpen(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {Object.keys(detail.reasons).length > 0 && (
                  <div className="px-5 pt-3 flex flex-wrap gap-1.5">
                    {Object.entries(detail.reasons).map(([reason, count]) => (
                      <span
                        key={reason}
                        className="px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 text-[11px]"
                      >
                        {count} × {reason}
                      </span>
                    ))}
                  </div>
                )}

                <div className="px-5 py-3 border-b border-zinc-100">
                  <div className="relative max-w-sm">
                    <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search business, email, or domain…"
                      className="w-full pl-8 pr-3 py-1.5 text-xs bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:bg-white focus:border-zinc-900"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto max-h-[540px]">
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 bg-zinc-50 border-b border-zinc-200/70 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      <tr>
                        <th className="py-2.5 px-5">Business</th>
                        <th className="py-2.5 px-3">Email</th>
                        <th className="py-2.5 px-3">Website</th>
                        <th className="py-2.5 px-4 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 text-xs">
                      {filteredLeads.map((l, idx) => {
                        const v = verifiedMap[l.email.toLowerCase()];
                        return (
                          <tr key={`${l.email}-${idx}`} className="hover:bg-zinc-50/70">
                            <td className="py-2.5 px-5">
                              <div className="font-semibold text-zinc-950">{l.business || '—'}</div>
                              {l.category && (
                                <div className="text-[11px] text-zinc-500">{l.category}</div>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="text-zinc-800">{l.email}</div>
                              {v && (
                                <div className="mt-1">
                                  <VerificationBadge status={v} />
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              <button
                                type="button"
                                onClick={() =>
                                  onNavigate({ section: 'domain-search', domain: l.domain })
                                }
                                className="text-zinc-700 hover:text-zinc-950 hover:underline font-mono"
                              >
                                {l.domain}
                              </button>
                            </td>
                            <td className="py-2.5 px-4 text-right">
                              {l.contacted && (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-medium">
                                  Contacted
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      {filteredLeads.length === 0 && (
                        <tr>
                          <td colSpan={4} className="py-8 text-center text-zinc-400">
                            No matching leads.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      </main>

      <ConfirmModal
        open={confirmDeleteOpen}
        title="Delete this lead file?"
        description={
          <>
            <b>{detail?.name}</b> will be removed from saved lead lists. Your sent-email history is
            always preserved.
          </>
        }
        confirmLabel="Delete file"
        danger
        busy={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
};
