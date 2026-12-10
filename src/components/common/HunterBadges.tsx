import React from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  CircleDashed,
  CircleHelp,
  Clock,
  Globe,
  Loader2,
  Mail,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
  XCircle,
} from 'lucide-react';
import type { CampaignLeadStage, TemplateTier } from '../../types/campaigns';
import type {
  CheckStatus,
  DiscoveryMethod,
  EmailType,
  FinderClassification,
  JobStatus,
  VerificationStatus,
} from '../../types/hunter';

export const JOB_STATUS_LABEL: Record<JobStatus, string> = {
  queued: 'Queued',
  running: 'Running',
  completed: 'Completed',
  partial: 'Partial',
  failed: 'Failed',
  cancelled: 'Cancelled',
};

export const VERIFICATION_LABEL: Record<VerificationStatus, string> = {
  mail_capable_domain: 'Mail-capable domain',
  valid_format: 'Valid format',
  role_based: 'Role address',
  disposable: 'Disposable',
  no_mx_records: 'No MX records',
  invalid_format: 'Invalid syntax',
  uncertain: 'Uncertain',
  unknown: 'Not verified',
};

export const EMAIL_TYPE_LABEL: Record<EmailType, string> = {
  general: 'General',
  sales: 'Sales',
  support: 'Support',
  marketing: 'Marketing',
  hr: 'HR',
  other: 'Other',
  unknown: 'Unknown',
};

export const METHOD_LABEL: Record<DiscoveryMethod, string> = {
  mailto: 'Mailto link',
  page_text: 'Page text',
  obfuscated: 'Obfuscated text',
  sitemap_page: 'Sitemap page',
  document: 'PDF document',
  subdomain_page: 'Subdomain',
  pattern_predicted: 'Pattern predicted',
};

export const JobStatusBadge: React.FC<{ status: JobStatus | string }> = ({ status }) => {
  const map: Record<string, { label: string; classes: string; icon: React.ReactNode }> = {
    queued: {
      label: 'Queued',
      classes: 'bg-slate-100 text-slate-700 border-slate-200',
      icon: <Clock className="w-3 h-3 text-slate-500" />,
    },
    pending: {
      label: 'Queued',
      classes: 'bg-slate-100 text-slate-700 border-slate-200',
      icon: <Clock className="w-3 h-3 text-slate-500" />,
    },
    running: {
      label: 'Running',
      classes: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      icon: <Loader2 className="w-3 h-3 text-indigo-600 animate-spin" />,
    },
    completed: {
      label: 'Completed',
      classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      icon: <CheckCircle2 className="w-3 h-3 text-emerald-600" />,
    },
    partial: {
      label: 'Partial',
      classes: 'bg-amber-50 text-amber-800 border-amber-200',
      icon: <AlertTriangle className="w-3 h-3 text-amber-600" />,
    },
    stopped: {
      label: 'Stopped',
      classes: 'bg-amber-50 text-amber-800 border-amber-200',
      icon: <Ban className="w-3 h-3 text-amber-600" />,
    },
    cancelled: {
      label: 'Cancelled',
      classes: 'bg-slate-100 text-slate-600 border-slate-200',
      icon: <Ban className="w-3 h-3 text-slate-500" />,
    },
    failed: {
      label: 'Failed',
      classes: 'bg-red-50 text-red-700 border-red-200',
      icon: <XCircle className="w-3 h-3 text-red-600" />,
    },
  };
  const cfg = map[status] ?? {
    label: status,
    classes: 'bg-slate-100 text-slate-700 border-slate-200',
    icon: <CircleDashed className="w-3 h-3" />,
  };
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs font-medium whitespace-nowrap ${cfg.classes}`}>
      {cfg.icon}
      <span>{cfg.label}</span>
    </span>
  );
};

export const VerificationBadge: React.FC<{ status: VerificationStatus | string }> = ({ status }) => {
  const map: Record<string, { label: string; classes: string; icon: React.ReactNode }> = {
    mail_capable_domain: {
      label: VERIFICATION_LABEL.mail_capable_domain,
      classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      icon: <ShieldCheck className="w-3 h-3 text-emerald-600" />,
    },
    valid_format: {
      label: VERIFICATION_LABEL.valid_format,
      classes: 'bg-sky-50 text-sky-700 border-sky-200',
      icon: <CheckCircle2 className="w-3 h-3 text-sky-600" />,
    },
    role_based: {
      label: VERIFICATION_LABEL.role_based,
      classes: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      icon: <Users className="w-3 h-3 text-indigo-600" />,
    },
    disposable: {
      label: VERIFICATION_LABEL.disposable,
      classes: 'bg-red-50 text-red-700 border-red-200',
      icon: <ShieldAlert className="w-3 h-3 text-red-600" />,
    },
    no_mx_records: {
      label: VERIFICATION_LABEL.no_mx_records,
      classes: 'bg-red-50 text-red-700 border-red-200',
      icon: <XCircle className="w-3 h-3 text-red-600" />,
    },
    invalid_format: {
      label: VERIFICATION_LABEL.invalid_format,
      classes: 'bg-red-50 text-red-700 border-red-200',
      icon: <XCircle className="w-3 h-3 text-red-600" />,
    },
    uncertain: {
      label: VERIFICATION_LABEL.uncertain,
      classes: 'bg-amber-50 text-amber-800 border-amber-200',
      icon: <AlertTriangle className="w-3 h-3 text-amber-600" />,
    },
    unknown: {
      label: VERIFICATION_LABEL.unknown,
      classes: 'bg-slate-100 text-slate-600 border-slate-200',
      icon: <CircleHelp className="w-3 h-3 text-slate-400" />,
    },
  };
  const cfg = map[status] ?? map.unknown;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs font-medium whitespace-nowrap ${cfg.classes}`}>
      {cfg.icon}
      <span>{cfg.label}</span>
    </span>
  );
};

export const CheckBadge: React.FC<{ status: CheckStatus }> = ({ status }) => {
  const map: Record<CheckStatus, { label: string; classes: string; icon: React.ReactNode }> = {
    pass: {
      label: 'Pass',
      classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      icon: <CheckCircle2 className="w-3 h-3 text-emerald-600" />,
    },
    fail: {
      label: 'Fail',
      classes: 'bg-red-50 text-red-700 border-red-200',
      icon: <XCircle className="w-3 h-3 text-red-600" />,
    },
    unknown: {
      label: 'Unknown',
      classes: 'bg-amber-50 text-amber-800 border-amber-200',
      icon: <CircleHelp className="w-3 h-3 text-amber-600" />,
    },
    skipped: {
      label: 'Skipped',
      classes: 'bg-slate-100 text-slate-500 border-slate-200',
      icon: <CircleDashed className="w-3 h-3 text-slate-400" />,
    },
  };
  const cfg = map[status] ?? map.unknown;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-medium whitespace-nowrap ${cfg.classes}`}>
      {cfg.icon}
      <span>{cfg.label}</span>
    </span>
  );
};

export const ClassificationBadge: React.FC<{ classification: FinderClassification }> = ({
  classification,
}) => {
  if (classification === 'publicly_discovered') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-emerald-200 bg-emerald-50 text-emerald-700 text-xs font-semibold">
        <Globe className="w-3 h-3" />
        Publicly discovered
      </span>
    );
  }
  if (classification === 'pattern_predicted') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-amber-200 bg-amber-50 text-amber-800 text-xs font-semibold">
        <Sparkles className="w-3 h-3" />
        Pattern predicted
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-slate-200 bg-slate-100 text-slate-600 text-xs font-semibold">
      <CircleHelp className="w-3 h-3" />
      Unknown
    </span>
  );
};

export const PredictedBadge: React.FC<{ predicted: boolean }> = ({ predicted }) =>
  predicted ? (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-amber-200 bg-amber-50 text-amber-800 text-[11px] font-medium">
      <Sparkles className="w-3 h-3" />
      Predicted
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-emerald-200 bg-emerald-50 text-emerald-700 text-[11px] font-medium">
      <Globe className="w-3 h-3" />
      Discovered
    </span>
  );

export const TemplateTierBadge: React.FC<{ tier: TemplateTier | string }> = ({ tier }) => {
  const map: Record<string, { label: string; classes: string }> = {
    low: { label: 'Low', classes: 'bg-rose-50 text-rose-700 border-rose-200' },
    medium: { label: 'Medium', classes: 'bg-amber-50 text-amber-800 border-amber-200' },
    high: { label: 'High', classes: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  };
  const cfg = map[tier] ?? { label: tier, classes: 'bg-slate-100 text-slate-700 border-slate-200' };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-xs font-semibold ${cfg.classes}`}>
      {cfg.label}
    </span>
  );
};

export const CampaignStageBadge: React.FC<{ stage: CampaignLeadStage | string }> = ({ stage }) => {
  const map: Record<string, { label: string; classes: string; spin?: boolean; icon?: React.ReactNode }> = {
    queued: { label: 'Waiting', classes: 'bg-slate-100 text-slate-600 border-slate-200', icon: <Clock className="w-3 h-3" /> },
    auditing: { label: 'Auditing…', classes: 'bg-indigo-50 text-indigo-700 border-indigo-200', spin: true },
    audited: { label: 'Scored', classes: 'bg-sky-50 text-sky-700 border-sky-200', icon: <CheckCircle2 className="w-3 h-3" /> },
    sending: { label: 'Sending…', classes: 'bg-indigo-50 text-indigo-700 border-indigo-200', spin: true },
    sent: { label: 'Sent', classes: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: <Send className="w-3 h-3" /> },
    previewed: { label: 'Preview saved', classes: 'bg-slate-100 text-slate-700 border-slate-200', icon: <Mail className="w-3 h-3" /> },
    failed: { label: 'Failed', classes: 'bg-red-50 text-red-700 border-red-200', icon: <XCircle className="w-3 h-3" /> },
  };
  const cfg = map[stage] ?? map.queued;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs font-medium whitespace-nowrap ${cfg.classes}`}>
      {cfg.spin ? <Loader2 className="w-3 h-3 animate-spin" /> : cfg.icon}
      <span>{cfg.label}</span>
    </span>
  );
};

export const EmailLogStatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const map: Record<string, { label: string; classes: string; icon: React.ReactNode }> = {
    sent: {
      label: 'Sent',
      classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      icon: <Send className="w-3 h-3 text-emerald-600" />,
    },
    test_sent: {
      label: 'Test',
      classes: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      icon: <Mail className="w-3 h-3 text-indigo-600" />,
    },
    previewed: {
      label: 'Preview',
      classes: 'bg-slate-100 text-slate-700 border-slate-200',
      icon: <Mail className="w-3 h-3 text-slate-500" />,
    },
    audit_failed: {
      label: 'Audit failed',
      classes: 'bg-red-50 text-red-700 border-red-200',
      icon: <XCircle className="w-3 h-3 text-red-600" />,
    },
    send_failed: {
      label: 'Send failed',
      classes: 'bg-red-50 text-red-700 border-red-200',
      icon: <XCircle className="w-3 h-3 text-red-600" />,
    },
  };
  const cfg = map[status] ?? {
    label: status,
    classes: 'bg-slate-100 text-slate-700 border-slate-200',
    icon: <Mail className="w-3 h-3" />,
  };
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs font-medium whitespace-nowrap ${cfg.classes}`}>
      {cfg.icon}
      <span>{cfg.label}</span>
    </span>
  );
};

export const AuditScorePill: React.FC<{ score?: string | number | null; lowBelow?: number; highFrom?: number }> = ({
  score,
  lowBelow = 50,
  highFrom = 70,
}) => {
  if (score === '' || score === null || score === undefined) {
    return <span className="text-slate-400 text-xs">—</span>;
  }
  const n = Number(score);
  if (!Number.isFinite(n)) return <span className="text-slate-400 text-xs">—</span>;
  const cls =
    n < lowBelow
      ? 'bg-rose-50 text-rose-700 border-rose-200'
      : n < highFrom
        ? 'bg-amber-50 text-amber-800 border-amber-200'
        : 'bg-emerald-50 text-emerald-700 border-emerald-200';
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md border text-xs font-bold tabular-nums ${cls}`}>
      {n}
    </span>
  );
};
