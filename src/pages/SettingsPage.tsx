import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Save, ShieldCheck, Wifi, WifiOff } from 'lucide-react';
import { PageHeader } from '../components/common/PageHeader';
import { useToast } from '../components/common/ToastProvider';
import { campaignsApi } from '../services/campaignsApi';
import { hunterApi } from '../services/hunterApi';
import type { CampaignSettingsPayload } from '../types/campaigns';
import type { HunterAppSettings } from '../types/hunter';
import type { CrossNavIntent, IntegrationsStatus, NavSection } from '../types/integrations';

interface SettingsPageProps {
  onOpenMobileNav: () => void;
  activeNav: NavSection;
  onNavigate: (intent: Omit<CrossNavIntent, 'nonce'>) => void;
  status: IntegrationsStatus | null;
  onRefreshStatus: () => void;
}

const SMTP_PRESETS: Array<{ label: string; host: string; port: string }> = [
  { label: 'Gmail / Workspace', host: 'smtp.gmail.com', port: '587' },
  { label: 'Outlook / M365', host: 'smtp.office365.com', port: '587' },
  { label: 'Zoho', host: 'smtp.zoho.com', port: '587' },
  { label: 'cPanel (SSL)', host: 'mail.yourdomain.com', port: '465' },
];

const inputClass =
  'w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-lg text-zinc-950 focus:outline-none focus:bg-white focus:border-zinc-950';

export const SettingsPage: React.FC<SettingsPageProps> = ({
  onOpenMobileNav,
  activeNav,
  onNavigate,
  status,
  onRefreshStatus,
}) => {
  const toast = useToast();

  // Campaign settings state
  const [cs, setCs] = useState<CampaignSettingsPayload | null>(null);
  const [host, setHost] = useState('');
  const [port, setPort] = useState('587');
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPass, setSmtpPass] = useState('');
  const [testingSmtp, setTestingSmtp] = useState(false);
  const [smtpTestResult, setSmtpTestResult] = useState<{ ok: boolean; text: string } | null>(null);

  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [replyTo, setReplyTo] = useState('');

  const [companyName, setCompanyName] = useState('');
  const [companyWebsite, setCompanyWebsite] = useState('');
  const [companyAddress, setCompanyAddress] = useState('');

  const [lowBelow, setLowBelow] = useState(50);
  const [highFrom, setHighFrom] = useState(70);

  const [dailyLimit, setDailyLimit] = useState(40);
  const [delayMin, setDelayMin] = useState(60);
  const [delayMax, setDelayMax] = useState(180);
  const [skipContacted, setSkipContacted] = useState(true);
  const [scoreImage, setScoreImage] = useState(true);
  const [attachPdf, setAttachPdf] = useState(false);

  const [maxPages, setMaxPages] = useState(20);
  const [timeoutMin, setTimeoutMin] = useState(15);
  const [retries, setRetries] = useState(1);

  const [dnc, setDnc] = useState('');
  const [savingCampaign, setSavingCampaign] = useState(false);

  // Email Hunter settings & optional auth state
  const [hunterSettings, setHunterSettings] = useState<HunterAppSettings | null>(null);
  const [hunterEmail, setHunterEmail] = useState('');
  const [hunterPassword, setHunterPassword] = useState('');
  const [hunterLoggingIn, setHunterLoggingIn] = useState(false);

  const loadAll = useCallback(async () => {
    const [cRes, hRes] = await Promise.allSettled([
      campaignsApi.settings(),
      hunterApi.settings(),
    ]);
    if (cRes.status === 'fulfilled') {
      const d = cRes.value;
      setCs(d);
      setHost(d.smtp.host);
      setPort(d.smtp.port || '587');
      setSmtpUser(d.smtp.user);
      setSmtpPass('');
      setSenderName(d.config.sender.name);
      setSenderEmail(
        d.config.sender.email.includes('yourdomain') ? '' : d.config.sender.email
      );
      setReplyTo(d.config.sender.reply_to || '');
      setCompanyName(d.config.company.name);
      setCompanyWebsite(d.config.company.website);
      setCompanyAddress(d.config.company.address || '');
      setLowBelow(d.config.score_bands.low_below);
      setHighFrom(d.config.score_bands.high_from);
      setDailyLimit(d.config.sending.daily_limit);
      setDelayMin(d.config.sending.delay_seconds_min);
      setDelayMax(d.config.sending.delay_seconds_max);
      setSkipContacted(Boolean(d.config.sending.skip_already_contacted));
      setScoreImage(d.config.sending.score_image !== false);
      setAttachPdf(Boolean(d.config.sending.attach_pdf_report));
      setMaxPages(d.config.audit.max_pages);
      setTimeoutMin(d.config.audit.timeout_minutes);
      setRetries(d.config.audit.retries);
      setDnc(d.dnc);
    }
    if (hRes.status === 'fulfilled') {
      setHunterSettings(hRes.value);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleTestMailbox = async () => {
    setTestingSmtp(true);
    setSmtpTestResult(null);
    try {
      const res = await campaignsApi.testMailbox({
        host,
        port,
        user: smtpUser,
        password: smtpPass,
      });
      setSmtpTestResult({ ok: true, text: res.message });
    } catch (err) {
      setSmtpTestResult({
        ok: false,
        text: err instanceof Error ? err.message : 'Mailbox connection failed.',
      });
    } finally {
      setTestingSmtp(false);
    }
  };

  const handleSaveCampaign = async () => {
    setSavingCampaign(true);
    try {
      const updated = await campaignsApi.saveSettings({
        sender: {
          name: senderName.trim(),
          email: (senderEmail.trim() || smtpUser.trim()),
          reply_to: replyTo.trim(),
        },
        company: {
          name: companyName.trim(),
          website: companyWebsite.trim(),
          address: companyAddress.trim(),
        },
        score_bands: { low_below: lowBelow, high_from: highFrom },
        sending: {
          daily_limit: dailyLimit,
          delay_seconds_min: delayMin,
          delay_seconds_max: delayMax,
          skip_already_contacted: skipContacted,
          score_image: scoreImage,
          attach_pdf_report: attachPdf,
        },
        audit: {
          max_pages: maxPages,
          timeout_minutes: timeoutMin,
          retries,
        },
        smtp: {
          host: host.trim(),
          port: port.trim(),
          user: smtpUser.trim(),
          ...(smtpPass ? { password: smtpPass } : {}),
        },
        dnc,
      });
      setCs(updated);
      setSmtpPass('');
      onRefreshStatus();
      toast.success('Campaign settings saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save settings.');
    } finally {
      setSavingCampaign(false);
    }
  };

  const handleHunterLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hunterEmail.trim() || !hunterPassword) return;
    setHunterLoggingIn(true);
    try {
      await hunterApi.login(hunterEmail.trim(), hunterPassword);
      setHunterPassword('');
      onRefreshStatus();
      await loadAll();
      toast.success('Authenticated with Email Hunter');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Email Hunter sign-in failed.');
    } finally {
      setHunterLoggingIn(false);
    }
  };

  const fromDiffers =
    smtpUser.trim() &&
    senderEmail.trim() &&
    smtpUser.trim().toLowerCase() !== senderEmail.trim().toLowerCase();

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA]">
      <PageHeader
        title="BawdicSoft · Settings"
        description="Service connections, SMTP mailbox, sender identity, score bands, sending limits & DNC list"
        onOpenMobileNav={onOpenMobileNav}
        activeNav={activeNav}
        onSelectNav={(section) => onNavigate({ section })}
        actions={
          cs && (
            <button
              type="button"
              onClick={() => void handleSaveCampaign()}
              disabled={savingCampaign}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold disabled:opacity-50"
            >
              {savingCampaign ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              Save Campaign Settings
            </button>
          )
        }
      />

      <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 space-y-6 max-w-[1600px] w-full mx-auto">
        {/* Connected Services Overview */}
        <section className="bg-white rounded-2xl border border-zinc-200/80 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-zinc-950">Connected BawdicSoft Services</h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Live server-side proxy endpoints configured via environment variables
              </p>
            </div>
            <button
              type="button"
              onClick={onRefreshStatus}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
            >
              Re-check
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            {[
              {
                name: 'Inbound CRM API',
                ok: Boolean(status?.inbound.configured),
                detail: status?.inbound.origin || 'Not set',
                sub: status?.inbound.mongoConfigured ? 'MongoDB delete ready' : 'MongoDB URI unset',
              },
              {
                name: 'Leads Finder',
                ok: Boolean(status?.leadsFinder.ok),
                detail: status?.leadsFinder.url || 'http://127.0.0.1:7860',
                sub: status?.leadsFinder.ok ? 'Playwright + Maps ready' : status?.leadsFinder.error || 'Offline',
              },
              {
                name: 'Email Hunter API',
                ok: Boolean(status?.emailHunter.ok),
                detail: status?.emailHunter.url || 'http://127.0.0.1:8010',
                sub: status?.emailHunter.ok
                  ? `Auth: ${status.emailHunter.authMode} (${status.emailHunter.userEmail || 'none'})`
                  : status?.emailHunter.error || 'Offline',
              },
              {
                name: 'Campaign Engine',
                ok: Boolean(status?.campaigns.ok),
                detail: status?.campaigns.url || 'http://127.0.0.1:3001',
                sub: status?.campaigns.ok
                  ? `Sender: ${status.campaigns.sender || 'not set'}`
                  : status?.campaigns.error || 'Offline',
              },
            ].map((item) => (
              <div key={item.name} className="rounded-xl border border-zinc-200/80 p-3.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-zinc-950">{item.name}</span>
                  {item.ok ? (
                    <Wifi className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <WifiOff className="w-3.5 h-3.5 text-amber-600" />
                  )}
                </div>
                <div className="text-[11px] font-mono text-zinc-500 truncate">{item.detail}</div>
                <div className="text-[11px] text-zinc-600 truncate">{item.sub}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Campaign Settings Grid */}
        {cs && (
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* SMTP Mailbox */}
            <div className="bg-white rounded-2xl border border-zinc-200/80 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-zinc-950">SMTP Mailbox</h3>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                    cs.smtp.password_set
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}
                >
                  {cs.smtp.password_set ? 'Password saved' : 'Not connected'}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {SMTP_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setHost(p.host);
                      setPort(p.port);
                    }}
                    className="px-2.5 py-1 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-[11px] font-medium text-zinc-700"
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">SMTP Server</label>
                  <input
                    type="text"
                    value={host}
                    onChange={(e) => setHost(e.target.value)}
                    placeholder="smtp.gmail.com"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">Port</label>
                  <input
                    type="text"
                    value={port}
                    onChange={(e) => setPort(e.target.value)}
                    placeholder="587"
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Mailbox Email (Login)
                </label>
                <input
                  type="email"
                  value={smtpUser}
                  onChange={(e) => setSmtpUser(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">App Password</label>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={smtpPass}
                  onChange={(e) => setSmtpPass(e.target.value)}
                  placeholder={
                    cs.smtp.password_set
                      ? '•••••••••••••• saved (type to replace)'
                      : '16-letter app password'
                  }
                  className={inputClass}
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => void handleTestMailbox()}
                  disabled={testingSmtp}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-800"
                >
                  {testingSmtp && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Test Connection
                </button>
                {smtpTestResult && (
                  <span
                    className={`text-xs font-medium ${
                      smtpTestResult.ok ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {smtpTestResult.ok ? '✓ ' : ''}
                    {smtpTestResult.text}
                  </span>
                )}
              </div>
            </div>

            {/* Sender & Company */}
            <div className="bg-white rounded-2xl border border-zinc-200/80 p-5 space-y-4">
              <h3 className="text-sm font-bold text-zinc-950">Sender &amp; Company Identity</h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">From Name</label>
                  <input
                    type="text"
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    From Email{' '}
                    <button
                      type="button"
                      onClick={() => setSenderEmail(smtpUser)}
                      className="text-zinc-500 underline font-normal ml-1"
                    >
                      Use mailbox
                    </button>
                  </label>
                  <input
                    type="email"
                    value={senderEmail}
                    onChange={(e) => setSenderEmail(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>
              {fromDiffers && (
                <p className="text-[11px] text-amber-700 font-medium">
                  From differs from mailbox login ({smtpUser}). Ensure an alias exists or Gmail/Outlook will rewrite it.
                </p>
              )}

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Reply-To (optional)
                </label>
                <input
                  type="email"
                  value={replyTo}
                  onChange={(e) => setReplyTo(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-zinc-100">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Company Name
                  </label>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">Website</label>
                  <input
                    type="text"
                    value={companyWebsite}
                    onChange={(e) => setCompanyWebsite(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Postal Address (footer)
                </label>
                <input
                  type="text"
                  value={companyAddress}
                  onChange={(e) => setCompanyAddress(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            {/* Score Bands & Audit */}
            <div className="bg-white rounded-2xl border border-zinc-200/80 p-5 space-y-4">
              <h3 className="text-sm font-bold text-zinc-950">Score → Template Cutoffs</h3>
              <div className="h-7 rounded-xl overflow-hidden flex text-[11px] font-bold text-white">
                <div
                  className="bg-rose-500 flex items-center justify-center truncate px-2"
                  style={{ width: `${Math.max(10, lowBelow)}%` }}
                >
                  Low 0–{lowBelow - 1}
                </div>
                <div
                  className="bg-amber-500 flex items-center justify-center truncate px-2"
                  style={{ width: `${Math.max(10, highFrom - lowBelow)}%` }}
                >
                  Medium {lowBelow}–{highFrom - 1}
                </div>
                <div
                  className="bg-emerald-600 flex items-center justify-center truncate px-2"
                  style={{ width: `${Math.max(10, 100 - highFrom)}%` }}
                >
                  High {highFrom}+
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Low template below
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={98}
                    value={lowBelow}
                    onChange={(e) => setLowBelow(Number(e.target.value))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    High template from
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={100}
                    value={highFrom}
                    onChange={(e) => setHighFrom(Number(e.target.value))}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-zinc-100">
                <h4 className="text-xs font-bold text-zinc-950 mb-3">Website Audit Limits</h4>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                      Pages/site
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={maxPages}
                      onChange={(e) => setMaxPages(Number(e.target.value))}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                      Timeout (min)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={timeoutMin}
                      onChange={(e) => setTimeoutMin(Number(e.target.value))}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                      Retries
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={5}
                      value={retries}
                      onChange={(e) => setRetries(Number(e.target.value))}
                      className={inputClass}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Sending Rules & DNC */}
            <div className="bg-white rounded-2xl border border-zinc-200/80 p-5 space-y-4">
              <h3 className="text-sm font-bold text-zinc-950">Sending Rules &amp; Do Not Contact</h3>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">Daily limit</label>
                  <input
                    type="number"
                    min={1}
                    value={dailyLimit}
                    onChange={(e) => setDailyLimit(Number(e.target.value))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">Min wait (s)</label>
                  <input
                    type="number"
                    min={0}
                    value={delayMin}
                    onChange={(e) => setDelayMin(Number(e.target.value))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">Max wait (s)</label>
                  <input
                    type="number"
                    min={0}
                    value={delayMax}
                    onChange={(e) => setDelayMax(Number(e.target.value))}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="space-y-2 text-xs text-zinc-700 pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={skipContacted}
                    onChange={(e) => setSkipContacted(e.target.checked)}
                    className="w-3.5 h-3.5 rounded border-zinc-300 text-zinc-950"
                  />
                  Skip leads already contacted
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={scoreImage}
                    onChange={(e) => setScoreImage(e.target.checked)}
                    className="w-3.5 h-3.5 rounded border-zinc-300 text-zinc-950"
                  />
                  Embed branded AI visibility score card image
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={attachPdf}
                    onChange={(e) => setAttachPdf(e.target.checked)}
                    className="w-3.5 h-3.5 rounded border-zinc-300 text-zinc-950"
                  />
                  Attach PDF report
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Do Not Contact (emails or domains, one per line)
                </label>
                <textarea
                  rows={4}
                  value={dnc}
                  onChange={(e) => setDnc(e.target.value)}
                  placeholder={'owner@business.com\nbusiness.com'}
                  className={`${inputClass} font-mono text-xs`}
                />
              </div>
            </div>
          </section>
        )}

        {/* Email Hunter Auth & Crawler Limits */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <form
            onSubmit={handleHunterLogin}
            className="bg-white rounded-2xl border border-zinc-200/80 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-zinc-900" />
                <h3 className="text-sm font-bold text-zinc-950">Email Hunter Session</h3>
              </div>
              {status?.emailHunter.authenticated && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Authenticated ({status.emailHunter.authMode})
                </span>
              )}
            </div>
            <p className="text-xs text-zinc-500">
              Automatically authenticated via server environment. You can also sign in manually below to switch accounts.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="email"
                value={hunterEmail}
                onChange={(e) => setHunterEmail(e.target.value)}
                placeholder="admin@example.com"
                className={inputClass}
              />
              <input
                type="password"
                value={hunterPassword}
                onChange={(e) => setHunterPassword(e.target.value)}
                placeholder="Password"
                className={inputClass}
              />
            </div>
            <button
              type="submit"
              disabled={hunterLoggingIn || !hunterEmail.trim() || !hunterPassword}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold disabled:opacity-50"
            >
              {hunterLoggingIn && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Connect Email Hunter Account
            </button>
          </form>

          <div className="bg-white rounded-2xl border border-zinc-200/80 p-5 space-y-3">
            <h3 className="text-sm font-bold text-zinc-950">
              Email Hunter Crawler &amp; Verification Limits
            </h3>
            {hunterSettings ? (
              <div className="max-h-56 overflow-y-auto divide-y divide-zinc-100 text-xs">
                {Object.entries(hunterSettings.crawler).map(([k, v]) => (
                  <div key={k} className="py-1.5 flex items-center justify-between gap-2">
                    <span className="text-zinc-500">{k.replace(/_/g, ' ')}</span>
                    <span className="font-mono font-semibold text-zinc-900">{String(v)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-zinc-400">
                Connect Email Hunter API to inspect active crawler limits.
              </p>
            )}
          </div>
        </section>
      </main>
    </div>
  );
};
