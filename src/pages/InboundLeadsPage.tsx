import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  RefreshCw,
  AlertCircle,
  Inbox,
  Menu,
  Database,
  Clock,
} from 'lucide-react';
import { adminKeyStore, deleteLead, fetchInboundLeads } from '../services/leadsApi';
import type { Lead, LeadsApiResponse, LeadsFilterState } from '../types/leads';
import { formatReadableDateTime, parseTimestampMs } from '../utils/formatters';
import { OverviewKpis } from '../components/OverviewKpis';
import { OverviewCharts } from '../components/OverviewCharts';
import { LeadsTable } from '../components/LeadsTable';
import { LeadDetailDrawer } from '../components/LeadDetailDrawer';

interface InboundLeadsPageProps {
  onOpenMobileNav: () => void;
  onLeadsCountChange?: (count: number) => void;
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
}) => {
  const [apiResponse, setApiResponse] = useState<LeadsApiResponse | null>(null);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [filters, setFilters] = useState<LeadsFilterState>(DEFAULT_FILTERS);
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);

  const loadLeads = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchInboundLeads({ signal });
      setApiResponse(result.data);
      setFetchedAt(result.fetchedAt);
      onLeadsCountChange?.(result.data.leads.length);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(
        err instanceof Error ? err.message : 'Unable to load inbound leads.'
      );
    } finally {
      setLoading(false);
    }
  }, [onLeadsCountChange]);

  useEffect(() => {
    const controller = new AbortController();
    void loadLeads(controller.signal);
    return () => controller.abort();
  }, [loadLeads]);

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
        if (
          (lead.source_channel || '').toLowerCase() !==
          filters.sourceChannel.toLowerCase()
        ) {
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
        const expected = filters.callBooked === 'true';
        if (Boolean(lead.call_booked) !== expected) return false;
      }

      if (filters.handoff !== 'all') {
        const expected = filters.handoff === 'true';
        if (Boolean(lead.handoff) !== expected) return false;
      }

      if (filters.unsubscribed !== 'all') {
        const expected = filters.unsubscribed === 'true';
        if (Boolean(lead.unsubscribed) !== expected) return false;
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
          return (
            parseTimestampMs(b.last_contact_at) -
            parseTimestampMs(a.last_contact_at)
          );
        case 'newest':
        default:
          return parseTimestampMs(b.created_at) - parseTimestampMs(a.created_at);
      }
    });
  }, [leads, filters]);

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

  const handleChartStageClick = (stageKey: string) => {
    handleFiltersChange({
      ...filters,
      stage: filters.stage === stageKey ? 'all' : stageKey,
    });
  };

  const handleChartSourceClick = (sourceKey: string) => {
    handleFiltersChange({
      ...filters,
      sourceChannel: filters.sourceChannel === sourceKey ? 'all' : sourceKey,
    });
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200/80 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileNav}
            className="md:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Open navigation menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              Inbound Leads
            </h1>
            <p className="text-xs text-slate-500 hidden sm:block">
              AI agent lead qualification, conversations, automation logs &amp; follow-ups
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {apiResponse && (
            <div className="hidden lg:flex items-center gap-2 text-xs text-slate-500 bg-slate-50 border border-slate-200/80 rounded-lg px-2.5 py-1.5">
              <Database className="w-3.5 h-3.5 text-slate-400" />
              <span>
                Tenant:{' '}
                <strong className="font-mono text-slate-800">
                  {apiResponse.tenant_id}
                </strong>
              </span>
              <span className="text-slate-300">|</span>
              <span>
                API Count:{' '}
                <strong className="tabular-nums text-slate-800">
                  {apiResponse.count}
                </strong>
              </span>
              <span className="text-slate-300">|</span>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase bg-emerald-100 text-emerald-700">
                Live API
              </span>
            </div>
          )}

          {fetchedAt && (
            <span
              className="hidden xl:inline-flex items-center gap-1 text-[11px] text-slate-400"
              title={fetchedAt}
            >
              <Clock className="w-3.5 h-3.5" />
              Synced {formatReadableDateTime(fetchedAt)}
            </span>
          )}

          <button
            type="button"
            onClick={() => void loadLeads()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 space-y-6 max-w-[1600px] w-full mx-auto">
        {/* Loading State */}
        {loading && !apiResponse && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="h-24 rounded-xl bg-white border border-slate-200 p-4 animate-pulse"
                >
                  <div className="h-3 w-20 bg-slate-200 rounded" />
                  <div className="h-6 w-10 bg-slate-200 rounded mt-3" />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-72 rounded-xl bg-white border border-slate-200 animate-pulse"
                />
              ))}
            </div>
          </div>
        )}

        {/* Error State */}
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold text-red-900">
                  Failed to load inbound leads
                </h2>
                <p className="text-xs text-red-700 mt-0.5">{error}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadLeads()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors shrink-0 self-start sm:self-center"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry
            </button>
          </div>
        )}

        {/* Empty State (if API returns 0 leads) */}
        {!loading && !error && apiResponse && leads.length === 0 && (
          <div className="rounded-xl border border-slate-200 bg-white p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
              <Inbox className="w-6 h-6" />
            </div>
            <h2 className="text-base font-semibold text-slate-900">
              No inbound leads yet
            </h2>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              The API returned 0 leads for tenant{' '}
              <code className="font-mono">{apiResponse.tenant_id}</code>. New inbound
              leads from chat, WhatsApp, and email will appear here automatically.
            </p>
            <button
              type="button"
              onClick={() => void loadLeads()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh Data
            </button>
          </div>
        )}

        {/* Loaded Dashboard */}
        {apiResponse && leads.length > 0 && (
          <>
            {/* KPI Summary Cards */}
            <OverviewKpis
              leads={leads}
              activeQuickFilter={activeQuickFilter}
              onQuickFilter={handleQuickFilter}
            />

            {/* Interactive Charts */}
            <OverviewCharts
              leads={leads}
              onFilterStage={handleChartStageClick}
              onFilterSource={handleChartSourceClick}
            />

            {/* Inbound Leads Table */}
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
      </main>

      {/* Complete Lead Details Profile Drawer */}
      <LeadDetailDrawer
        lead={selectedLead}
        onClose={() => setSelectedLead(null)}
        onDelete={handleDeleteLead}
      />
    </div>
  );
};
