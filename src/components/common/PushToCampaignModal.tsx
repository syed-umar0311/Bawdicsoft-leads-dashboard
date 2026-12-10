import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, FileSpreadsheet, Loader2, Send, X } from 'lucide-react';
import { campaignsApi } from '../../services/campaignsApi';
import { buildCampaignCsv } from '../../services/integrationsApi';
import type { CampaignLeadExportRow } from '../../types/integrations';
import { useToast } from './ToastProvider';

interface PushToCampaignModalProps {
  open: boolean;
  defaultFilename: string;
  rows: CampaignLeadExportRow[];
  sourceLabel: string;
  onClose: () => void;
  onSuccess: (filename: string, openCampaigns: boolean) => void;
}

export const PushToCampaignModal: React.FC<PushToCampaignModalProps> = ({
  open,
  defaultFilename,
  rows,
  sourceLabel,
  onClose,
  onSuccess,
}) => {
  const toast = useToast();
  const [filename, setFilename] = useState(defaultFilename);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setFilename(defaultFilename);
      setError(null);
      setUploading(false);
    }
  }, [open, defaultFilename]);

  const validRows = useMemo(() => {
    const seen = new Set<string>();
    const out: CampaignLeadExportRow[] = [];
    for (const r of rows) {
      const email = (r.email || '').trim().toLowerCase();
      const website = (r.website || '').trim();
      if (!email || !website || seen.has(email)) continue;
      seen.add(email);
      out.push({ ...r, email, website });
    }
    return out;
  }, [rows]);

  if (!open) return null;

  const submit = async (openCampaigns: boolean) => {
    if (validRows.length === 0) return;
    setUploading(true);
    setError(null);
    try {
      const csv = buildCampaignCsv(validRows);
      const safeName = (filename.trim() || defaultFilename).replace(/[^A-Za-z0-9._ -]/g, '_');
      const finalName = safeName.toLowerCase().endsWith('.csv') ? safeName : `${safeName}.csv`;
      const result = await campaignsApi.uploadLeadCsvText(finalName, csv);
      toast.success(
        `Saved ${result.name} to Campaign Lead Lists`,
        `${result.usable} usable leads ready for website AI audit & outreach.`
      );
      onSuccess(result.name, openCampaigns);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to push leads to Campaign Engine.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div
        className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs"
        onClick={uploading ? undefined : onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4 h-4 text-indigo-600" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Send Leads to Email Campaigns</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Exports {sourceLabel} into your BawdicSoft Email Campaign Engine for AI website auditing and outreach.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={uploading}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 grid grid-cols-3 gap-3 text-center">
          <div>
            <div className="text-[11px] text-slate-500">Source rows</div>
            <div className="text-base font-bold text-slate-900 tabular-nums">{rows.length}</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Unique usable</div>
            <div className="text-base font-bold text-emerald-700 tabular-nums">{validRows.length}</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Skipped (no email/site)</div>
            <div className="text-base font-bold text-slate-500 tabular-nums">
              {Math.max(0, rows.length - validRows.length)}
            </div>
          </div>
        </div>

        <div>
          <label htmlFor="push-csv-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Campaign Lead List Filename
          </label>
          <input
            id="push-csv-name"
            type="text"
            value={filename}
            onChange={(e) => setFilename(e.target.value)}
            disabled={uploading}
            className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
            placeholder="campaign-leads.csv"
          />
          <p className="text-[11px] text-slate-400 mt-1">
            Social-only URLs (Facebook/Instagram) and duplicate emails are automatically filtered out by the campaign engine.
          </p>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            disabled={uploading}
            className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => submit(false)}
            disabled={uploading || validRows.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 bg-zinc-100 text-zinc-900 text-xs font-semibold hover:bg-zinc-200 disabled:opacity-50"
          >
            {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
            Save to Lead Lists
          </button>
          <button
            type="button"
            onClick={() => submit(true)}
            disabled={uploading || validRows.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800 disabled:opacity-50"
          >
            {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            Save &amp; Launch Campaign
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
