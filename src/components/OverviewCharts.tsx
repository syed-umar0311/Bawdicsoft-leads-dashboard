import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  PieChart,
  Pie,
} from 'recharts';
import type { Lead } from '../types/leads';

interface OverviewChartsProps {
  leads: Lead[];
  onFilterStage?: (stage: string) => void;
  onFilterSource?: (source: string) => void;
}

const STAGE_COLORS: Record<string, string> = {
  Hot: '#ef4444',
  Warm: '#f97316',
  Cold: '#3b82f6',
  Booked: '#10b981',
  Lost: '#64748b',
};

const SOURCE_COLORS: Record<string, string> = {
  Chat: '#6366f1',
  WhatsApp: '#10b981',
  Email: '#0ea5e9',
};

const CONVERSION_COLORS: Record<string, string> = {
  'Total Leads': '#0f172a',
  'Booked Leads': '#10b981',
  'Lost Leads': '#94a3b8',
  'Handoff Required': '#8b5cf6',
};

const SCORE_COLORS = ['#94a3b8', '#38bdf8', '#f97316', '#ef4444', '#10b981'];

export const OverviewCharts: React.FC<OverviewChartsProps> = ({
  leads,
  onFilterStage,
  onFilterSource,
}) => {
  const stageData = useMemo(() => {
    const counts = {
      hot: 0,
      warm: 0,
      cold: 0,
      booked: 0,
      lost: 0,
    };
    for (const lead of leads) {
      const s = (lead.stage || '').toLowerCase();
      if (s in counts) {
        counts[s as keyof typeof counts] += 1;
      }
    }
    return [
      { name: 'Hot', key: 'hot', count: counts.hot },
      { name: 'Warm', key: 'warm', count: counts.warm },
      { name: 'Cold', key: 'cold', count: counts.cold },
      { name: 'Booked', key: 'booked', count: counts.booked },
      { name: 'Lost', key: 'lost', count: counts.lost },
    ];
  }, [leads]);

  const sourceData = useMemo(() => {
    const counts = {
      chat: 0,
      whatsapp: 0,
      email: 0,
    };
    for (const lead of leads) {
      const src = (lead.source_channel || '').toLowerCase();
      if (src in counts) {
        counts[src as keyof typeof counts] += 1;
      }
    }
    return [
      { name: 'Chat', key: 'chat', value: counts.chat },
      { name: 'WhatsApp', key: 'whatsapp', value: counts.whatsapp },
      { name: 'Email', key: 'email', value: counts.email },
    ];
  }, [leads]);

  const conversionData = useMemo(() => {
    const total = leads.length;
    const booked = leads.filter(
      (l) => l.call_booked === true || (l.stage || '').toLowerCase() === 'booked'
    ).length;
    const lost = leads.filter((l) => (l.stage || '').toLowerCase() === 'lost').length;
    const handoff = leads.filter((l) => l.handoff === true).length;

    return [
      { name: 'Total Leads', count: total },
      { name: 'Booked Leads', count: booked },
      { name: 'Lost Leads', count: lost },
      { name: 'Handoff Required', count: handoff },
    ];
  }, [leads]);

  const scoreDistributionData = useMemo(() => {
    const buckets = [
      { range: '0-20', min: 0, max: 20, count: 0 },
      { range: '21-40', min: 21, max: 40, count: 0 },
      { range: '41-60', min: 41, max: 60, count: 0 },
      { range: '61-80', min: 61, max: 80, count: 0 },
      { range: '81-100', min: 81, max: 100, count: 0 },
    ];

    for (const lead of leads) {
      if (typeof lead.score !== 'number') continue;
      const bucket = buckets.find(
        (b) => lead.score! >= b.min && lead.score! <= b.max
      );
      if (bucket) bucket.count += 1;
    }
    return buckets;
  }, [leads]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* 1. Leads by Stage */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-2xs min-w-0">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Leads by Stage</h3>
            <p className="text-xs text-slate-500">
              Click a bar to filter table by pipeline stage
            </p>
          </div>
          <span className="text-xs font-medium text-slate-400">
            {leads.length} total
          </span>
        </div>
        <div className="h-56 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart
              data={stageData}
              margin={{ top: 8, right: 12, left: -18, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 12, fill: '#64748b' }}
                axisLine={{ stroke: '#e2e8f0' }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 12, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: '#f8fafc' }}
                contentStyle={{
                  backgroundColor: '#ffffff',
                  borderColor: '#e2e8f0',
                  borderRadius: '0.5rem',
                  fontSize: '12px',
                  boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.08)',
                }}
              />
              <Bar
                dataKey="count"
                name="Leads"
                radius={[6, 6, 0, 0]}
                className="cursor-pointer"
                onClick={(entry) => {
                  if (entry && typeof entry.key === 'string') {
                    onFilterStage?.(entry.key);
                  }
                }}
              >
                {stageData.map((entry) => (
                  <Cell
                    key={entry.name}
                    fill={STAGE_COLORS[entry.name] || '#64748b'}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 2. Lead Sources */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-2xs min-w-0">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Lead Sources</h3>
            <p className="text-xs text-slate-500">
              Distribution across Chat, WhatsApp, and Email
            </p>
          </div>
          <span className="text-xs font-medium text-slate-400">3 channels</span>
        </div>
        <div className="h-56 w-full flex flex-col sm:flex-row items-center gap-4 min-w-0">
          <div className="w-full sm:w-1/2 h-44 sm:h-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <PieChart>
                <Pie
                  data={sourceData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={48}
                  outerRadius={76}
                  paddingAngle={3}
                  className="cursor-pointer"
                  onClick={(entry) => {
                    if (entry && typeof entry.key === 'string') {
                      onFilterSource?.(entry.key);
                    }
                  }}
                >
                  {sourceData.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={SOURCE_COLORS[entry.name] || '#64748b'}
                      stroke="#ffffff"
                      strokeWidth={2}
                    />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderColor: '#e2e8f0',
                    borderRadius: '0.5rem',
                    fontSize: '12px',
                    boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.08)',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="w-full sm:w-1/2 space-y-2.5">
            {sourceData.map((item) => {
              const pct =
                leads.length > 0 ? Math.round((item.value / leads.length) * 100) : 0;
              return (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => onFilterSource?.(item.key)}
                  className="w-full flex items-center justify-between p-2 rounded-lg border border-slate-100 hover:bg-slate-50 hover:border-slate-200 transition-colors text-left"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: SOURCE_COLORS[item.name] }}
                    />
                    <span className="text-xs font-medium text-slate-700">
                      {item.name}
                    </span>
                  </div>
                  <div className="text-xs tabular-nums">
                    <span className="font-semibold text-slate-900">{item.value}</span>
                    <span className="text-slate-400 ml-1">({pct}%)</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3. Lead Conversion Overview */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-2xs min-w-0">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Lead Conversion Overview
            </h3>
            <p className="text-xs text-slate-500">
              Comparison of total, booked, lost, and handoff leads
            </p>
          </div>
        </div>
        <div className="h-56 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart
              data={conversionData}
              layout="vertical"
              margin={{ top: 4, right: 20, left: 20, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
              <XAxis
                type="number"
                allowDecimals={false}
                tick={{ fontSize: 12, fill: '#64748b' }}
                axisLine={{ stroke: '#e2e8f0' }}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="name"
                width={112}
                tick={{ fontSize: 12, fill: '#475569' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: '#f8fafc' }}
                contentStyle={{
                  backgroundColor: '#ffffff',
                  borderColor: '#e2e8f0',
                  borderRadius: '0.5rem',
                  fontSize: '12px',
                  boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.08)',
                }}
              />
              <Bar dataKey="count" name="Leads" radius={[0, 6, 6, 0]} barSize={22}>
                {conversionData.map((entry) => (
                  <Cell
                    key={entry.name}
                    fill={CONVERSION_COLORS[entry.name] || '#475569'}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 4. Lead Score Distribution */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-5 shadow-2xs min-w-0">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Lead Score Distribution
            </h3>
            <p className="text-xs text-slate-500">
              Lead qualification spread across 0–100 score bands
            </p>
          </div>
          <span className="text-xs font-medium text-slate-400">Score bands</span>
        </div>
        <div className="h-56 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart
              data={scoreDistributionData}
              margin={{ top: 8, right: 12, left: -18, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis
                dataKey="range"
                tick={{ fontSize: 12, fill: '#64748b' }}
                axisLine={{ stroke: '#e2e8f0' }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 12, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: '#f8fafc' }}
                contentStyle={{
                  backgroundColor: '#ffffff',
                  borderColor: '#e2e8f0',
                  borderRadius: '0.5rem',
                  fontSize: '12px',
                  boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.08)',
                }}
              />
              <Bar dataKey="count" name="Leads" radius={[6, 6, 0, 0]}>
                {scoreDistributionData.map((entry, idx) => (
                  <Cell
                    key={entry.range}
                    fill={SCORE_COLORS[idx % SCORE_COLORS.length]}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
