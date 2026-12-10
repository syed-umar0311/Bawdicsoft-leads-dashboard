import React from 'react';
import { Menu } from 'lucide-react';
import type { NavSection } from '../../types/integrations';

interface PageHeaderProps {
  title: string;
  description?: string;
  onOpenMobileNav?: () => void;
  actions?: React.ReactNode;
  activeNav?: NavSection;
  onSelectNav?: (nav: NavSection) => void;
}

const PILLARS: Array<{ id: NavSection; label: string; match: NavSection[] }> = [
  { id: 'overview', label: 'Control Room', match: ['overview'] },
  { id: 'inbound', label: 'Inbound', match: ['inbound'] },
  {
    id: 'outbound',
    label: 'Discovery',
    match: ['outbound', 'domain-search', 'email-finder', 'verify', 'bulk-search'],
  },
  {
    id: 'campaigns',
    label: 'Campaigns',
    match: ['campaigns', 'lead-lists', 'sent-emails', 'templates'],
  },
];

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  description,
  onOpenMobileNav,
  actions,
  activeNav,
  onSelectNav,
}) => (
  <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-zinc-200/80 px-4 sm:px-6 lg:px-8 min-h-16 py-2.5 flex items-center justify-between gap-3">
    <div className="flex items-center gap-3 min-w-0">
      {onOpenMobileNav && (
        <button
          type="button"
          onClick={onOpenMobileNav}
          className="md:hidden p-2 -ml-2 rounded-lg text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>
      )}
      <div className="min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="text-sm sm:text-base font-bold text-zinc-950 tracking-tight truncate">
            {title}
          </h1>
        </div>
        {description && (
          <p className="text-xs text-zinc-500 hidden sm:block truncate">{description}</p>
        )}
      </div>
    </div>

    {onSelectNav && activeNav && (
      <div className="hidden xl:flex items-center rounded-full bg-zinc-100/90 border border-zinc-200/80 p-1 gap-0.5 shrink-0">
        {PILLARS.map((p) => {
          const active = p.match.includes(activeNav);
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectNav(p.id)}
              className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-all ${
                active
                  ? 'bg-zinc-950 text-white shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>
    )}

    {actions && (
      <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">{actions}</div>
    )}
  </header>
);
