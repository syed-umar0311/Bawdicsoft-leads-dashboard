import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, Info, Mail, RefreshCw, Search, X } from 'lucide-react';
import {
  AuditScorePill,
  EmailLogStatusBadge,
  TemplateTierBadge,
} from '../components/common/HunterBadges';
import { PageHeader } from '../components/common/PageHeader';
import { useToast } from '../components/common/ToastProvider';
import { campaignsApi } from '../services/campaignsApi';
import type { SentEmailRecord } from '../types/campaigns';
import type { CrossNavIntent, NavSection } from '../types/integrations';
import { formatRelativeDate } from '../utils/formatters';

interface OutreachLogPageProps {
  onOpenMobileNav: () => void;
  activeNav: NavSection;
  onNavigate: (intent: Omit<CrossNavIntent, 'nonce'>) => void;
}

type LogTab = 'all' | 'sent' | 'test_sent' | 'previewed' | 'failed';

export const OutreachLogPage: React.FC<OutreachLogPageProps> = ({
  onOpenMobileNav,
  activeNav,
  onNavigate,
}) => {
  const toast = useToast();
  const [records, setRecords] = useState<SentEmailRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<LogTab>('all');
  const [q, setQ] = useState('');

  const [selected, setSelected] = useState<SentEmailRecord | null>(null);
  const [htmlCopy, setHtmlCopy] = useState<string | null>(null);
  const [loadingHtml, setLoadingHtml] = useState(false);

  const loadEmails = useCallback(async () => {
    setLoading(true);
    try {
      setRecords(await campaignsApi.emails());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load outreach log.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadEmails();
  }, [loadEmails]);

  const openEmail = async (rec: SentEmailRecord) => {
    setSelected(rec);
    setHtmlCopy(null);
    if (!rec.has_copy) return;
    setLoadingHtml(true);
    try {
      setHtmlCopy(await campaignsApi.emailHtml(rec.id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load email copy.');
    } finally {
      setLoadingHtml(false);
    }
  };

  const tabs: Array<{ id: LogTab; label: string; pred: (r: SentEmailRecord) => boolean }> = [
    { id: 'all', label: 'All', pred: () => true },
    { id: 'sent', label: 'Sent', pred: (r) => r.status === 'sent' },
    { id: 'test_sent', label: 'Tests', pred: (r) => r.status === 'test_sent' },
    { id: 'previewed', label: 'Previews', pred: (r) => r.status === 'previewed' },
    { id: 'failed', label: 'Failed', pred: (r) => r.status.endsWith('failed') },
  ];

  const filtered = useMemo(() => {
    const activePred = tabs.find((t) => t.id === tab)?.pred ?? (() => true);
    const query = q.trim().toLowerCase();
    return records
      .filter(activePred)
      .filter(
        (r) =>
          !query ||
          `${r.business_name} ${r.email} ${r.domain} ${r.note}`.toLowerCase().includes(query)
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [records, tab, q]);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA]">
      <PageHeader
        title="BawdicSoft · Outreach Log"
        description="Every email sent, tested, or previewed — click any row to inspect the rendered email and score card"
        onOpenMobileNav={onOpenMobileNav}
        activeNav={activeNav}
        onSelectNav={(section) => onNavigate({ section })}
        actions={
          <button
            type="button"
            onClick={() => void loadEmails()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        }
      />

      <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1600px] w-full mx-auto">
        <section className="bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
          <div className="px-5 py-4 border-b border-zinc-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {tabs.map((t) => {
                const count = records.filter(t.pred).length;
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                      active
                        ? 'bg-zinc-950 text-white'
                        : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
                    }`}
                  >
                    {t.label}{' '}
                    <span className={active ? 'text-zinc-300' : 'text-zinc-400'}>{count}</span>
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search business, email, domain…"
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:bg-white focus:border-zinc-900"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead>
                <tr className="bg-zinc-50/70 border-b border-zinc-200/70 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  <th className="py-3 px-5">When</th>
                  <th className="py-3 px-3">Business</th>
                  <th className="py-3 px-3">Email</th>
                  <th className="py-3 px-3">AI Score</th>
                  <th className="py-3 px-3">Template</th>
                  <th className="py-3 px-5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-xs">
                {filtered.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => void openEmail(r)}
                    className="hover:bg-zinc-50/80 cursor-pointer"
                  >
                    <td className="py-3 px-5 text-zinc-500 whitespace-nowrap">
                      {formatRelativeDate(r.time)}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-zinc-950">
                        {r.business_name || r.domain}
                      </div>
                      <div className="text-[11px] text-zinc-400">{r.domain}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="text-zinc-800">{r.email}</div>
                      {r.status === 'test_sent' && r.note && (
                        <div className="text-[11px] text-zinc-400">{r.note}</div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <AuditScorePill score={r.score} />
                    </td>
                    <td className="py-3 px-3">
                      {r.template ? (
                        <TemplateTierBadge tier={r.template} />
                      ) : (
                        <span className="text-zinc-300">—</span>
                      )}
                    </td>
                    <td className="py-3 px-5">
                      <EmailLogStatusBadge status={r.status} />
                    </td>
                  </tr>
                ))}
                {!loading && filtered.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-zinc-400">
                      <Mail className="w-7 h-7 mx-auto mb-2 text-zinc-300" />
                      No emails recorded matching these filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* Email Copy Preview Drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
            onClick={() => setSelected(null)}
          />
          <aside className="relative z-10 w-full max-w-2xl bg-white h-full shadow-2xl border-l border-zinc-200 flex flex-col">
            <div className="px-6 py-4 border-b border-zinc-200 flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <EmailLogStatusBadge status={selected.status} />
                  {selected.template && <TemplateTierBadge tier={selected.template} />}
                  {selected.score && <AuditScorePill score={selected.score} />}
                </div>
                <h3 className="text-base font-bold text-zinc-950">
                  {selected.business_name || selected.domain}
                </h3>
                <p className="text-xs text-zinc-500">{formatRelativeDate(selected.time)}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-2 rounded-lg text-zinc-500 hover:bg-zinc-100"
                aria-label="Close preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <dl className="grid grid-cols-2 gap-3 rounded-xl bg-zinc-50 border border-zinc-200/80 p-4 text-xs">
                <div>
                  <dt className="text-zinc-400">Lead Email</dt>
                  <dd className="font-semibold text-zinc-900 mt-0.5">{selected.email}</dd>
                </div>
                <div>
                  <dt className="text-zinc-400">Website</dt>
                  <dd className="mt-0.5">
                    <a
                      href={selected.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-zinc-900 hover:underline"
                    >
                      {selected.domain}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </dd>
                </div>
                {selected.note && (
                  <div className="col-span-2">
                    <dt className="text-zinc-400">Note</dt>
                    <dd className="text-zinc-800 mt-0.5">{selected.note}</dd>
                  </div>
                )}
              </dl>

              {!selected.has_copy ? (
                <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 flex items-center gap-2.5 text-xs text-zinc-600">
                  <Info className="w-4 h-4 text-zinc-400 shrink-0" />
                  No saved HTML copy for this log row.
                </div>
              ) : loadingHtml ? (
                <div className="h-96 rounded-xl bg-zinc-100 animate-pulse" />
              ) : htmlCopy ? (
                <iframe
                  title="Email copy preview"
                  sandbox="allow-popups allow-same-origin"
                  srcDoc={htmlCopy}
                  className="w-full min-h-[560px] rounded-xl border border-zinc-200 bg-white"
                />
              ) : null}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
