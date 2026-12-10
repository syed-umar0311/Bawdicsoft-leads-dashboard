import React, { useEffect, useState } from 'react';
import {
  X,
  Flame,
  HelpCircle,
  CalendarCheck,
  ExternalLink,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  Clock,
  Info,
  Trash2,
  AlertTriangle,
  Loader2,
  Globe,
  MailCheck,
} from 'lucide-react';
import { hunterApi } from '../services/hunterApi';
import { domainFromEmail } from '../services/integrationsApi';
import type { Verification } from '../types/hunter';
import { VerificationBadge } from './common/HunterBadges';
import type { Lead } from '../types/leads';
import {
  displayBoolean,
  displayValue,
  formatPropertyKey,
  formatReadableDateTime,
  renderDynamicValue,
} from '../utils/formatters';
import {
  StageBadge,
  ChannelBadge,
  ScoreIndicator,
  HandoffBadge,
  UnsubscribedBadge,
  RichTextWithLinks,
} from './StatusBadges';
import { ConversationViewer } from './ConversationViewer';
import { ActivityTimeline } from './ActivityTimeline';
import { adminKeyStore, DeleteLeadError } from '../services/leadsApi';
import { FollowupsTimeline } from './FollowupsTimeline';

interface LeadDetailDrawerProps {
  lead: Lead | null;
  onClose: () => void;
  /** Permanently deletes the lead and all associated data. Rejects with an Error on failure. */
  onDelete?: (lead: Lead, adminKey: string) => Promise<void>;
  onInspectDomain?: (domain: string) => void;
}

type DetailTab = 'all' | 'overview' | 'conversations' | 'activity' | 'followups';

const KNOWN_LEAD_KEYS = new Set([
  '_id',
  'tenant_id',
  'demo',
  'name',
  'email',
  'phone',
  'whatsapp_chat_id',
  'whatsapp',
  'stage',
  'score',
  'interest',
  'summary',
  'open_questions',
  'source_channel',
  'consent',
  'unsubscribed',
  'unsubscribed_at',
  'unsubscribed_via',
  'handoff',
  'handoff_at',
  'nurture_started_at',
  'created_at',
  'updated_at',
  'whatsapp_welcome_at',
  'hot_alert_at',
  'last_contact_at',
  'whatsapp_confirmed',
  'call_booked',
  'call_time',
  'meeting',
  'conversations',
  'activity',
  'followups',
]);

const KNOWN_CONSENT_KEYS = new Set(['email', 'email_at', 'whatsapp', 'whatsapp_at']);
const KNOWN_MEETING_KEYS = new Set([
  'uid',
  'start',
  'start_text',
  'meeting_url',
  'booked_at',
]);

const FieldItem: React.FC<{
  label: string;
  rawKey?: string;
  children: React.ReactNode;
  fullWidth?: boolean;
}> = ({ label, rawKey, children, fullWidth = false }) => (
  <div className={fullWidth ? 'sm:col-span-2' : ''}>
    <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
      <span>{label}</span>
      {rawKey && (
        <code className="text-[10px] text-slate-400 bg-slate-100 px-1 rounded">
          {rawKey}
        </code>
      )}
    </div>
    <div className="mt-1 text-xs sm:text-[13px] text-slate-900 break-words">
      {children}
    </div>
  </div>
);

const TimestampValue: React.FC<{ iso?: string | null }> = ({ iso }) => {
  if (!iso) {
    return <span className="text-slate-400 italic">Not provided</span>;
  }
  return (
    <div>
      <div className="font-medium text-slate-800">{formatReadableDateTime(iso)}</div>
      <div className="text-[10px] font-mono text-slate-400 mt-0.5">{iso}</div>
    </div>
  );
};

const BooleanPill: React.FC<{
  value?: boolean | null;
  trueText?: string;
  falseText?: string;
}> = ({ value, trueText = 'Yes', falseText = 'No' }) => {
  if (value === true) {
    return (
      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
        <CheckCircle2 className="w-3.5 h-3.5" />
        {trueText}
      </span>
    );
  }
  if (value === false) {
    return (
      <span className="inline-flex items-center gap-1 text-slate-600">
        <XCircle className="w-3.5 h-3.5 text-slate-400" />
        {falseText}
      </span>
    );
  }
  return <span className="text-slate-400 italic">Not provided</span>;
};

export const LeadDetailDrawer: React.FC<LeadDetailDrawerProps> = ({
  lead,
  onClose,
  onDelete,
  onInspectDomain,
}) => {
  const [activeTab, setActiveTab] = useState<DetailTab>('all');
  const [confirmingDelete, setConfirmingDelete] = useState<boolean>(false);
  const [deleting, setDeleting] = useState<boolean>(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [adminKey, setAdminKey] = useState<string>(() => adminKeyStore.get());
  const [needsAdminKey, setNeedsAdminKey] = useState<boolean>(() => !!adminKeyStore.get());
  const [verifyingEmail, setVerifyingEmail] = useState<boolean>(false);
  const [verification, setVerification] = useState<Verification | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab('all');
    setConfirmingDelete(false);
    setDeleting(false);
    setDeleteError(null);
    setVerification(null);
    setVerifyError(null);
    setVerifyingEmail(false);
  }, [lead?._id]);

  useEffect(() => {
    if (!lead) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || deleting) return;
      if (confirmingDelete) setConfirmingDelete(false);
      else onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lead, onClose, confirmingDelete, deleting]);

  if (!lead) return null;

  const isHot = (lead.stage || '').toLowerCase() === 'hot';
  const openQuestions = Array.isArray(lead.open_questions) ? lead.open_questions : [];
  const conversationsCount = Array.isArray(lead.conversations)
    ? lead.conversations.length
    : 0;
  const activityCount = Array.isArray(lead.activity) ? lead.activity.length : 0;
  const followupsCount = Array.isArray(lead.followups) ? lead.followups.length : 0;

  const extraLeadEntries = Object.entries(lead).filter(
    ([k]) => !KNOWN_LEAD_KEYS.has(k)
  );
  const extraConsentEntries =
    lead.consent && typeof lead.consent === 'object'
      ? Object.entries(lead.consent).filter(([k]) => !KNOWN_CONSENT_KEYS.has(k))
      : [];
  const extraMeetingEntries =
    lead.meeting && typeof lead.meeting === 'object'
      ? Object.entries(lead.meeting).filter(([k]) => !KNOWN_MEETING_KEYS.has(k))
      : [];

  const tabs: Array<{ id: DetailTab; label: string }> = [
    { id: 'all', label: 'All Sections' },
    { id: 'overview', label: 'Profile & Status' },
    { id: 'conversations', label: `Conversations (${conversationsCount})` },
    { id: 'activity', label: `Activity (${activityCount})` },
    { id: 'followups', label: `Follow-ups (${followupsCount})` },
  ];

  const showOverview = activeTab === 'all' || activeTab === 'overview';
  const showConversations = activeTab === 'all' || activeTab === 'conversations';
  const showActivity = activeTab === 'all' || activeTab === 'activity';
  const showFollowups = activeTab === 'all' || activeTab === 'followups';

  const handleConfirmDelete = async () => {
    if (!onDelete) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await onDelete(lead, adminKey.trim());
    } catch (err) {
      if (err instanceof DeleteLeadError && err.status === 401) setNeedsAdminKey(true);
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete lead.');
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`Lead profile for ${displayValue(lead.name)}`}
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs transition-opacity"
        onClick={deleting ? undefined : onClose}
      />

      {/* Slide-over Panel */}
      <div className="relative z-10 w-full max-w-4xl bg-slate-50 h-full shadow-2xl border-l border-slate-200 flex flex-col">
        {/* Sticky Drawer Header */}
        <header className="bg-white border-b border-slate-200 px-5 sm:px-6 py-4 shrink-0">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-bold text-slate-900 truncate">
                  {displayValue(lead.name)}
                </h2>
                {isHot && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-600 text-white text-xs font-bold uppercase tracking-wide">
                    <Flame className="w-3 h-3" />
                    Hot Lead
                  </span>
                )}
                <StageBadge stage={lead.stage} size="md" />
                <ChannelBadge channel={lead.source_channel} />
                {lead.handoff && <HandoffBadge handoff={lead.handoff} />}
                {lead.unsubscribed && (
                  <UnsubscribedBadge unsubscribed={lead.unsubscribed} />
                )}
              </div>
              <p className="text-xs sm:text-sm text-slate-600">
                {displayValue(lead.interest)}
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-slate-500">Score:</span>
                  <ScoreIndicator score={lead.score} />
                </div>
                <span className="text-[11px] font-mono text-slate-400">
                  ID: {lead._id}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {onDelete && (
                <button
                  type="button"
                  onClick={() => {
                    setDeleteError(null);
                    setConfirmingDelete(true);
                  }}
                  disabled={deleting}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50 hover:border-red-300 transition-colors disabled:opacity-50"
                  aria-label="Delete lead"
                >
                  <Trash2 className="w-4 h-4" />
                  <span className="hidden sm:inline">Delete</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                disabled={deleting}
                className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors disabled:opacity-50"
                aria-label="Close lead details"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {confirmingDelete && (
            <div
              role="alertdialog"
              aria-labelledby="delete-lead-title"
              className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <h3 id="delete-lead-title" className="text-sm font-bold text-red-800">
                    Permanently delete {displayValue(lead.name)}?
                  </h3>
                  <p className="mt-1 text-xs text-red-700">
                    This removes the lead and all of its data from the database:{' '}
                    {conversationsCount} conversation{conversationsCount === 1 ? '' : 's'} with
                    their messages, {activityCount} activity log
                    {activityCount === 1 ? '' : 's'}, {followupsCount} follow-up
                    {followupsCount === 1 ? '' : 's'} (pending ones will not be sent), and linked
                    visitor records. This cannot be undone.
                  </p>
                  {needsAdminKey && (
                    <label className="mt-3 block">
                      <span className="text-[11px] font-semibold text-red-800">Admin key</span>
                      <input
                        type="password"
                        value={adminKey}
                        onChange={(e) => setAdminKey(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && adminKey.trim() && !deleting) {
                            void handleConfirmDelete();
                          }
                        }}
                        disabled={deleting}
                        autoComplete="current-password"
                        placeholder="Required to delete leads"
                        className="mt-1 block w-full max-w-xs rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-300"
                      />
                    </label>
                  )}
                  {deleteError && (
                    <p className="mt-2 text-xs font-medium text-red-800 bg-white/70 border border-red-200 rounded-md px-2 py-1.5">
                      {deleteError}
                    </p>
                  )}
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleConfirmDelete}
                      disabled={deleting}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 transition-colors disabled:opacity-60"
                    >
                      {deleting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                      {deleting ? 'Deleting…' : 'Yes, delete permanently'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingDelete(false)}
                      disabled={deleting}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors disabled:opacity-60"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Section Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pt-4 -mb-4 pb-3">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  activeTab === tab.id
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {showOverview && (
            <>
              {/* C. Open Questions (Elevated for immediate sales visibility) */}
              <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                    <HelpCircle
                      className={`w-4 h-4 ${
                        openQuestions.length > 0 ? 'text-amber-600' : 'text-slate-400'
                      }`}
                    />
                    Open Questions
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                      openQuestions.length > 0
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {openQuestions.length}
                  </span>
                </div>
                {openQuestions.length === 0 ? (
                  <div className="rounded-lg bg-slate-50 border border-slate-200/70 px-4 py-3 text-xs text-slate-500">
                    No open questions
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {openQuestions.map((question, idx) => (
                      <li
                        key={idx}
                        className="rounded-lg border border-amber-300 bg-amber-50/90 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm font-medium text-amber-950"
                      >
                        <HelpCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <span>{question}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* A. Basic Information */}
              <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
                <h3 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2.5">
                  A. Basic Information
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FieldItem label="Lead ID" rawKey="_id">
                    <span className="font-mono text-xs">{lead._id}</span>
                  </FieldItem>
                  <FieldItem label="Tenant ID" rawKey="tenant_id">
                    <span className="font-mono text-xs">
                      {displayValue(lead.tenant_id)}
                    </span>
                  </FieldItem>
                  <FieldItem label="Demo Status" rawKey="demo">
                    <BooleanPill
                      value={lead.demo}
                      trueText="Demo Lead (true)"
                      falseText="Production Lead (false)"
                    />
                  </FieldItem>
                  <FieldItem label="Full Name" rawKey="name">
                    <span className="font-semibold">{displayValue(lead.name)}</span>
                  </FieldItem>
                  <FieldItem label="Email Address" rawKey="email">
                    {lead.email ? (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={`mailto:${lead.email}`}
                            className="text-zinc-900 hover:underline font-medium"
                          >
                            {lead.email}
                          </a>
                          <button
                            type="button"
                            disabled={verifyingEmail}
                            onClick={async () => {
                              if (!lead.email) return;
                              setVerifyingEmail(true);
                              setVerifyError(null);
                              try {
                                const res = await hunterApi.verify(lead.email);
                                setVerification(res);
                              } catch (err) {
                                setVerifyError(
                                  err instanceof Error ? err.message : 'Verification failed.'
                                );
                              } finally {
                                setVerifyingEmail(false);
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-zinc-200 bg-white hover:bg-zinc-100 text-[11px] font-semibold text-zinc-700 disabled:opacity-50"
                          >
                            {verifyingEmail ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <MailCheck className="w-3 h-3" />
                            )}
                            Verify
                          </button>
                          {onInspectDomain && domainFromEmail(lead.email) && (
                            <button
                              type="button"
                              onClick={() => {
                                const d = domainFromEmail(lead.email);
                                if (d) {
                                  onClose();
                                  onInspectDomain(d);
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-zinc-200 bg-zinc-950 text-white hover:bg-zinc-800 text-[11px] font-semibold"
                            >
                              <Globe className="w-3 h-3" />
                              Inspect Domain
                            </button>
                          )}
                        </div>
                        {verification && (
                          <div className="flex flex-wrap items-center gap-2">
                            <VerificationBadge status={verification.overall_status} />
                            {verification.notes[0] && (
                              <span className="text-[11px] text-zinc-500">
                                {verification.notes[0]}
                              </span>
                            )}
                          </div>
                        )}
                        {verifyError && (
                          <div className="text-[11px] text-red-600">{verifyError}</div>
                        )}
                      </div>
                    ) : (
                      <span className="text-slate-400 italic">Not provided</span>
                    )}
                  </FieldItem>
                  <FieldItem label="Phone Number" rawKey="phone">
                    {lead.phone ? (
                      <span className="font-mono">{lead.phone}</span>
                    ) : (
                      <span className="text-slate-400 italic">Not provided</span>
                    )}
                  </FieldItem>
                  <FieldItem label="WhatsApp Chat ID" rawKey="whatsapp_chat_id">
                    {lead.whatsapp_chat_id ? (
                      <span className="font-mono text-xs">{lead.whatsapp_chat_id}</span>
                    ) : (
                      <span className="text-slate-400 italic">Not provided</span>
                    )}
                  </FieldItem>
                  <FieldItem label="WhatsApp Availability" rawKey="whatsapp">
                    <BooleanPill
                      value={lead.whatsapp}
                      trueText="Available (true)"
                      falseText="Unavailable (false)"
                    />
                  </FieldItem>
                  <FieldItem label="Lead Stage" rawKey="stage">
                    <StageBadge stage={lead.stage} />
                  </FieldItem>
                  <FieldItem label="Lead Score" rawKey="score">
                    <ScoreIndicator score={lead.score} />
                  </FieldItem>
                  <FieldItem label="Source Channel" rawKey="source_channel">
                    <ChannelBadge channel={lead.source_channel} />
                  </FieldItem>
                  <FieldItem label="Interested Service" rawKey="interest">
                    <span className="font-medium">{displayValue(lead.interest)}</span>
                  </FieldItem>
                  <FieldItem label="Created Timestamp" rawKey="created_at">
                    <TimestampValue iso={lead.created_at} />
                  </FieldItem>
                  <FieldItem label="Updated Timestamp" rawKey="updated_at">
                    <TimestampValue iso={lead.updated_at} />
                  </FieldItem>
                  <FieldItem label="Lead Summary" rawKey="summary" fullWidth>
                    <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3 text-slate-700 leading-relaxed">
                      {lead.summary ? (
                        <RichTextWithLinks text={lead.summary} />
                      ) : (
                        <span className="text-slate-400 italic">Not provided</span>
                      )}
                    </div>
                  </FieldItem>
                </div>
              </section>

              {/* B. Lead Status and Communication */}
              <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
                <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
                  <ShieldCheck className="w-4 h-4 text-slate-500" />
                  <h3 className="text-sm font-semibold text-slate-900">
                    B. Lead Status &amp; Communication
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FieldItem label="WhatsApp Enabled" rawKey="whatsapp">
                    <BooleanPill
                      value={lead.whatsapp}
                      trueText="Enabled"
                      falseText="Disabled"
                    />
                  </FieldItem>
                  <FieldItem label="WhatsApp Confirmed" rawKey="whatsapp_confirmed">
                    <BooleanPill
                      value={lead.whatsapp_confirmed}
                      trueText="Confirmed"
                      falseText="Not confirmed"
                    />
                  </FieldItem>
                  <FieldItem label="Email Consent" rawKey="consent.email">
                    <BooleanPill
                      value={lead.consent?.email}
                      trueText="Consented (true)"
                      falseText="No consent (false)"
                    />
                  </FieldItem>
                  <FieldItem label="WhatsApp Consent" rawKey="consent.whatsapp">
                    <BooleanPill
                      value={lead.consent?.whatsapp}
                      trueText="Consented (true)"
                      falseText="No consent (false)"
                    />
                  </FieldItem>
                  <FieldItem label="Email Consent Timestamp" rawKey="consent.email_at">
                    <TimestampValue iso={lead.consent?.email_at} />
                  </FieldItem>
                  <FieldItem
                    label="WhatsApp Consent Timestamp"
                    rawKey="consent.whatsapp_at"
                  >
                    <TimestampValue iso={lead.consent?.whatsapp_at} />
                  </FieldItem>
                  <FieldItem label="Unsubscribed Status" rawKey="unsubscribed">
                    <UnsubscribedBadge unsubscribed={lead.unsubscribed} />
                  </FieldItem>
                  <FieldItem
                    label="Unsubscribed Channel"
                    rawKey="unsubscribed_via"
                  >
                    {lead.unsubscribed_via ? (
                      <ChannelBadge channel={lead.unsubscribed_via} />
                    ) : (
                      <span className="text-slate-400 italic">Not provided</span>
                    )}
                  </FieldItem>
                  <FieldItem label="Unsubscribed Timestamp" rawKey="unsubscribed_at">
                    <TimestampValue iso={lead.unsubscribed_at} />
                  </FieldItem>
                  <FieldItem label="Handoff Status" rawKey="handoff">
                    <HandoffBadge handoff={lead.handoff} />
                  </FieldItem>
                  <FieldItem label="Handoff Timestamp" rawKey="handoff_at">
                    <TimestampValue iso={lead.handoff_at} />
                  </FieldItem>
                  <FieldItem label="Call Booked Status" rawKey="call_booked">
                    <BooleanPill
                      value={lead.call_booked}
                      trueText="Call Booked"
                      falseText="Not Booked"
                    />
                  </FieldItem>
                  <FieldItem label="Call Time" rawKey="call_time">
                    {lead.call_time ? (
                      <span className="font-medium text-emerald-700">
                        {lead.call_time}
                      </span>
                    ) : (
                      <span className="text-slate-400 italic">Not provided</span>
                    )}
                  </FieldItem>
                  <FieldItem label="Last Contact Timestamp" rawKey="last_contact_at">
                    <TimestampValue iso={lead.last_contact_at} />
                  </FieldItem>
                  <FieldItem
                    label="Nurture Started Timestamp"
                    rawKey="nurture_started_at"
                  >
                    <TimestampValue iso={lead.nurture_started_at} />
                  </FieldItem>
                  <FieldItem
                    label="WhatsApp Welcome Timestamp"
                    rawKey="whatsapp_welcome_at"
                  >
                    <TimestampValue iso={lead.whatsapp_welcome_at} />
                  </FieldItem>
                  <FieldItem label="Hot Alert Timestamp" rawKey="hot_alert_at">
                    <TimestampValue iso={lead.hot_alert_at} />
                  </FieldItem>

                  {/* Dynamic extra consent properties if present in future API payloads */}
                  {extraConsentEntries.map(([key, val]) => (
                    <FieldItem
                      key={`consent-${key}`}
                      label={`Consent: ${formatPropertyKey(key)}`}
                      rawKey={`consent.${key}`}
                    >
                      <span className="font-mono text-xs">
                        {renderDynamicValue(val)}
                      </span>
                    </FieldItem>
                  ))}

                  {/* Dynamic extra lead properties if present in future API payloads */}
                  {extraLeadEntries.map(([key, val]) => (
                    <FieldItem
                      key={`extra-${key}`}
                      label={formatPropertyKey(key)}
                      rawKey={key}
                    >
                      <span className="font-mono text-xs whitespace-pre-wrap">
                        {renderDynamicValue(val)}
                      </span>
                    </FieldItem>
                  ))}
                </div>
              </section>

              {/* D. Meeting Information */}
              <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                  <div className="flex items-center gap-2">
                    <CalendarCheck className="w-4 h-4 text-emerald-600" />
                    <h3 className="text-sm font-semibold text-slate-900">
                      D. Meeting Information
                    </h3>
                  </div>
                  {lead.meeting?.meeting_url && (
                    <a
                      href={lead.meeting.meeting_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors shadow-2xs"
                    >
                      Open Meeting URL
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>

                {!lead.meeting ? (
                  <div className="rounded-lg bg-slate-50 border border-slate-200/70 px-4 py-3 text-xs text-slate-500">
                    No meeting booked
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FieldItem label="Meeting UID" rawKey="meeting.uid">
                      <span className="font-mono text-xs font-medium">
                        {displayValue(lead.meeting.uid)}
                      </span>
                    </FieldItem>
                    <FieldItem
                      label="Human-Readable Meeting Time"
                      rawKey="meeting.start_text"
                    >
                      <span className="font-semibold text-emerald-700">
                        {displayValue(lead.meeting.start_text)}
                      </span>
                    </FieldItem>
                    <FieldItem label="Meeting Start Date & Time" rawKey="meeting.start">
                      <TimestampValue iso={lead.meeting.start} />
                    </FieldItem>
                    <FieldItem label="Booking Timestamp" rawKey="meeting.booked_at">
                      <TimestampValue iso={lead.meeting.booked_at} />
                    </FieldItem>
                    <FieldItem label="Meeting URL" rawKey="meeting.meeting_url" fullWidth>
                      {lead.meeting.meeting_url ? (
                        <a
                          href={lead.meeting.meeting_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-700 underline font-mono text-xs break-all"
                        >
                          {lead.meeting.meeting_url}
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      ) : (
                        <span className="text-slate-400 italic">Not provided</span>
                      )}
                    </FieldItem>

                    {extraMeetingEntries.map(([key, val]) => (
                      <FieldItem
                        key={`meeting-${key}`}
                        label={formatPropertyKey(key)}
                        rawKey={`meeting.${key}`}
                      >
                        <span className="font-mono text-xs">
                          {renderDynamicValue(val)}
                        </span>
                      </FieldItem>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}

          {/* 6. Conversations and Message History */}
          {showConversations && (
            <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h3 className="text-sm font-semibold text-slate-900">
                  Conversations &amp; Message History
                </h3>
                <span className="text-xs font-medium text-slate-400">
                  {conversationsCount} session{conversationsCount === 1 ? '' : 's'}
                </span>
              </div>
              <ConversationViewer key={lead._id} conversations={lead.conversations} />
            </section>
          )}

          {/* 7. Activity and Automation Logs */}
          {showActivity && (
            <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h3 className="text-sm font-semibold text-slate-900">
                  Activity &amp; Automation Logs
                </h3>
                <span className="text-xs font-medium text-slate-400">
                  {activityCount} event{activityCount === 1 ? '' : 's'}
                </span>
              </div>
              <ActivityTimeline key={lead._id} activity={lead.activity} />
            </section>
          )}

          {/* 8. Follow-up Automation */}
          {showFollowups && (
            <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h3 className="text-sm font-semibold text-slate-900">
                  Follow-up Automation Sequence
                </h3>
                <span className="text-xs font-medium text-slate-400">
                  {followupsCount} step{followupsCount === 1 ? '' : 's'}
                </span>
              </div>
              <FollowupsTimeline key={lead._id} followups={lead.followups} />
            </section>
          )}

          {/* Bottom Summary Bar */}
          <div className="rounded-lg bg-slate-100/80 border border-slate-200/80 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              Last Updated: {formatReadableDateTime(lead.updated_at)}
            </span>
            <span className="inline-flex items-center gap-1">
              <Info className="w-3.5 h-3.5" />
              Demo Flag: {displayBoolean(lead.demo)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
