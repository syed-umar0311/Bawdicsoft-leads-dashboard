import React from 'react';
import {
  Search,
  Filter,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Flame,
  Eye,
  RotateCcw,
  CalendarCheck,
  CheckCircle2,
  XCircle,
  HelpCircle,
} from 'lucide-react';
import type { Lead, LeadsFilterState } from '../types/leads';
import {
  displayValue,
  formatReadableDateTime,
  formatShortDate,
} from '../utils/formatters';
import {
  StageBadge,
  ChannelBadge,
  ScoreIndicator,
  HandoffBadge,
  UnsubscribedBadge,
} from './StatusBadges';

interface LeadsTableProps {
  leads: Lead[];
  totalCount: number;
  filters: LeadsFilterState;
  onFiltersChange: (next: LeadsFilterState) => void;
  onResetFilters: () => void;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  onSelectLead: (lead: Lead) => void;
  selectedLeadId?: string | null;
}

export const LeadsTable: React.FC<LeadsTableProps> = ({
  leads,
  totalCount,
  filters,
  onFiltersChange,
  onResetFilters,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  onSelectLead,
  selectedLeadId,
}) => {
  const totalPages = Math.max(1, Math.ceil(leads.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedLeads = leads.slice(startIndex, startIndex + pageSize);

  const hasActiveFilters =
    filters.search !== '' ||
    filters.stage !== 'all' ||
    filters.sourceChannel !== 'all' ||
    filters.scoreRange !== 'all' ||
    filters.callBooked !== 'all' ||
    filters.handoff !== 'all' ||
    filters.unsubscribed !== 'all';

  const updateFilter = <K extends keyof LeadsFilterState>(
    key: K,
    value: LeadsFilterState[K]
  ) => {
    onFiltersChange({ ...filters, [key]: value });
  };

  return (
    <section className="bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden">
      {/* Header & Search/Filters Toolbar */}
      <div className="p-4 sm:p-5 border-b border-slate-200/80 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Inbound Leads Directory
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Showing {leads.length} of {totalCount} total inbound leads. Click any lead
              row to open the complete profile.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Filters
              </button>
            )}
          </div>
        </div>

        {/* Search & Sort Row */}
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => updateFilter('search', e.target.value)}
              placeholder="Search by lead name, email, phone, or interested service..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50/70 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-all"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ArrowUpDown className="w-4 h-4 text-slate-400 shrink-0" />
            <label htmlFor="leads-sort" className="text-xs font-medium text-slate-500">
              Sort:
            </label>
            <select
              id="leads-sort"
              value={filters.sortBy}
              onChange={(e) =>
                updateFilter('sortBy', e.target.value as LeadsFilterState['sortBy'])
              }
              className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
            >
              <option value="newest">Newest Created</option>
              <option value="oldest">Oldest Created</option>
              <option value="highest_score">Highest Lead Score</option>
              <option value="lowest_score">Lowest Lead Score</option>
              <option value="last_contact">Latest Contact Date</option>
            </select>
          </div>
        </div>

        {/* Multi-Filter Controls */}
        <div className="flex items-center gap-2 flex-wrap pt-1">
          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 mr-1">
            <Filter className="w-3.5 h-3.5" />
            Filters:
          </span>

          <select
            aria-label="Filter by Lead Stage"
            value={filters.stage}
            onChange={(e) => updateFilter('stage', e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-indigo-500"
          >
            <option value="all">Stage: All</option>
            <option value="hot">Stage: Hot</option>
            <option value="warm">Stage: Warm</option>
            <option value="cold">Stage: Cold</option>
            <option value="booked">Stage: Booked</option>
            <option value="lost">Stage: Lost</option>
          </select>

          <select
            aria-label="Filter by Source Channel"
            value={filters.sourceChannel}
            onChange={(e) => updateFilter('sourceChannel', e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-indigo-500"
          >
            <option value="all">Source: All</option>
            <option value="chat">Source: Chat</option>
            <option value="whatsapp">Source: WhatsApp</option>
            <option value="email">Source: Email</option>
          </select>

          <select
            aria-label="Filter by Lead Score"
            value={filters.scoreRange}
            onChange={(e) => updateFilter('scoreRange', e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-indigo-500"
          >
            <option value="all">Score: All</option>
            <option value="80+">Score: 80–100 (Very High)</option>
            <option value="60-79">Score: 60–79 (High)</option>
            <option value="40-59">Score: 40–59 (Medium)</option>
            <option value="0-39">Score: 0–39 (Low)</option>
          </select>

          <select
            aria-label="Filter by Call Booking Status"
            value={filters.callBooked}
            onChange={(e) => updateFilter('callBooked', e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-indigo-500"
          >
            <option value="all">Call Booking: All</option>
            <option value="true">Call: Booked</option>
            <option value="false">Call: Not Booked</option>
          </select>

          <select
            aria-label="Filter by Handoff Status"
            value={filters.handoff}
            onChange={(e) => updateFilter('handoff', e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-indigo-500"
          >
            <option value="all">Handoff: All</option>
            <option value="true">Handoff: Requested</option>
            <option value="false">Handoff: None</option>
          </select>

          <select
            aria-label="Filter by Unsubscribe Status"
            value={filters.unsubscribed}
            onChange={(e) => updateFilter('unsubscribed', e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-indigo-500"
          >
            <option value="all">Subscription: All</option>
            <option value="false">Subscription: Subscribed</option>
            <option value="true">Subscription: Unsubscribed</option>
          </select>
        </div>
      </div>

      {/* Responsive Horizontally Scrollable Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[1380px]">
          <thead>
            <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="py-3 pl-4 pr-3 sticky left-0 bg-slate-50/95 z-10 border-r border-slate-200/70">
                Lead Name
              </th>
              <th className="py-3 px-3">Email</th>
              <th className="py-3 px-3">Phone</th>
              <th className="py-3 px-3">Interested Service</th>
              <th className="py-3 px-3">Lead Stage</th>
              <th className="py-3 px-3">Lead Score</th>
              <th className="py-3 px-3">Source Channel</th>
              <th className="py-3 px-3">WhatsApp Avail.</th>
              <th className="py-3 px-3">WhatsApp Conf.</th>
              <th className="py-3 px-3">Call Booking</th>
              <th className="py-3 px-3">Handoff</th>
              <th className="py-3 px-3">Unsubscribe</th>
              <th className="py-3 px-3">Created Date</th>
              <th className="py-3 px-3">Last Contact Date</th>
              <th className="py-3 pl-3 pr-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {paginatedLeads.length === 0 ? (
              <tr>
                <td colSpan={15} className="py-12 px-4 text-center">
                  <div className="max-w-sm mx-auto space-y-2">
                    <p className="text-sm font-semibold text-slate-700">
                      No leads match your current filters
                    </p>
                    <p className="text-xs text-slate-500">
                      Try clearing your search query or adjusting the stage, channel, or
                      status filters.
                    </p>
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={onResetFilters}
                        className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Clear All Filters
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              paginatedLeads.map((lead) => {
                const isHot = (lead.stage || '').toLowerCase() === 'hot';
                const isSelected = selectedLeadId === lead._id;
                const openQuestionsCount = Array.isArray(lead.open_questions)
                  ? lead.open_questions.length
                  : 0;

                return (
                  <tr
                    key={lead._id}
                    onClick={() => onSelectLead(lead)}
                    className={`group cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-indigo-50/70'
                        : isHot
                          ? 'bg-red-50/25 hover:bg-red-50/50'
                          : 'hover:bg-slate-50/90'
                    }`}
                  >
                    {/* Lead Name */}
                    <td
                      className={`py-3.5 pl-4 pr-3 sticky left-0 z-10 border-r border-slate-100 transition-colors ${
                        isSelected
                          ? 'bg-indigo-50'
                          : isHot
                            ? 'bg-[#fff9f9] group-hover:bg-red-50/60'
                            : 'bg-white group-hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-[170px]">
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                            isHot
                              ? 'bg-red-100 text-red-700 ring-1 ring-red-200'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {(lead.name || '?')
                            .split(' ')
                            .map((p) => p[0])
                            .slice(0, 2)
                            .join('')
                            .toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-slate-900 truncate">
                              {displayValue(lead.name)}
                            </span>
                            {isHot && (
                              <span
                                title="Hot Lead"
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-red-600 text-white text-[10px] font-bold uppercase tracking-wide shrink-0"
                              >
                                <Flame className="w-2.5 h-2.5" />
                                HOT
                              </span>
                            )}
                          </div>
                          {openQuestionsCount > 0 && (
                            <div className="flex items-center gap-1 text-[11px] text-amber-700 font-medium mt-0.5">
                              <HelpCircle className="w-3 h-3 shrink-0" />
                              <span>
                                {openQuestionsCount} open question
                                {openQuestionsCount > 1 ? 's' : ''}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Email */}
                    <td className="py-3.5 px-3 text-xs">
                      {lead.email ? (
                        <span className="text-slate-700 font-medium">{lead.email}</span>
                      ) : (
                        <span className="text-slate-400 italic">Not provided</span>
                      )}
                    </td>

                    {/* Phone */}
                    <td className="py-3.5 px-3 text-xs whitespace-nowrap">
                      {lead.phone ? (
                        <span className="text-slate-700 font-mono">{lead.phone}</span>
                      ) : (
                        <span className="text-slate-400 italic">Not provided</span>
                      )}
                    </td>

                    {/* Interested Service */}
                    <td className="py-3.5 px-3 text-xs text-slate-700 max-w-[230px]">
                      <div className="line-clamp-2" title={displayValue(lead.interest)}>
                        {displayValue(lead.interest)}
                      </div>
                    </td>

                    {/* Lead Stage */}
                    <td className="py-3.5 px-3">
                      <StageBadge stage={lead.stage} />
                    </td>

                    {/* Lead Score */}
                    <td className="py-3.5 px-3">
                      <ScoreIndicator score={lead.score} />
                    </td>

                    {/* Source Channel */}
                    <td className="py-3.5 px-3">
                      <ChannelBadge channel={lead.source_channel} />
                    </td>

                    {/* WhatsApp Availability */}
                    <td className="py-3.5 px-3 text-xs whitespace-nowrap">
                      {lead.whatsapp === true ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Available
                        </span>
                      ) : lead.whatsapp === false ? (
                        <span className="inline-flex items-center gap-1 text-slate-600">
                          <XCircle className="w-3.5 h-3.5 text-slate-400" />
                          Unavailable
                        </span>
                      ) : (
                        <span className="text-slate-400 italic">Not provided</span>
                      )}
                    </td>

                    {/* WhatsApp Confirmation */}
                    <td className="py-3.5 px-3 text-xs whitespace-nowrap">
                      {lead.whatsapp_confirmed === true ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
                          Confirmed
                        </span>
                      ) : lead.whatsapp_confirmed === false ? (
                        <span className="text-slate-500">Not confirmed</span>
                      ) : (
                        <span className="text-slate-400 italic">Not provided</span>
                      )}
                    </td>

                    {/* Call Booking Status */}
                    <td className="py-3.5 px-3 text-xs whitespace-nowrap">
                      {lead.call_booked ? (
                        <div>
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                            <CalendarCheck className="w-3.5 h-3.5" />
                            Booked
                          </span>
                          {lead.call_time && (
                            <div className="text-[11px] text-slate-500 mt-0.5 max-w-[170px] truncate" title={lead.call_time}>
                              {lead.call_time}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-500">Not booked</span>
                      )}
                    </td>

                    {/* Handoff Status */}
                    <td className="py-3.5 px-3">
                      <HandoffBadge handoff={lead.handoff} />
                    </td>

                    {/* Unsubscribe Status */}
                    <td className="py-3.5 px-3">
                      <UnsubscribedBadge unsubscribed={lead.unsubscribed} />
                    </td>

                    {/* Created Date */}
                    <td
                      className="py-3.5 px-3 text-xs text-slate-600 whitespace-nowrap"
                      title={lead.created_at || 'Not provided'}
                    >
                      {formatShortDate(lead.created_at)}
                    </td>

                    {/* Last Contact Date */}
                    <td
                      className="py-3.5 px-3 text-xs whitespace-nowrap"
                      title={lead.last_contact_at || 'Not provided'}
                    >
                      {lead.last_contact_at ? (
                        <span className="text-slate-600">
                          {formatReadableDateTime(lead.last_contact_at)}
                        </span>
                      ) : (
                        <span className="text-slate-400 italic">Not provided</span>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 pl-3 pr-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectLead(lead);
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-900 hover:text-white hover:border-slate-900 text-xs font-medium text-slate-700 transition-colors shadow-2xs"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View Profile
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="px-4 sm:px-5 py-3.5 border-t border-slate-200/80 bg-slate-50/60 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-xs text-slate-500">
          <span>
            {leads.length === 0
              ? '0 results'
              : `Showing ${startIndex + 1}–${Math.min(
                  startIndex + pageSize,
                  leads.length
                )} of ${leads.length} lead${leads.length === 1 ? '' : 's'}`}
          </span>
          <div className="flex items-center gap-1.5">
            <label htmlFor="page-size-select" className="text-slate-500">
              Rows:
            </label>
            <select
              id="page-size-select"
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="px-2 py-1 text-xs bg-white border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:border-indigo-500"
            >
              <option value={6}>6</option>
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Prev
          </button>
          <div className="flex items-center gap-1 px-1">
            {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => onPageChange(p)}
                className={`w-7 h-7 rounded-lg text-xs font-medium transition-colors ${
                  p === safePage
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none transition-colors"
          >
            Next
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
};
