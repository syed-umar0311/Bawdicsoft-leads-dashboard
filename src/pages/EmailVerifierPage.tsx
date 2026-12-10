import React, { Fragment, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  Download,
  Loader2,
  MailCheck,
  ShieldCheck,
} from 'lucide-react';
import {
  CheckBadge,
  VERIFICATION_LABEL,
  VerificationBadge,
} from '../components/common/HunterBadges';
import { PageHeader } from '../components/common/PageHeader';
import { hunterApi } from '../services/hunterApi';
import { downloadCsv } from '../services/scraperApi';
import type { Verification, VerificationStatus, VerifyBulkResponse } from '../types/hunter';
import type { CrossNavIntent, NavSection } from '../types/integrations';
import { formatNumber } from '../utils/formatters';

interface EmailVerifierPageProps {
  onOpenMobileNav: () => void;
  activeNav: NavSection;
  onNavigate: (intent: Omit<CrossNavIntent, 'nonce'>) => void;
  initialEmail?: string;
}

const SIGNALS: Array<[keyof Verification['signals'], string, string]> = [
  ['syntax', 'Syntax', 'RFC-valid email syntax'],
  ['dns', 'Domain', 'Domain resolves in DNS'],
  ['mx', 'Mail servers', 'Valid public MX records'],
  ['smtp', 'Mailbox (SMTP)', 'Optional probe (off by default)'],
];

function parseList(text: string): string[] {
  return text
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function escapeCsvCell(raw: string): string {
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export const EmailVerifierPage: React.FC<EmailVerifierPageProps> = ({
  onOpenMobileNav,
  activeNav,
  onNavigate,
  initialEmail,
}) => {
  const [tab, setTab] = useState<'single' | 'bulk'>('single');

  // Single verify state
  const [email, setEmail] = useState(initialEmail ?? '');
  const [singleLoading, setSingleLoading] = useState(false);
  const [singleError, setSingleError] = useState<string | null>(null);
  const [singleResult, setSingleResult] = useState<Verification | null>(null);

  // Bulk verify state
  const [bulkText, setBulkText] = useState('');
  const [limit, setLimit] = useState(100);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkResult, setBulkResult] = useState<VerifyBulkResponse | null>(null);
  const [openRow, setOpenRow] = useState<number | null>(null);

  useEffect(() => {
    hunterApi
      .settings()
      .then((s) => setLimit(Number(s.crawler.verify_bulk_max ?? 100)))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (initialEmail) {
      setTab('single');
      setEmail(initialEmail);
      setSingleLoading(true);
      setSingleError(null);
      hunterApi
        .verify(initialEmail)
        .then(setSingleResult)
        .catch((err) => setSingleError(err instanceof Error ? err.message : 'Verification failed.'))
        .finally(() => setSingleLoading(false));
    }
  }, [initialEmail]);

  const handleSingleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || singleLoading) return;
    setSingleLoading(true);
    setSingleError(null);
    try {
      setSingleResult(await hunterApi.verify(email.trim()));
    } catch (err) {
      setSingleError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setSingleLoading(false);
    }
  };

  const list = useMemo(() => parseList(bulkText), [bulkText]);
  const uniqueCount = useMemo(() => new Set(list.map((s) => s.toLowerCase())).size, [list]);
  const tooMany = uniqueCount > limit;

  const handleBulkRun = async () => {
    if (uniqueCount === 0 || tooMany || bulkLoading) return;
    setBulkLoading(true);
    setBulkError(null);
    try {
      setBulkResult(await hunterApi.verifyBulk(list));
      setOpenRow(null);
    } catch (err) {
      setBulkError(err instanceof Error ? err.message : 'Bulk verification failed.');
    } finally {
      setBulkLoading(false);
    }
  };

  const exportBulkCsv = () => {
    if (!bulkResult) return;
    const headers = [
      'Input',
      'Email',
      'Status',
      'Syntax',
      'Domain',
      'Mail servers',
      'SMTP',
      'Disposable',
      'Role address',
      'MX hosts',
      'Notes',
    ];
    const lines = [
      headers.map(escapeCsvCell).join(','),
      ...bulkResult.results.map((v) =>
        [
          v.input,
          v.email ?? '',
          VERIFICATION_LABEL[v.overall_status],
          v.signals.syntax,
          v.signals.dns,
          v.signals.mx,
          v.signals.smtp,
          v.is_disposable ? 'yes' : 'no',
          v.is_role_based ? 'yes' : 'no',
          v.mx_hosts.join(' '),
          v.notes.join(' '),
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];
    downloadCsv('verification-results.csv', lines.join('\r\n'));
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA]">
      <PageHeader
        title="BawdicSoft · Email Verifier"
        description="Syntax, DNS, MX server, disposable provider & role-address verification"
        onOpenMobileNav={onOpenMobileNav}
        activeNav={activeNav}
        onSelectNav={(section) => onNavigate({ section })}
        actions={
          <div className="inline-flex items-center rounded-full bg-zinc-100 border border-zinc-200 p-0.5">
            <button
              type="button"
              onClick={() => setTab('single')}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                tab === 'single' ? 'bg-zinc-950 text-white' : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              Single Address
            </button>
            <button
              type="button"
              onClick={() => setTab('bulk')}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                tab === 'bulk' ? 'bg-zinc-950 text-white' : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              Bulk List
            </button>
          </div>
        }
      />

      <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 space-y-5 max-w-[1600px] w-full mx-auto">
        {tab === 'single' ? (
          <>
            <form
              onSubmit={handleSingleSubmit}
              className="bg-white rounded-2xl border border-zinc-200/80 p-5 flex flex-col sm:flex-row sm:items-end gap-3"
            >
              <div className="flex-1">
                <label htmlFor="ev-email" className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Email address
                </label>
                <input
                  id="ev-email"
                  type="text"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="jane.smith@example.com"
                  className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:bg-white focus:border-zinc-950"
                />
              </div>
              <button
                type="submit"
                disabled={singleLoading || !email.trim()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold disabled:opacity-50"
              >
                {singleLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ShieldCheck className="w-4 h-4" />
                )}
                Verify Email
              </button>
            </form>

            {singleError && (
              <div className="rounded-2xl border border-red-200 bg-red-50 p-4 flex items-start gap-2.5 text-xs text-red-800">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{singleError}</span>
              </div>
            )}

            {singleResult && (
              <div className="bg-white rounded-2xl border border-zinc-200/80 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs text-zinc-500 font-mono">
                      {singleResult.email ?? singleResult.input}
                    </div>
                    <div className="mt-1.5">
                      <VerificationBadge status={singleResult.overall_status} />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                        singleResult.is_disposable
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : 'bg-zinc-100 text-zinc-700 border-zinc-200'
                      }`}
                    >
                      {singleResult.is_disposable ? 'Disposable provider' : 'Not disposable'}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium border bg-zinc-100 text-zinc-700 border-zinc-200">
                      {singleResult.is_role_based ? 'Role inbox' : 'Personal-style'}
                    </span>
                    {singleResult.catch_all !== null && (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium border bg-zinc-100 text-zinc-700 border-zinc-200">
                        {singleResult.catch_all ? 'Catch-all server' : 'Rejects unknown'}
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                  {SIGNALS.map(([key, label, help]) => (
                    <div key={key} className="rounded-xl border border-zinc-200/80 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-zinc-900">{label}</span>
                        <CheckBadge status={singleResult.signals[key]} />
                      </div>
                      <p className="text-[11px] text-zinc-500 mt-1.5">{help}</p>
                    </div>
                  ))}
                </div>

                {singleResult.mx_hosts.length > 0 && (
                  <div className="text-xs text-zinc-600">
                    Mail servers:{' '}
                    <span className="font-mono text-zinc-900">
                      {singleResult.mx_hosts.join(', ')}
                    </span>
                  </div>
                )}

                <ul className="list-disc pl-5 space-y-1 text-xs text-zinc-600">
                  {singleResult.notes.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="bg-white rounded-2xl border border-zinc-200/80 p-5 space-y-3">
              <label htmlFor="ev-bulk" className="block text-xs font-semibold text-zinc-700">
                Email addresses (one per line, or separated by commas)
              </label>
              <textarea
                id="ev-bulk"
                rows={7}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={'jane@example.com\ninfo@example.org'}
                className="w-full px-3 py-2.5 font-mono text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:bg-white focus:border-zinc-950"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className={`text-xs ${tooMany ? 'text-red-600 font-semibold' : 'text-zinc-500'}`}>
                  {formatNumber(uniqueCount)} unique of at most {formatNumber(limit)}
                  {list.length !== uniqueCount &&
                    ` (${list.length - uniqueCount} duplicate${list.length - uniqueCount === 1 ? '' : 's'} removed)`}
                </span>
                <button
                  type="button"
                  onClick={() => void handleBulkRun()}
                  disabled={bulkLoading || uniqueCount === 0 || tooMany}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold disabled:opacity-50"
                >
                  {bulkLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <MailCheck className="w-4 h-4" />
                  )}
                  Verify {formatNumber(uniqueCount)}
                </button>
              </div>
            </div>

            {bulkError && (
              <div className="rounded-2xl border border-red-200 bg-red-50 p-4 flex items-start gap-2.5 text-xs text-red-800">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{bulkError}</span>
              </div>
            )}

            {bulkResult && (
              <div className="bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
                <div className="px-5 py-4 border-b border-zinc-100 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-zinc-950">
                      {formatNumber(bulkResult.total)} addresses verified
                    </h3>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {(Object.entries(bulkResult.summary) as [VerificationStatus, number][]).map(
                        ([st, n]) => (
                          <span
                            key={st}
                            className="px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-700 text-[11px] font-medium"
                          >
                            {VERIFICATION_LABEL[st]}: {n}
                          </span>
                        )
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={exportBulkCsv}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export CSV
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[640px]">
                    <thead>
                      <tr className="bg-zinc-50/70 border-b border-zinc-200/70 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                        <th className="py-3 pl-4 w-8" />
                        <th className="py-3 px-3">Address</th>
                        <th className="py-3 px-3">Result</th>
                        <th className="py-3 px-3">Domain</th>
                        <th className="py-3 px-4">Mail servers</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 text-xs">
                      {bulkResult.results.map((v, i) => (
                        <Fragment key={`${v.input}-${i}`}>
                          <tr className="hover:bg-zinc-50/80">
                            <td className="py-3 pl-4">
                              <button
                                type="button"
                                onClick={() => setOpenRow(openRow === i ? null : i)}
                                className="p-1 rounded hover:bg-zinc-100 text-zinc-500"
                              >
                                {openRow === i ? (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </td>
                            <td className="py-3 px-3 font-semibold text-zinc-950">
                              {v.email ?? v.input}
                            </td>
                            <td className="py-3 px-3">
                              <VerificationBadge status={v.overall_status} />
                            </td>
                            <td className="py-3 px-3">
                              <CheckBadge status={v.signals.dns} />
                            </td>
                            <td className="py-3 px-4">
                              <CheckBadge status={v.signals.mx} />
                            </td>
                          </tr>
                          {openRow === i && (
                            <tr className="bg-zinc-50/70">
                              <td />
                              <td colSpan={4} className="py-3 px-3">
                                <ul className="list-disc pl-4 space-y-1 text-xs text-zinc-600">
                                  {v.notes.map((n) => (
                                    <li key={n}>{n}</li>
                                  ))}
                                </ul>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
};
