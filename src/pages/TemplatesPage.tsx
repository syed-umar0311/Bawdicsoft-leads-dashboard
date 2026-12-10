import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, RotateCcw, Save } from 'lucide-react';
import { TemplateTierBadge } from '../components/common/HunterBadges';
import { PageHeader } from '../components/common/PageHeader';
import { useToast } from '../components/common/ToastProvider';
import { campaignsApi } from '../services/campaignsApi';
import type { TemplatesMap, TemplateTier } from '../types/campaigns';
import type { CrossNavIntent, NavSection } from '../types/integrations';

interface TemplatesPageProps {
  onOpenMobileNav: () => void;
  activeNav: NavSection;
  onNavigate: (intent: Omit<CrossNavIntent, 'nonce'>) => void;
}

const TIERS: TemplateTier[] = ['low', 'medium', 'high'];
const PLACEHOLDERS = [
  'greeting',
  'business_name',
  'first_name',
  'domain',
  'website',
  'city',
  'category',
  'score',
  'findability',
  'readability',
  'selectability',
  'issue_count',
  'sender_name',
  'company_name',
  'score_image',
  'cta_button',
];

export const TemplatesPage: React.FC<TemplatesPageProps> = ({
  onOpenMobileNav,
  activeNav,
  onNavigate,
}) => {
  const toast = useToast();
  const [templates, setTemplates] = useState<TemplatesMap | null>(null);
  const [original, setOriginal] = useState<TemplatesMap | null>(null);
  const [tier, setTier] = useState<TemplateTier>('low');
  const [saving, setSaving] = useState(false);

  const [pvSubject, setPvSubject] = useState('');
  const [pvScore, setPvScore] = useState<number | null>(null);
  const [pvHtml, setPvHtml] = useState('');
  const [pvError, setPvError] = useState<string | null>(null);

  const subjectRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const activeFieldRef = useRef<'subject' | 'body'>('body');

  const load = useCallback(async () => {
    try {
      const t = await campaignsApi.templates();
      setTemplates(t);
      setOriginal(JSON.parse(JSON.stringify(t)) as TemplatesMap);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load templates.');
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const current = templates?.[tier];

  // Debounced server-side Nunjucks + scorecard PNG preview
  useEffect(() => {
    if (!current) return;
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        const res = await campaignsApi.previewTemplate(tier, {
          subject: current.subject,
          body: current.body,
        });
        if (!stale) {
          setPvSubject(res.subject);
          setPvScore(res.score);
          setPvHtml(res.html);
          setPvError(null);
        }
      } catch (err) {
        if (!stale) {
          setPvError(err instanceof Error ? err.message : 'Template syntax error.');
        }
      }
    }, 350);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [tier, current?.subject, current?.body, current]);

  const updateField = (field: 'subject' | 'body', value: string) => {
    setTemplates((prev) =>
      prev ? { ...prev, [tier]: { ...prev[tier], [field]: value } } : prev
    );
  };

  const insertPlaceholder = (ph: string) => {
    const token = `{{ ${ph} }}`;
    const target = activeFieldRef.current === 'subject' ? subjectRef.current : bodyRef.current;
    if (!target || !current) return;
    const start = target.selectionStart ?? target.value.length;
    const end = target.selectionEnd ?? start;
    const next = target.value.slice(0, start) + token + target.value.slice(end);
    updateField(activeFieldRef.current, next);
    requestAnimationFrame(() => {
      target.focus();
      target.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const handleSave = async () => {
    if (!current) return;
    setSaving(true);
    try {
      await campaignsApi.saveTemplate(tier, { subject: current.subject, body: current.body });
      setOriginal((prev) => (prev ? { ...prev, [tier]: { ...current } } : prev));
      toast.success(`${tier.toUpperCase()} template saved`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleRevert = () => {
    if (!original) return;
    setTemplates((prev) => (prev ? { ...prev, [tier]: { ...original[tier] } } : prev));
  };

  const isDirty = (t: TemplateTier) =>
    Boolean(
      templates &&
        original &&
        (templates[t].subject !== original[t].subject || templates[t].body !== original[t].body)
    );

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA]">
      <PageHeader
        title="BawdicSoft · Email Templates"
        description="Customize score-band outreach emails. Use {{ score_image }} and {{ cta_button }} placeholders."
        onOpenMobileNav={onOpenMobileNav}
        activeNav={activeNav}
        onSelectNav={(section) => onNavigate({ section })}
        actions={
          <>
            <button
              type="button"
              onClick={handleRevert}
              disabled={!isDirty(tier)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700 disabled:opacity-40"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Revert
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving || !current}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              Save Template
            </button>
          </>
        }
      />

      <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 space-y-4 max-w-[1600px] w-full mx-auto">
        {templates && (
          <>
            <div className="flex flex-wrap gap-2">
              {TIERS.map((t) => {
                const active = tier === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTier(t)}
                    className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                      active
                        ? 'bg-zinc-950 text-white border-zinc-950'
                        : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                    }`}
                  >
                    <TemplateTierBadge tier={t} />
                    <span>Score {templates[t].range}</span>
                    {isDirty(t) && <span className="text-amber-400">●</span>}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Editor */}
              <div className="lg:col-span-6 bg-white rounded-2xl border border-zinc-200/80 p-5 space-y-4">
                <div>
                  <label htmlFor="tpl-subject" className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Subject line
                  </label>
                  <input
                    ref={subjectRef}
                    id="tpl-subject"
                    type="text"
                    value={current?.subject || ''}
                    onFocus={() => {
                      activeFieldRef.current = 'subject';
                    }}
                    onChange={(e) => updateField('subject', e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:bg-white focus:border-zinc-950"
                  />
                </div>

                <div>
                  <label htmlFor="tpl-body" className="block text-xs font-semibold text-zinc-700 mb-1.5">
                    Email body (HTML + Nunjucks)
                  </label>
                  <textarea
                    ref={bodyRef}
                    id="tpl-body"
                    rows={16}
                    spellCheck={false}
                    value={current?.body || ''}
                    onFocus={() => {
                      activeFieldRef.current = 'body';
                    }}
                    onChange={(e) => updateField('body', e.target.value)}
                    className="w-full px-3 py-2.5 font-mono text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:bg-white focus:border-zinc-950"
                  />
                </div>

                <div>
                  <div className="text-[11px] text-zinc-500 mb-2">
                    Click to insert variable at cursor:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {PLACEHOLDERS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => insertPlaceholder(p)}
                        className="px-2 py-1 rounded-md bg-zinc-100 hover:bg-zinc-950 hover:text-white text-[11px] font-mono text-zinc-700 transition-colors"
                      >
                        {`{{ ${p} }}`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Live Preview */}
              <div className="lg:col-span-6 bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-zinc-100 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-zinc-950">Live Render Preview</h2>
                  <span className="text-xs text-zinc-400">
                    {pvScore !== null ? `Sample lead · score ${pvScore}` : 'Rendering…'}
                  </span>
                </div>
                <div className="px-5 py-3 border-b border-zinc-100 text-xs">
                  <span className="text-zinc-400 mr-1.5">Subject:</span>
                  {pvError ? (
                    <span className="text-red-600 font-semibold">⚠ {pvError}</span>
                  ) : (
                    <span className="font-semibold text-zinc-950">{pvSubject}</span>
                  )}
                </div>
                <iframe
                  title="Template live preview"
                  sandbox="allow-same-origin"
                  srcDoc={pvHtml}
                  className="w-full min-h-[600px] bg-white"
                />
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
};
