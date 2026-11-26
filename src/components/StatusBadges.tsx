import React from 'react';
import {
  Flame,
  Thermometer,
  Snowflake,
  CalendarCheck,
  XCircle,
  MessageSquare,
  MessageCircle,
  Mail,
  UserCheck,
  Ban,
  CheckCircle2,
  AlertCircle,
  Clock,
  SkipForward,
  ExternalLink,
} from 'lucide-react';
import { splitTextWithUrls } from '../utils/formatters';

export const StageBadge: React.FC<{ stage?: string | null; size?: 'sm' | 'md' }> = ({
  stage,
  size = 'sm',
}) => {
  const normalized = (stage || 'unknown').toLowerCase();
  const padding = size === 'md' ? 'px-2.5 py-1 text-xs' : 'px-2 py-0.5 text-xs';

  const configMap: Record<
    string,
    { label: string; classes: string; icon: React.ReactNode }
  > = {
    hot: {
      label: 'Hot',
      classes: 'bg-red-50 text-red-700 border-red-200',
      icon: <Flame className="w-3.5 h-3.5 text-red-600" />,
    },
    warm: {
      label: 'Warm',
      classes: 'bg-orange-50 text-orange-700 border-orange-200',
      icon: <Thermometer className="w-3.5 h-3.5 text-orange-600" />,
    },
    cold: {
      label: 'Cold',
      classes: 'bg-sky-50 text-sky-700 border-sky-200',
      icon: <Snowflake className="w-3.5 h-3.5 text-sky-600" />,
    },
    booked: {
      label: 'Booked',
      classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      icon: <CalendarCheck className="w-3.5 h-3.5 text-emerald-600" />,
    },
    lost: {
      label: 'Lost',
      classes: 'bg-slate-100 text-slate-600 border-slate-200',
      icon: <XCircle className="w-3.5 h-3.5 text-slate-500" />,
    },
  };

  const cfg = configMap[normalized] ?? {
    label: stage || 'Not provided',
    classes: 'bg-slate-100 text-slate-700 border-slate-200',
    icon: null,
  };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border font-medium whitespace-nowrap ${padding} ${cfg.classes}`}
    >
      {cfg.icon}
      <span>{cfg.label}</span>
    </span>
  );
};

export const ChannelBadge: React.FC<{ channel?: string | null }> = ({ channel }) => {
  if (!channel) {
    return <span className="text-xs text-slate-400">Not provided</span>;
  }

  const normalized = channel.toLowerCase();
  const configMap: Record<
    string,
    { label: string; classes: string; icon: React.ReactNode }
  > = {
    chat: {
      label: 'Chat',
      classes: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      icon: <MessageSquare className="w-3 h-3" />,
    },
    whatsapp: {
      label: 'WhatsApp',
      classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      icon: <MessageCircle className="w-3 h-3" />,
    },
    email: {
      label: 'Email',
      classes: 'bg-blue-50 text-blue-700 border-blue-200',
      icon: <Mail className="w-3 h-3" />,
    },
  };

  const cfg = configMap[normalized] ?? {
    label: channel,
    classes: 'bg-slate-100 text-slate-700 border-slate-200',
    icon: <MessageSquare className="w-3 h-3" />,
  };

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-xs font-medium whitespace-nowrap ${cfg.classes}`}
    >
      {cfg.icon}
      <span>{cfg.label}</span>
    </span>
  );
};

export const ScoreIndicator: React.FC<{ score?: number | null }> = ({ score }) => {
  if (score === null || score === undefined) {
    return <span className="text-xs text-slate-400">Not provided</span>;
  }

  const clamped = Math.max(0, Math.min(100, score));
  let barColor = 'bg-sky-500';
  let textColor = 'text-slate-700';

  if (clamped >= 80) {
    barColor = 'bg-emerald-500';
    textColor = 'text-emerald-700';
  } else if (clamped >= 65) {
    barColor = 'bg-red-500';
    textColor = 'text-red-700';
  } else if (clamped >= 45) {
    barColor = 'bg-orange-500';
    textColor = 'text-orange-700';
  }

  return (
    <div className="flex items-center gap-2 min-w-[92px]">
      <span className={`text-xs font-semibold tabular-nums w-6 ${textColor}`}>
        {score}
      </span>
      <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${barColor}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
};

export const HandoffBadge: React.FC<{ handoff?: boolean | null }> = ({ handoff }) => {
  if (handoff) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-purple-200 bg-purple-50 text-purple-700 text-xs font-medium whitespace-nowrap">
        <UserCheck className="w-3 h-3" />
        <span>Requested</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full border border-slate-200 bg-slate-50 text-slate-500 text-xs font-medium whitespace-nowrap">
      None
    </span>
  );
};

export const UnsubscribedBadge: React.FC<{ unsubscribed?: boolean | null }> = ({
  unsubscribed,
}) => {
  if (unsubscribed) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-zinc-700 bg-zinc-800 text-zinc-100 text-xs font-medium whitespace-nowrap">
        <Ban className="w-3 h-3" />
        <span>Unsubscribed</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full border border-emerald-200 bg-emerald-50/70 text-emerald-700 text-xs font-medium whitespace-nowrap">
      Subscribed
    </span>
  );
};

export const ActivityStatusBadge: React.FC<{ status?: string | null }> = ({ status }) => {
  const normalized = (status || '').toLowerCase();
  if (normalized === 'success') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700 text-xs font-medium">
        <CheckCircle2 className="w-3 h-3" />
        Success
      </span>
    );
  }
  if (normalized === 'failed') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-red-200 bg-red-50 text-red-700 text-xs font-medium">
        <AlertCircle className="w-3 h-3" />
        Failed
      </span>
    );
  }
  if (normalized === 'skipped') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-amber-200 bg-amber-50 text-amber-700 text-xs font-medium">
        <SkipForward className="w-3 h-3" />
        Skipped
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full border border-slate-200 bg-slate-50 text-slate-700 text-xs font-medium">
      {status || 'Unknown'}
    </span>
  );
};

export const FollowupStatusBadge: React.FC<{ status?: string | null }> = ({ status }) => {
  const normalized = (status || '').toLowerCase();
  if (normalized === 'done') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700 text-xs font-medium">
        <CheckCircle2 className="w-3 h-3" />
        Done
      </span>
    );
  }
  if (normalized === 'pending') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-amber-200 bg-amber-50 text-amber-700 text-xs font-medium">
        <Clock className="w-3 h-3" />
        Pending
      </span>
    );
  }
  if (normalized === 'cancelled') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-slate-300 bg-slate-100 text-slate-700 text-xs font-medium">
        <Ban className="w-3 h-3" />
        Cancelled
      </span>
    );
  }
  if (normalized === 'failed') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-red-200 bg-red-50 text-red-700 text-xs font-medium">
        <AlertCircle className="w-3 h-3" />
        Failed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full border border-slate-200 bg-slate-50 text-slate-600 text-xs font-medium">
      {status || 'Unknown'}
    </span>
  );
};

export const RichTextWithLinks: React.FC<{ text: string; linkClassName?: string }> = ({
  text,
  linkClassName = 'text-indigo-600 hover:text-indigo-700 underline underline-offset-2 inline-flex items-center gap-0.5 break-all',
}) => {
  const segments = splitTextWithUrls(text);

  return (
    <span className="whitespace-pre-wrap break-words">
      {segments.map((segment, index) =>
        segment.type === 'url' ? (
          <a
            key={`${segment.value}-${index}`}
            href={segment.value}
            target="_blank"
            rel="noopener noreferrer"
            className={linkClassName}
            onClick={(e) => e.stopPropagation()}
          >
            <span>{segment.value}</span>
            <ExternalLink className="w-3 h-3 inline shrink-0" />
          </a>
        ) : (
          <React.Fragment key={index}>{segment.value}</React.Fragment>
        )
      )}
    </span>
  );
};
