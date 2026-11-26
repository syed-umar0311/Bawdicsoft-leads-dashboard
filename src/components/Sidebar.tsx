import React from 'react';
import {
  Inbox,
  Send,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';
import bawdicsoftLogo from '../assets/bawdicsoft-logo.png';

export type NavSection = 'inbound' | 'outbound';

interface SidebarProps {
  activeNav: NavSection;
  onSelectNav: (nav: NavSection) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  inboundCount?: number;
}

const BawdicSoftLogo: React.FC<{ collapsed: boolean }> = ({ collapsed }) => (
  <div className="flex items-center gap-3 min-w-0">
    <div className="w-9 h-9 rounded-xl bg-white flex items-center justify-center shrink-0 shadow-sm border border-slate-200">
      <img src={bawdicsoftLogo} alt="BawdicSoft Logo" className="w-6 h-6 object-contain" />
    </div>
    {!collapsed && (
      <div className="min-w-0">
        <div className="text-xs font-semibold tracking-wider uppercase text-indigo-600">
          BawdicSoft
        </div>
        <h1 className="text-sm font-bold text-slate-900 truncate leading-tight">
         Leads Dashboard
        </h1>
      </div>
    )}
  </div>
);

export const Sidebar: React.FC<SidebarProps> = ({
  activeNav,
  onSelectNav,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  inboundCount,
}) => {
  const navItems: Array<{
    id: NavSection;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      id: 'outbound',
      label: 'Outbound Leads',
      icon: <Send className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'inbound',
      label: 'Inbound Leads',
      icon: <Inbox className="w-4 h-4 shrink-0" />,
      badge: inboundCount,
    },
  ];

  const renderNavContent = (isMobile: boolean) => (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 select-none">
      {/* Brand Header */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200/80 gap-2">
        <BawdicSoftLogo collapsed={!isMobile && collapsed} />
        {isMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <div className="flex-1 px-3 py-4 space-y-1">
        {(!collapsed || isMobile) && (
          <div className="px-2.5 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Lead Pipelines
          </div>
        )}
        <nav className="space-y-1" aria-label="Primary Navigation">
          {navItems.map((item) => {
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectNav(item.id);
                  if (isMobile) onCloseMobile();
                }}
                title={!isMobile && collapsed ? item.label : undefined}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                } ${!isMobile && collapsed ? 'justify-center px-2' : ''}`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className={isActive ? 'text-indigo-300' : 'text-slate-400'}>
                    {item.icon}
                  </span>
                  {(isMobile || !collapsed) && (
                    <span className="truncate">{item.label}</span>
                  )}
                </span>
                {(isMobile || !collapsed) && item.badge !== undefined && (
                  <span
                    className={`px-2 py-0.5 text-[11px] font-semibold rounded-full tabular-nums ${
                      isActive
                        ? 'bg-white/15 text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Footer Info */}
      {(!collapsed || isMobile) && (
        <div className="p-4 border-t border-slate-200/80">
          <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3">
            <p className="text-xs font-semibold text-slate-700">AI Sales Agent CRM</p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Real-time inbound qualification &amp; follow-up telemetry.
            </p>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:block shrink-0 transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderNavContent(false)}</div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10 shadow-xl">
            {renderNavContent(true)}
          </div>
        </div>
      )}
    </>
  );
};
