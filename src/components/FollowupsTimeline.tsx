import React, { useMemo } from 'react';
import { CalendarClock, Send, Info } from 'lucide-react';
import type { FollowupItem } from '../types/leads';
import { formatReadableDateTime } from '../utils/formatters';
import { ChannelBadge, FollowupStatusBadge } from './StatusBadges';

interface FollowupsTimelineProps {
  followups?: FollowupItem[] | null;
}

export const FollowupsTimeline: React.FC<FollowupsTimelineProps> = ({ followups }) => {
  const sortedFollowups = useMemo(() => {
    const items = Array.isArray(followups) ? [...followups] : [];
    return items.sort((a, b) => a.step - b.step);
  }, [followups]);

  if (sortedFollowups.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
        No follow-up automation steps scheduled for this lead.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <CalendarClock className="w-4 h-4 text-slate-400" />
        <span>
          {sortedFollowups.length} follow-up step
          {sortedFollowups.length === 1 ? '' : 's'} in sequence
        </span>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-2xs">
        <table className="w-full text-left border-collapse min-w-[680px]">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="py-2.5 px-3.5">Step</th>
              <th className="py-2.5 px-3.5">Type</th>
              <th className="py-2.5 px-3.5">Target Channel</th>
              <th className="py-2.5 px-3.5">Scheduled Run Time (run_at)</th>
              <th className="py-2.5 px-3.5">Status</th>
              <th className="py-2.5 px-3.5">Sent Via</th>
              <th className="py-2.5 px-3.5">Cancellation Reason</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {sortedFollowups.map((item, idx) => {
              const isCancelled = (item.status || '').toLowerCase() === 'cancelled';
              const isFailed = (item.status || '').toLowerCase() === 'failed';

              return (
                <tr
                  key={`step-${item.step}-${idx}`}
                  className={
                    isFailed
                      ? 'bg-red-50/40'
                      : isCancelled
                        ? 'bg-slate-50/60'
                        : 'bg-white'
                  }
                >
                  <td className="py-3 px-3.5 font-semibold text-slate-900 whitespace-nowrap">
                    Step {item.step}
                  </td>
                  <td className="py-3 px-3.5 capitalize font-medium text-slate-700 whitespace-nowrap">
                    {item.type}
                  </td>
                  <td className="py-3 px-3.5">
                    <ChannelBadge channel={item.channel} />
                  </td>
                  <td className="py-3 px-3.5 whitespace-nowrap">
                    <div className="text-slate-700 font-medium">
                      {formatReadableDateTime(item.run_at)}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400">
                      {item.run_at}
                    </div>
                  </td>
                  <td className="py-3 px-3.5">
                    <FollowupStatusBadge status={item.status} />
                  </td>
                  <td className="py-3 px-3.5 whitespace-nowrap">
                    {item.sent_via ? (
                      <div className="inline-flex items-center gap-1.5">
                        <Send className="w-3 h-3 text-slate-400" />
                        <ChannelBadge channel={item.sent_via} />
                      </div>
                    ) : (
                      <span className="text-slate-400 italic">Not provided</span>
                    )}
                  </td>
                  <td className="py-3 px-3.5">
                    {item.cancel_reason ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 font-mono text-[11px]">
                        <Info className="w-3 h-3 shrink-0" />
                        {item.cancel_reason}
                      </span>
                    ) : (
                      <span className="text-slate-400 italic">None</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
