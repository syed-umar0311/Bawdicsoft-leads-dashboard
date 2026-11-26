import React from 'react';
import {
  Users,
  Flame,
  Thermometer,
  Snowflake,
  CalendarCheck,
  XCircle,
  UserCheck,
  Ban,
} from 'lucide-react';
import type { Lead } from '../types/leads';

interface OverviewKpisProps {
  leads: Lead[];
  activeQuickFilter?: string | null;
  onQuickFilter?: (filterKey: string) => void;
}

export const OverviewKpis: React.FC<OverviewKpisProps> = ({
  leads,
  activeQuickFilter,
  onQuickFilter,
}) => {
  const totalLeads = leads.length;
  const hotLeads = leads.filter((l) => (l.stage || '').toLowerCase() === 'hot').length;
  const warmLeads = leads.filter((l) => (l.stage || '').toLowerCase() === 'warm').length;
  const coldLeads = leads.filter((l) => (l.stage || '').toLowerCase() === 'cold').length;
  const bookedCalls = leads.filter(
    (l) => l.call_booked === true || (l.stage || '').toLowerCase() === 'booked'
  ).length;
  const lostLeads = leads.filter((l) => (l.stage || '').toLowerCase() === 'lost').length;
  const handoffRequests = leads.filter((l) => l.handoff === true).length;
  const unsubscribedLeads = leads.filter((l) => l.unsubscribed === true).length;

  const cards = [
    {
      key: 'all',
      label: 'Total Leads',
      value: totalLeads,
      icon: <Users className="w-4 h-4 text-slate-700" />,
      iconBg: 'bg-slate-100',
      accent: 'text-slate-900',
      ring: 'ring-slate-900/15 border-slate-400',
      subtext: 'All captured leads',
    },
    {
      key: 'stage:hot',
      label: 'Hot Leads',
      value: hotLeads,
      icon: <Flame className="w-4 h-4 text-red-600" />,
      iconBg: 'bg-red-50',
      accent: 'text-red-700',
      ring: 'ring-red-500/20 border-red-400',
      subtext: 'High purchase intent',
    },
    {
      key: 'stage:warm',
      label: 'Warm Leads',
      value: warmLeads,
      icon: <Thermometer className="w-4 h-4 text-orange-600" />,
      iconBg: 'bg-orange-50',
      accent: 'text-orange-700',
      ring: 'ring-orange-500/20 border-orange-400',
      subtext: 'Active nurturing',
    },
    {
      key: 'stage:cold',
      label: 'Cold Leads',
      value: coldLeads,
      icon: <Snowflake className="w-4 h-4 text-sky-600" />,
      iconBg: 'bg-sky-50',
      accent: 'text-sky-700',
      ring: 'ring-sky-500/20 border-sky-400',
      subtext: 'Early exploration',
    },
    {
      key: 'booked:true',
      label: 'Booked Calls',
      value: bookedCalls,
      icon: <CalendarCheck className="w-4 h-4 text-emerald-600" />,
      iconBg: 'bg-emerald-50',
      accent: 'text-emerald-700',
      ring: 'ring-emerald-500/20 border-emerald-400',
      subtext: 'Scheduled meetings',
    },
    {
      key: 'stage:lost',
      label: 'Lost Leads',
      value: lostLeads,
      icon: <XCircle className="w-4 h-4 text-slate-500" />,
      iconBg: 'bg-slate-100',
      accent: 'text-slate-700',
      ring: 'ring-slate-400/20 border-slate-400',
      subtext: 'Closed / lost',
    },
    {
      key: 'handoff:true',
      label: 'Handoff Requests',
      value: handoffRequests,
      icon: <UserCheck className="w-4 h-4 text-purple-600" />,
      iconBg: 'bg-purple-50',
      accent: 'text-purple-700',
      ring: 'ring-purple-500/20 border-purple-400',
      subtext: 'Human follow-up needed',
    },
    {
      key: 'unsubscribed:true',
      label: 'Unsubscribed Leads',
      value: unsubscribedLeads,
      icon: <Ban className="w-4 h-4 text-zinc-700" />,
      iconBg: 'bg-zinc-200',
      accent: 'text-zinc-800',
      ring: 'ring-zinc-500/20 border-zinc-400',
      subtext: 'Opted out of outreach',
    },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3">
      {cards.map((card) => {
        const isSelected = activeQuickFilter === card.key;
        return (
          <button
            key={card.key}
            type="button"
            onClick={() => onQuickFilter?.(card.key)}
            className={`text-left bg-white rounded-xl border p-3.5 shadow-2xs transition-all hover:shadow-sm hover:border-slate-300 focus:outline-none ${
              isSelected
                ? `ring-2 ${card.ring}`
                : 'border-slate-200/90'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 truncate">
                {card.label}
              </span>
              <div className={`p-1.5 rounded-lg shrink-0 ${card.iconBg}`}>
                {card.icon}
              </div>
            </div>
            <div className={`text-2xl font-bold tabular-nums mt-2 ${card.accent}`}>
              {card.value}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5 truncate">
              {card.subtext}
            </div>
          </button>
        );
      })}
    </div>
  );
};
