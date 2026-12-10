import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CircleHelp,
  ExternalLink,
  Loader2,
  MailCheck,
  Send,
  Sparkles,
  UserSearch,
} from 'lucide-react';
import { CopyButton } from '../components/common/CopyButton';
import {
  ClassificationBadge,
  JobStatusBadge,
  METHOD_LABEL,
  VerificationBadge,
} from '../components/common/HunterBadges';
import { PageHeader } from '../components/common/PageHeader';
import { PushToCampaignModal } from '../components/common/PushToCampaignModal';
import { useToast } from '../components/common/ToastProvider';
import { hunterApi } from '../services/hunterApi';
import type {
  DiscoveryMethod,
  FinderResponse,
  FinderResult,
  HunterJobDetail,
  Verification,
} from '../types/hunter';
import type { CampaignLeadExportRow, CrossNavIntent, NavSection } from '../types/integrations';
import { formatNumber, formatPercent, formatRelativeDate, shortUrl } from '../utils/formatters';

interface EmailFinderPageProps {
  onOpenMobileNav: () => void;
  activeNav: NavSection;
  onNavigate: (intent: Omit<CrossNavIntent, 'nonce'>) => void;
  initialDomain?: string;
  initialFirst?: string;
  initialLast?: string;
}

function ResultCard({
  result,
  domain,
  onInspectDomain,
  onSendToCampaign,
}: {
  result: FinderResult;
  domain: string;
  onInspectDomain: (d: string) => void;
  onSendToCampaign: (email: string) => void;
}) {
  const toast = useToast();
  const [verification, setVerification] = useState<Verification | null>(null);
  const [verifying, setVerifying] = useState(false);
  const ev = result.evidence;

  const verify = async () => {
    if (!result.email) return;
    setVerifying(true);
    try {
      setVerification(await hunterApi.verify(result.email));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setVerifying(false);
    }
  };

  if (result.classification === 'unknown') {
    return (
      <div className="bg-white rounded-2xl border border-zinc-200/80 p-5 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <CircleHelp className="w-4 h-4 text-zinc-400" />
          <span className="text-sm font-bold text-zinc-950">No address can be given</span>
          <ClassificationBadge classification="unknown" />
        </div>
        <p className="text-xs text-zinc-600">
          {String(ev.reason ?? 'Not enough published evidence on this domain.')}
        </p>
        <button
          type="button"
          onClick={() => onInspectDomain(domain)}
          className="text-xs font-semibold text-zinc-950 underline"
        >
          See what {domain} publishes in Domain Search →
        </button>
      </div>
    );
  }

  const predicted = result.classification === 'pattern_predicted';
  const examples =
    (predicted
      ? (ev.examples as Array<{ email: string; name: string; source_url: string | null }> | undefined)
      : undefined) ?? [];

  return (
    <div className="bg-white rounded-2xl border border-zinc-200/80 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ClassificationBadge classification={result.classification} />
          <span className="text-xs text-zinc-500 tabular-nums">
            Confidence {result.confidence}/100
          </span>
        </div>
        {result.email && (
          <button
            type="button"
            onClick={() => onSendToCampaign(result.email!)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-950 text-white text-xs font-semibold hover:bg-zinc-800"
          >
            <Send className="w-3 h-3" />
            Add to Campaign
          </button>
        )}
      </div>

      <div className="flex items-center gap-2">
        <span className="text-xl sm:text-2xl font-bold text-zinc-950 break-all">
          {result.email}
        </span>
        {result.email && <CopyButton value={result.email} />}
      </div>

      <p className="text-xs text-zinc-600">
        {predicted
          ? 'Not published directly on the site — generated from the company’s detected email pattern.'
          : String(
              ev.basis
                ? `Published on the company's website: ${String(ev.basis)}.`
                : 'Published on the company’s website.'
            )}
      </p>

      {predicted && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 flex items-start gap-2.5 text-xs text-amber-900">
          <Sparkles className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">Pattern predicted — verify before sending</div>
            <div className="mt-0.5">
              Format <code className="font-mono">{String(ev.pattern)}</code> matches{' '}
              {String(ev.evidence_count)} of {String(ev.sample_size)} published addresses (
              {formatPercent(Number(ev.share ?? 0))}).
            </div>
          </div>
        </div>
      )}

      {result.sources.length > 0 && (
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
            Found on
          </div>
          <ul className="space-y-1.5 text-xs">
            {result.sources.map((s) => (
              <li key={s.source_url}>
                <a
                  href={s.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-zinc-900 hover:underline"
                >
                  {shortUrl(s.source_url)}
                  <ExternalLink className="w-3 h-3" />
                </a>
                <span className="text-zinc-500">
                  {' '}
                  · {METHOD_LABEL[s.discovery_method as DiscoveryMethod] ?? s.discovery_method} ·{' '}
                  {formatRelativeDate(s.found_at)}
                </span>
                {s.context_snippet && (
                  <p className="text-zinc-500 mt-0.5">“{s.context_snippet}”</p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {examples.length > 0 && (
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
            Published examples learned from
          </div>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs">
            {examples.slice(0, 6).map((x) => (
              <li key={x.email} className="truncate">
                <span className="font-medium text-zinc-900">{x.email}</span>
                <span className="text-zinc-500"> — {x.name}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-zinc-100">
        <button
          type="button"
          onClick={() => void verify()}
          disabled={verifying}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700 disabled:opacity-50"
        >
          {verifying ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <MailCheck className="w-3.5 h-3.5" />
          )}
          Verify address
        </button>
        {verification && (
          <>
            <VerificationBadge status={verification.overall_status} />
            <span className="text-xs text-zinc-500">{verification.notes[0]}</span>
          </>
        )}
      </div>
    </div>
  );
}

export const EmailFinderPage: React.FC<EmailFinderPageProps> = ({
  onOpenMobileNav,
  activeNav,
  onNavigate,
  initialDomain,
  initialFirst,
  initialLast,
}) => {
  const [first, setFirst] = useState(initialFirst ?? '');
  const [last, setLast] = useState(initialLast ?? '');
  const [domain, setDomain] = useState(initialDomain ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<FinderResponse | null>(null);
  const [job, setJob] = useState<HunterJobDetail | null>(null);
  const [pushOpen, setPushOpen] = useState(false);
  const [pushRows, setPushRows] = useState<CampaignLeadExportRow[]>([]);

  useEffect(() => {
    if (initialDomain) setDomain(initialDomain);
    if (initialFirst) setFirst(initialFirst);
    if (initialLast) setLast(initialLast);
  }, [initialDomain, initialFirst, initialLast]);

  const find = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await hunterApi.findEmail(first.trim(), last.trim(), domain.trim());
      setResponse(res);
      setJob(res.status === 'scanning' && res.job_id ? await hunterApi.job(res.job_id) : null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Email lookup failed.');
      setResponse(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!job) return;
    const timer = setInterval(async () => {
      try {
        const next = await hunterApi.job(job.id);
        setJob(next);
        if (next.status !== 'queued' && next.status !== 'running') {
          setJob(null);
          void find();
        }
      } catch {
        // ignore transient errors
      }
    }, 2500);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job]);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void find();
  };

  const ready = Boolean(first.trim() && last.trim() && domain.trim());

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA]">
      <PageHeader
        title="BawdicSoft · Email Finder"
        description="Locate a decision-maker's verified or format-derived address at any company"
        onOpenMobileNav={onOpenMobileNav}
        activeNav={activeNav}
        onSelectNav={(section) => onNavigate({ section })}
      />

      <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 space-y-5 max-w-[1600px] w-full mx-auto">
        <form
          onSubmit={onSubmit}
          className="bg-white rounded-2xl border border-zinc-200/80 p-5 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
        >
          <div className="md:col-span-3">
            <label htmlFor="ef-first" className="block text-xs font-semibold text-zinc-700 mb-1.5">
              First name
            </label>
            <input
              id="ef-first"
              type="text"
              value={first}
              onChange={(e) => setFirst(e.target.value)}
              placeholder="Ada"
              className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:bg-white focus:border-zinc-950"
            />
          </div>
          <div className="md:col-span-3">
            <label htmlFor="ef-last" className="block text-xs font-semibold text-zinc-700 mb-1.5">
              Last name
            </label>
            <input
              id="ef-last"
              type="text"
              value={last}
              onChange={(e) => setLast(e.target.value)}
              placeholder="Lovelace"
              className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:bg-white focus:border-zinc-950"
            />
          </div>
          <div className="md:col-span-4">
            <label htmlFor="ef-domain" className="block text-xs font-semibold text-zinc-700 mb-1.5">
              Company domain
            </label>
            <input
              id="ef-domain"
              type="text"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              placeholder="example.com"
              className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:bg-white focus:border-zinc-950"
            />
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={!ready || loading || !!job}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold disabled:opacity-50"
            >
              {loading || job ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <UserSearch className="w-4 h-4" />
              )}
              Find email
            </button>
          </div>
        </form>

        {error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 flex items-start gap-2.5 text-xs text-red-800">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {job && (
          <div className="bg-white rounded-2xl border border-zinc-200/80 p-5 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-zinc-950">
              Scanning {job.domain} first <JobStatusBadge status={job.status} />
            </div>
            <p className="text-xs text-zinc-500">
              {response?.domain} has no recent scan. {formatNumber(job.pages_crawled)} pages crawled so far — the lookup will complete automatically when the scan finishes.
            </p>
          </div>
        )}

        {response && response.status === 'completed' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-8 space-y-4">
              {response.results.map((r, i) => (
                <ResultCard
                  key={`${r.email}-${i}`}
                  result={r}
                  domain={response.domain}
                  onInspectDomain={(d) => onNavigate({ section: 'domain-search', domain: d })}
                  onSendToCampaign={(email) => {
                    setPushRows([
                      {
                        business_name: response.domain,
                        email,
                        website: `https://${response.domain}`,
                        contact_name: `${first} ${last}`.trim(),
                      },
                    ]);
                    setPushOpen(true);
                  }}
                />
              ))}
            </div>
            <div className="lg:col-span-4 space-y-4">
              {response.person && (
                <div className="bg-white rounded-2xl border border-zinc-200/80 p-4 space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Listed on company site
                  </div>
                  <div className="text-sm font-bold text-zinc-950">{response.person.full_name}</div>
                  {response.person.designation && (
                    <div className="text-xs text-zinc-700">{response.person.designation}</div>
                  )}
                  {response.person.department && (
                    <div className="text-xs text-zinc-500">{response.person.department}</div>
                  )}
                  <a
                    href={response.person.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-zinc-900 font-medium hover:underline pt-1"
                  >
                    {shortUrl(response.person.source_url)} <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}

              <div className="bg-white rounded-2xl border border-zinc-200/80 p-4 space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Email format at {response.domain}
                </div>
                <div className="text-sm font-bold text-zinc-950">
                  {response.pattern ? (
                    <code className="font-mono bg-zinc-100 px-2 py-0.5 rounded">
                      {response.pattern.pattern}
                    </code>
                  ) : (
                    'Not determined'
                  )}
                </div>
                <p className="text-xs text-zinc-500">
                  {response.pattern
                    ? `${response.pattern.evidence_count} of ${response.pattern.sample_size} named addresses follow it (${formatPercent(response.pattern.share)}).`
                    : 'No published personal addresses with names found.'}
                </p>
              </div>

              {response.notes.length > 0 && (
                <div className="bg-white rounded-2xl border border-zinc-200/80 p-4 space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Notes
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-xs text-zinc-600">
                    {response.notes.map((n) => (
                      <li key={n}>{n}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      <PushToCampaignModal
        open={pushOpen}
        defaultFilename={`finder-${response?.domain || 'contact'}.csv`}
        rows={pushRows}
        sourceLabel={`${first} ${last} (${response?.domain})`}
        onClose={() => setPushOpen(false)}
        onSuccess={(leadFile, openCampaigns) => {
          if (openCampaigns) onNavigate({ section: 'campaigns', leadFile });
        }}
      />
    </div>
  );
};
