import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarCheck,
  Clock,
  Database,
  ExternalLink,
  Inbox,
  LayoutList,
  MessageSquare,
  RefreshCw,
  Send,
} from 'lucide-react';
import { LeadDetailDrawer } from '../components/LeadDetailDrawer';
import { LeadsTable } from '../components/LeadsTable';
import { OverviewCharts } from '../components/OverviewCharts';
import { OverviewKpis } from '../components/OverviewKpis';
import { PageHeader } from '../components/common/PageHeader';
import { PushToCampaignModal } from '../components/common/PushToCampaignModal';
import { domainFromEmail } from '../services/integrationsApi';
import { adminKeyStore, deleteLead, fetchInboundLeads } from '../services/leadsApi';
import type { CampaignLeadExportRow, CrossNavIntent, NavSection } from '../types/integrations';
import type { Lead, LeadsApiResponse, LeadsFilterState } from '../types/leads';
import { displayValue, formatReadableDateTime, parseTimestampMs } from '../utils/formatters';

interface InboundLeadsPageProps {
  onOpenMobileNav: () => void;
  onLeadsCountChange?: (count: number) => void;
  activeNav: NavSection;
  onNavigate: (intent: Omit<CrossNavIntent, 'nonce'>) => void;
  inboundConfigured?: boolean;
}

const DEFAULT_FILTERS: LeadsFilterState = {
  search: '',
  stage: 'all',
  sourceChannel: 'all',
  scoreRange: 'all',
  callBooked: 'all',
  handoff: 'all',
  unsubscribed: 'all',
  sortBy: 'newest',
};

export const InboundLeadsPage: React.FC<InboundLeadsPageProps> = ({
  onOpenMobileNav,
  onLeadsCountChange,
  activeNav,
  onNavigate,
  inboundConfigured,
}) => {
  const [apiResponse, setApiResponse] = useState<LeadsApiResponse | null>(null);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<'directory' | 'inbox'>('directory');
  const [filters, setFilters] = useState<LeadsFilterState>(DEFAULT_FILTERS);
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [inboxLeadId, setInboxLeadId] = useState<string | null>(null);
  const [pushOpen, setPushOpen] = useState(false);

  const loadLeads = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const result = await fetchInboundLeads({ signal });
        setApiResponse(result.data);
        setFetchedAt(result.fetchedAt);
        onLeadsCountChange?.(result.data.leads.length);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Unable to load inbound leads.');
      } finally {
        setLoading(false);
      }
    },
    [onLeadsCountChange]
  );

  useEffect(() => {
    if (inboundConfigured === false) {
      setLoading(false);
      setError('LEADS_API_TOKEN is not configured in .env for the Inbound CRM server.');
      return;
    }
    if (inboundConfigured !== true) return;
    const controller = new AbortController();
    void loadLeads(controller.signal);
    return () => controller.abort();
  }, [inboundConfigured, loadLeads]);

  const leads = useMemo(() => apiResponse?.leads ?? [], [apiResponse]);

  const handleDeleteLead = useCallback(
    async (lead: Lead, adminKey: string) => {
      await deleteLead(lead._id, lead.tenant_id ?? apiResponse?.tenant_id, adminKey);
      adminKeyStore.set(adminKey);
      setApiResponse((prev) => {
        if (!prev) return prev;
        const remaining = prev.leads.filter((l) => l._id !== lead._id);
        return { ...prev, leads: remaining, count: Math.max(0, prev.count - 1) };
      });
      onLeadsCountChange?.(leads.filter((l) => l._id !== lead._id).length);
      setSelectedLead(null);
    },
    [apiResponse?.tenant_id, leads, onLeadsCountChange]
  );

  const filteredAndSortedLeads = useMemo(() => {
    const query = filters.search.trim().toLowerCase();

    const filtered = leads.filter((lead) => {
      if (query) {
        const matchesName = (lead.name || '').toLowerCase().includes(query);
        const matchesEmail = (lead.email || '').toLowerCase().includes(query);
        const matchesPhone = (lead.phone || '').toLowerCase().includes(query);
        const matchesInterest = (lead.interest || '').toLowerCase().includes(query);
        if (!matchesName && !matchesEmail && !matchesPhone && !matchesInterest) {
          return false;
        }
      }

      if (filters.stage !== 'all') {
        if ((lead.stage || '').toLowerCase() !== filters.stage.toLowerCase()) {
          return false;
        }
      }

      if (filters.sourceChannel !== 'all') {
        if ((lead.source_channel || '').toLowerCase() !== filters.sourceChannel.toLowerCase()) {
          return false;
        }
      }

      if (filters.scoreRange !== 'all') {
        const s = typeof lead.score === 'number' ? lead.score : -1;
        if (filters.scoreRange === '80+' && s < 80) return false;
        if (filters.scoreRange === '60-79' && (s < 60 || s > 79)) return false;
        if (filters.scoreRange === '40-59' && (s < 40 || s > 59)) return false;
        if (filters.scoreRange === '0-39' && (s < 0 || s > 39)) return false;
      }

      if (filters.callBooked !== 'all') {
        if (Boolean(lead.call_booked) !== (filters.callBooked === 'true')) return false;
      }

      if (filters.handoff !== 'all') {
        if (Boolean(lead.handoff) !== (filters.handoff === 'true')) return false;
      }

      if (filters.unsubscribed !== 'all') {
        if (Boolean(lead.unsubscribed) !== (filters.unsubscribed === 'true')) return false;
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      switch (filters.sortBy) {
        case 'oldest':
          return parseTimestampMs(a.created_at) - parseTimestampMs(b.created_at);
        case 'highest_score':
          return (b.score ?? -1) - (a.score ?? -1);
        case 'lowest_score':
          return (a.score ?? 999) - (b.score ?? 999);
        case 'last_contact':
          return parseTimestampMs(b.last_contact_at) - parseTimestampMs(a.last_contact_at);
        case 'newest':
        default:
          return parseTimestampMs(b.created_at) - parseTimestampMs(a.created_at);
      }
    });
  }, [leads, filters]);

  const corporateExportRows = useMemo<CampaignLeadExportRow[]>(() => {
    const out: CampaignLeadExportRow[] = [];
    for (const l of filteredAndSortedLeads) {
      if (l.unsubscribed) continue;
      const dom = domainFromEmail(l.email);
      if (!l.email || !dom) continue;
      out.push({
        business_name: l.name || dom,
        email: l.email,
        website: `https://${dom}`,
        category: l.interest || '',
        contact_name: l.name || '',
        phone: l.phone || '',
      });
    }
    return out;
  }, [filteredAndSortedLeads]);

  const activeInboxLead = useMemo(() => {
    if (filteredAndSortedLeads.length === 0) return null;
    return (
      filteredAndSortedLeads.find((l) => l._id === inboxLeadId) ?? filteredAndSortedLeads[0]
    );
  }, [filteredAndSortedLeads, inboxLeadId]);

  const handleFiltersChange = (next: LeadsFilterState) => {
    setFilters(next);
    setPage(1);
  };

  const handleResetFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setPage(1);
  };

  const activeQuickFilter = useMemo(() => {
    if (
      filters.stage === 'all' &&
      filters.callBooked === 'all' &&
      filters.handoff === 'all' &&
      filters.unsubscribed === 'all' &&
      filters.sourceChannel === 'all' &&
      filters.scoreRange === 'all' &&
      filters.search === ''
    ) {
      return 'all';
    }
    if (filters.stage !== 'all') return `stage:${filters.stage}`;
    if (filters.callBooked === 'true') return 'booked:true';
    if (filters.handoff === 'true') return 'handoff:true';
    if (filters.unsubscribed === 'true') return 'unsubscribed:true';
    return null;
  }, [filters]);

  const handleQuickFilter = (key: string) => {
    if (key === 'all' || key === activeQuickFilter) {
      handleResetFilters();
      return;
    }
    const [field, val] = key.split(':');
    const next = { ...DEFAULT_FILTERS, sortBy: filters.sortBy };
    if (field === 'stage') next.stage = val;
    if (field === 'booked') next.callBooked = val;
    if (field === 'handoff') next.handoff = val;
    if (field === 'unsubscribed') next.unsubscribed = val;
    handleFiltersChange(next);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA]">
      <PageHeader
        title="BawdicSoft · Inbound Leads"
        description="AI agent lead qualification, live conversations, automation logs & follow-ups"
        onOpenMobileNav={onOpenMobileNav}
        activeNav={activeNav}
        onSelectNav={(section) => onNavigate({ section })}
        actions={
          <>
            {leads.length > 0 && (
              <div className="inline-flex items-center rounded-full bg-zinc-100 border border-zinc-200 p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('directory')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
                    viewMode === 'directory'
                      ? 'bg-zinc-950 text-white'
                      : 'text-zinc-600 hover:text-zinc-950'
                  }`}
                >
                  <LayoutList className="w-3.5 h-3.5" />
                  Directory
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('inbox')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
                    viewMode === 'inbox'
                      ? 'bg-zinc-950 text-white'
                      : 'text-zinc-600 hover:text-zinc-950'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Conversations
                </button>
              </div>
            )}

            {corporateExportRows.length > 0 && (
              <button
                type="button"
                onClick={() => setPushOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold"
              >
                <Send className="w-3.5 h-3.5" />
                Send to Campaigns ({corporateExportRows.length})
              </button>
            )}

            {apiResponse && (
              <div className="hidden lg:flex items-center gap-2 text-xs text-zinc-500 bg-zinc-50 border border-zinc-200/80 rounded-lg px-2.5 py-1.5">
                <Database className="w-3.5 h-3.5 text-zinc-400" />
                <span className="font-mono text-zinc-800 font-semibold">{apiResponse.tenant_id}</span>
                <span className="text-zinc-300">|</span>
                <span className="tabular-nums font-semibold text-zinc-800">{apiResponse.count}</span>
              </div>
            )}

            {fetchedAt && (
              <span
                className="hidden xl:inline-flex items-center gap-1 text-[11px] text-zinc-400"
                title={fetchedAt}
              >
                <Clock className="w-3.5 h-3.5" />
                {formatReadableDateTime(fetchedAt)}
              </span>
            )}

            <button
              type="button"
              onClick={() => void loadLeads()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'Refreshing…' : 'Refresh'}</span>
            </button>
          </>
        }
      />

      <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 space-y-6 max-w-[1600px] w-full mx-auto">
        {loading && !apiResponse && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-24 rounded-2xl bg-white border border-zinc-200 p-4 animate-pulse">
                  <div className="h-3 w-20 bg-zinc-200 rounded" />
                  <div className="h-6 w-10 bg-zinc-200 rounded mt-3" />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-72 rounded-2xl bg-white border border-zinc-200 animate-pulse" />
              ))}
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-amber-200 bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-bold text-zinc-950">
                  {inboundConfigured === false
                    ? 'Inbound CRM API Not Configured'
                    : 'Unable to Reach Inbound CRM API'}
                </h2>
                <p className="text-xs text-zinc-600 mt-0.5">{error}</p>
                <p className="text-[11px] text-zinc-400 mt-1">
                  {inboundConfigured === false ? (
                    <>
                      Add <code className="font-mono bg-zinc-100 px-1 rounded">LEADS_API_TOKEN</code> (and{' '}
                      <code className="font-mono bg-zinc-100 px-1 rounded">MONGODB_URI</code> for deletes) in{' '}
                      <code className="font-mono bg-zinc-100 px-1 rounded">.env</code> to sync inbound CRM leads.
                    </>
                  ) : (
                    'The upstream sales-agent server may be waking up or temporarily unreachable. Click Retry in a few seconds.'
                  )}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadLeads()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold transition-colors shrink-0 self-start sm:self-center"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry
            </button>
          </div>
        )}

        {!loading && !error && apiResponse && leads.length === 0 && (
          <div className="rounded-2xl border border-zinc-200 bg-white p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-zinc-100 text-zinc-400 mx-auto flex items-center justify-center">
              <Inbox className="w-6 h-6" />
            </div>
            <h2 className="text-base font-semibold text-zinc-900">No inbound leads yet</h2>
            <p className="text-xs text-zinc-500 max-w-md mx-auto">
              Tenant <code className="font-mono">{apiResponse.tenant_id}</code> currently has 0 leads.
            </p>
          </div>
        )}

        {apiResponse && leads.length > 0 && (
          <>
            <OverviewKpis
              leads={leads}
              activeQuickFilter={activeQuickFilter}
              onQuickFilter={handleQuickFilter}
            />

            {viewMode === 'inbox' ? (
              /* Conversations Split Inbox (inspired by Reference Screenshot 1) */
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-5 bg-white rounded-2xl border border-zinc-200/80 overflow-hidden flex flex-col max-h-[680px]">
                  <div className="px-4 py-3.5 border-b border-zinc-100 flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-bold text-zinc-950">Latest chats</h2>
                      <p className="text-[11px] text-zinc-500">
                        {filteredAndSortedLeads.length} leads
                      </p>
                    </div>
                    <input
                      type="text"
                      value={filters.search}
                      onChange={(e) => handleFiltersChange({ ...filters, search: e.target.value })}
                      placeholder="Filter chats…"
                      className="w-40 px-2.5 py-1 text-xs bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-zinc-900"
                    />
                  </div>
                  <div className="divide-y divide-zinc-100 overflow-y-auto flex-1">
                    {filteredAndSortedLeads.map((l) => {
                      const active = activeInboxLead?._id === l._id;
                      const sessions = l.conversations || [];
                      const lastSess = sessions[sessions.length - 1];
                      const lastMsg = lastSess?.messages?.[lastSess.messages.length - 1];
                      const stageLower = (l.stage || '').toLowerCase();
                      return (
                        <button
                          key={l._id}
                          type="button"
                          onClick={() => setInboxLeadId(l._id)}
                          className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                            active ? 'bg-zinc-100/90' : 'hover:bg-zinc-50'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-full bg-zinc-950 text-white flex items-center justify-center text-xs font-bold shrink-0">
                              {(l.name || '?')
                                .split(' ')
                                .map((p) => p[0])
                                .slice(0, 2)
                                .join('')
                                .toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-zinc-950 truncate">
                                {displayValue(l.name)}
                              </div>
                              <div className="text-[11px] text-zinc-500 truncate mt-0.5">
                                {lastMsg?.text || l.interest || l.email || 'No messages yet'}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold shrink-0 capitalize ${
                              stageLower === 'hot'
                                ? 'bg-zinc-950 text-white'
                                : 'bg-white border border-zinc-200 text-zinc-700'
                            }`}
                          >
                            {l.stage || 'new'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="lg:col-span-7 bg-white rounded-2xl border border-zinc-200/80 overflow-hidden flex flex-col max-h-[680px]">
                  {activeInboxLead ? (
                    <>
                      <div className="px-5 py-4 border-b border-zinc-100 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-full bg-zinc-950 text-white flex items-center justify-center text-xs font-bold shrink-0">
                            {(activeInboxLead.name || '?')
                              .split(' ')
                              .map((p) => p[0])
                              .slice(0, 2)
                              .join('')
                              .toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-zinc-950 truncate">
                              {displayValue(activeInboxLead.name)}
                            </div>
                            <div className="text-[11px] text-zinc-500 truncate">
                              {activeInboxLead.source_channel || 'chat'} ·{' '}
                              {activeInboxLead.email || activeInboxLead.phone || 'No contact'}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {typeof activeInboxLead.score === 'number' && (
                            <span className="px-2.5 py-1 rounded-full bg-zinc-950 text-white text-[11px] font-semibold tabular-nums">
                              Score {activeInboxLead.score}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedLead(activeInboxLead)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-800"
                          >
                            Full Profile
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-[#FAFAFA]/50">
                        {(activeInboxLead.conversations || []).length === 0 ? (
                          <div className="h-full flex items-center justify-center text-xs text-zinc-400">
                            No conversation transcripts recorded for this lead.
                          </div>
                        ) : (
                          (activeInboxLead.conversations || []).flatMap((sess) =>
                            (sess.messages || []).map((m, idx) => {
                              const isAssistant = m.role === 'assistant';
                              return (
                                <div
                                  key={`${sess.session_id}-${idx}`}
                                  className={`flex ${isAssistant ? 'justify-end' : 'justify-start'}`}
                                >
                                  <div
                                    className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed ${
                                      isAssistant
                                        ? 'bg-zinc-950 text-white'
                                        : 'bg-zinc-100 text-zinc-900 border border-zinc-200/60'
                                    }`}
                                  >
                                    <div className="whitespace-pre-wrap break-words">{m.text}</div>
                                    <div
                                      className={`text-[10px] mt-1 ${
                                        isAssistant ? 'text-zinc-400' : 'text-zinc-500'
                                      }`}
                                    >
                                      {formatReadableDateTime(m.created_at)}
                                    </div>
                                  </div>
                                </div>
                              );
                            })
                          )
                        )}
                      </div>

                      {activeInboxLead.call_booked && (
                        <div className="px-5 py-3 border-t border-zinc-100 bg-white flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                            <CalendarCheck className="w-4 h-4" />
                            Call booked{activeInboxLead.call_time ? ` · ${activeInboxLead.call_time}` : ''}
                          </span>
                          {activeInboxLead.meeting?.meeting_url && (
                            <a
                              href={activeInboxLead.meeting.meeting_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs font-semibold text-zinc-950 hover:underline inline-flex items-center gap-1"
                            >
                              Join link <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="p-12 text-center text-xs text-zinc-400">
                      Select a conversation to view messages.
                    </div>
                  )}
                </div>
              </section>
            ) : (
              <>
                <OverviewCharts
                  leads={leads}
                  onFilterStage={(stageKey) =>
                    handleFiltersChange({
                      ...filters,
                      stage: filters.stage === stageKey ? 'all' : stageKey,
                    })
                  }
                  onFilterSource={(sourceKey) =>
                    handleFiltersChange({
                      ...filters,
                      sourceChannel: filters.sourceChannel === sourceKey ? 'all' : sourceKey,
                    })
                  }
                />

                <LeadsTable
                  leads={filteredAndSortedLeads}
                  totalCount={leads.length}
                  filters={filters}
                  onFiltersChange={handleFiltersChange}
                  onResetFilters={handleResetFilters}
                  page={page}
                  pageSize={pageSize}
                  onPageChange={setPage}
                  onPageSizeChange={(size) => {
                    setPageSize(size);
                    setPage(1);
                  }}
                  onSelectLead={setSelectedLead}
                  selectedLeadId={selectedLead?._id}
                />
              </>
            )}
          </>
        )}
      </main>

      <LeadDetailDrawer
        lead={selectedLead}
        onClose={() => setSelectedLead(null)}
        onDelete={handleDeleteLead}
        onInspectDomain={(domain) => onNavigate({ section: 'domain-search', domain })}
      />

      <PushToCampaignModal
        open={pushOpen}
        defaultFilename={`inbound-leads-${new Date().toISOString().slice(0, 10)}.csv`}
        rows={corporateExportRows}
        sourceLabel={`${corporateExportRows.length} corporate inbound leads`}
        onClose={() => setPushOpen(false)}
        onSuccess={(leadFile, openCampaigns) => {
          if (openCampaigns) onNavigate({ section: 'campaigns', leadFile });
        }}
      />
    </div>
  );
};
