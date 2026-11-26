import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Terminal,
  AlertTriangle,
  Clock,
} from 'lucide-react';
import type { ActivityLog } from '../types/leads';
import {
  formatPropertyKey,
  formatReadableDateTime,
  parseTimestampMs,
  renderDynamicValue,
} from '../utils/formatters';
import { ActivityStatusBadge, RichTextWithLinks } from './StatusBadges';

interface ActivityTimelineProps {
  activity?: ActivityLog[] | null;
}

export const ActivityTimeline: React.FC<ActivityTimelineProps> = ({ activity }) => {
  const sortedLogs = useMemo(() => {
    const items = Array.isArray(activity) ? [...activity] : [];
    return items.sort(
      (a, b) => parseTimestampMs(a.created_at) - parseTimestampMs(b.created_at)
    );
  }, [activity]);

  const [expanded, setExpanded] = useState<Record<number, boolean>>(() => {
    const initial: Record<number, boolean> = {};
    sortedLogs.forEach((_, idx) => {
      initial[idx] = true;
    });
    return initial;
  });

  if (sortedLogs.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
        No agent automation activity recorded for this lead.
      </div>
    );
  }

  const toggleItem = (idx: number) => {
    setExpanded((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const expandAll = () => {
    const next: Record<number, boolean> = {};
    sortedLogs.forEach((_, idx) => {
      next[idx] = true;
    });
    setExpanded(next);
  };

  const collapseAll = () => {
    const next: Record<number, boolean> = {};
    sortedLogs.forEach((_, idx) => {
      next[idx] = false;
    });
    setExpanded(next);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <Terminal className="w-4 h-4 text-slate-400" />
          <span>
            {sortedLogs.length} chronological execution log
            {sortedLogs.length === 1 ? '' : 's'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={expandAll}
            className="text-xs font-medium text-indigo-600 hover:text-indigo-700 px-2 py-1 rounded hover:bg-indigo-50 transition-colors"
          >
            Expand All
          </button>
          <button
            type="button"
            onClick={collapseAll}
            className="text-xs font-medium text-slate-600 hover:text-slate-800 px-2 py-1 rounded hover:bg-slate-100 transition-colors"
          >
            Collapse All
          </button>
        </div>
      </div>

      {/* Chronological Timeline */}
      <div className="relative pl-5 space-y-3 before:content-[''] before:absolute before:left-[7px] before:top-3 before:bottom-3 before:w-px before:bg-slate-200">
        {sortedLogs.map((log, idx) => {
          const isExpanded = expanded[idx] ?? true;
          const statusNorm = (log.status || '').toLowerCase();
          const dotColor =
            statusNorm === 'failed'
              ? 'bg-red-500 ring-red-100'
              : statusNorm === 'skipped'
                ? 'bg-amber-500 ring-amber-100'
                : 'bg-emerald-500 ring-emerald-100';

          const inputEntries =
            log.input && typeof log.input === 'object'
              ? Object.entries(log.input)
              : [];

          return (
            <div key={`${log.tool}-${log.created_at}-${idx}`} className="relative">
              {/* Timeline Node */}
              <span
                className={`absolute -left-5 top-4 w-3.5 h-3.5 rounded-full ring-4 border-2 border-white ${dotColor}`}
              />

              <div
                className={`rounded-xl border bg-white overflow-hidden shadow-2xs ${
                  statusNorm === 'failed'
                    ? 'border-red-200'
                    : statusNorm === 'skipped'
                      ? 'border-amber-200'
                      : 'border-slate-200'
                }`}
              >
                {/* Activity Header */}
                <button
                  type="button"
                  onClick={() => toggleItem(idx)}
                  className="w-full px-4 py-3 bg-slate-50/70 hover:bg-slate-100/70 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-left"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200">
                      {log.tool}
                    </span>
                    <ActivityStatusBadge status={log.status} />
                    <span
                      className="inline-flex items-center gap-1 text-[11px] text-slate-500"
                      title={log.created_at}
                    >
                      <Clock className="w-3 h-3 text-slate-400" />
                      {formatReadableDateTime(log.created_at)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 self-end sm:self-center">
                    <span>{isExpanded ? 'Hide details' : 'Show details'}</span>
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div className="p-4 border-t border-slate-100 space-y-3">
                    {/* Error Banner */}
                    {log.error && (
                      <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 flex items-start gap-2 text-xs text-red-800">
                        <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <div className="font-semibold">Execution Error</div>
                          <div className="font-mono text-[11px] mt-0.5 break-all">
                            {log.error}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Dynamic Input Properties */}
                    <div className="space-y-2">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Tool Input Parameters
                      </div>
                      {inputEntries.length === 0 ? (
                        <div className="text-xs text-slate-400 italic">
                          No input parameters recorded.
                        </div>
                      ) : (
                        <div className="rounded-lg border border-slate-200/80 bg-slate-50/60 divide-y divide-slate-200/70">
                          {inputEntries.map(([key, value]) => {
                            const formatted = renderDynamicValue(value);
                            return (
                              <div
                                key={key}
                                className="px-3 py-2.5 grid grid-cols-1 sm:grid-cols-4 gap-1 sm:gap-3 text-xs"
                              >
                                <div className="sm:col-span-1">
                                  <span className="font-semibold text-slate-700">
                                    {formatPropertyKey(key)}
                                  </span>
                                  <div className="text-[10px] font-mono text-slate-400">
                                    {key}
                                  </div>
                                </div>
                                <div className="sm:col-span-3 text-slate-800 break-words">
                                  {typeof value === 'string' ? (
                                    <RichTextWithLinks text={value} />
                                  ) : (
                                    <span className="font-mono text-[11px] whitespace-pre-wrap">
                                      {formatted}
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Raw Metadata */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400 pt-1">
                      <span>created_at: {log.created_at}</span>
                      <span>error: {log.error ?? 'null'}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
