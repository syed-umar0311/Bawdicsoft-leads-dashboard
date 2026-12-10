import React from 'react';
import {
  FileCode2,
  FileSpreadsheet,
  Globe,
  Inbox,
  Layers,
  LayoutDashboard,
  MailCheck,
  MapPinned,
  PanelLeftClose,
  PanelLeftOpen,
  Rocket,
  Settings,
  ShieldCheck,
  UserSearch,
  X,
} from 'lucide-react';
import bawdicsoftLogo from '../assets/bawdicsoft-logo.png';
import type { IntegrationsStatus, NavSection } from '../types/integrations';

export type { NavSection };

export type WorkspaceMode = 'overall' | 'inbound' | 'outbound' | 'email-sender';

interface SidebarProps {
  activeNav: NavSection;
  onSelectNav: (nav: NavSection) => void;
  workspaceMode: WorkspaceMode;
  onSelectWorkspace: (mode: WorkspaceMode) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  inboundCount?: number;
  leadFilesCount?: number;
  sentCount?: number;
  activeBulkCount?: number;
  status?: IntegrationsStatus | null;
}

const BawdicSoftLogo: React.FC<{ collapsed: boolean }> = ({ collapsed }) => (
  <div className="flex items-center gap-3 min-w-0">
    <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center shrink-0 shadow-sm">
      <img src={bawdicsoftLogo} alt="BawdicSoft Logo" className="w-5 h-5 object-contain" />
    </div>
    {!collapsed && (
      <div className="min-w-0">
        <div className="text-[13px] font-bold text-white tracking-tight truncate leading-tight">
          BawdicSoft
        </div>
        <div className="text-[11px] text-zinc-400 truncate leading-tight">
          Control room
        </div>
      </div>
    )}
  </div>
);

export const Sidebar: React.FC<SidebarProps> = ({
  activeNav,
  onSelectNav,
  workspaceMode,
  onSelectWorkspace,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  inboundCount,
  leadFilesCount,
  sentCount,
  activeBulkCount,
  status,
}) => {
  const workspaceButtons: Array<{
    id: WorkspaceMode;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: 'inbound', label: 'Inbound', icon: <Inbox className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'outbound', label: 'Outbound', icon: <MapPinned className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'email-sender', label: 'Email Sender', icon: <Rocket className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'overall', label: 'Overall', icon: <LayoutDashboard className="w-3.5 h-3.5 shrink-0" /> },
  ];
  const groups: Array<{
    mode: WorkspaceMode | 'all';
    title: string;
    items: Array<{
      id: NavSection;
      label: string;
      icon: React.ReactNode;
      badge?: number | string;
      pulse?: boolean;
    }>;
  }> = [
    {
      mode: 'overall',
      title: 'Control Room',
      items: [
        {
          id: 'overview',
          label: 'Overview',
          icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
        },
      ],
    },
    {
      mode: 'inbound',
      title: 'Inbound',
      items: [
        {
          id: 'inbound',
          label: 'Inbound Leads',
          icon: <Inbox className="w-4 h-4 shrink-0" />,
          badge: inboundCount,
        },
      ],
    },
    {
      mode: 'outbound',
      title: 'Outbound',
      items: [
        {
          id: 'outbound',
          label: 'Outbound Scraper',
          icon: <MapPinned className="w-4 h-4 shrink-0" />,
          badge: status?.leadsFinder.activeRuns ? `${status.leadsFinder.activeRuns} live` : undefined,
          pulse: Boolean(status?.leadsFinder.activeRuns),
        },
        {
          id: 'domain-search',
          label: 'Domain Search',
          icon: <Globe className="w-4 h-4 shrink-0" />,
        },
        {
          id: 'email-finder',
          label: 'Email Finder',
          icon: <UserSearch className="w-4 h-4 shrink-0" />,
        },
        {
          id: 'verify',
          label: 'Email Verifier',
          icon: <ShieldCheck className="w-4 h-4 shrink-0" />,
        },
        {
          id: 'bulk-search',
          label: 'Bulk Search',
          icon: <Layers className="w-4 h-4 shrink-0" />,
          badge: activeBulkCount && activeBulkCount > 0 ? activeBulkCount : undefined,
          pulse: Boolean(activeBulkCount && activeBulkCount > 0),
        },
      ],
    },
    {
      mode: 'email-sender',
      title: 'Email Sender',
      items: [
        {
          id: 'campaigns',
          label: 'Campaigns',
          icon: <Rocket className="w-4 h-4 shrink-0" />,
          badge: status?.campaigns.running ? 'Live' : undefined,
          pulse: Boolean(status?.campaigns.running),
        },
        {
          id: 'lead-lists',
          label: 'Lead Lists',
          icon: <FileSpreadsheet className="w-4 h-4 shrink-0" />,
          badge: leadFilesCount,
        },
        {
          id: 'sent-emails',
          label: 'Outreach Log',
          icon: <MailCheck className="w-4 h-4 shrink-0" />,
          badge: sentCount,
        },
        {
          id: 'templates',
          label: 'Templates',
          icon: <FileCode2 className="w-4 h-4 shrink-0" />,
        },
      ],
    },
    {
      mode: 'overall',
      title: 'System',
      items: [
        {
          id: 'settings',
          label: 'Settings',
          icon: <Settings className="w-4 h-4 shrink-0" />,
        },
      ],
    },
  ];

  const visibleGroups =
    workspaceMode === 'overall'
      ? groups
      : groups.filter((g) => g.mode === workspaceMode);

  const connectedCount = [
    status?.inbound.configured,
    status?.leadsFinder.ok,
    status?.emailHunter.ok,
    status?.campaigns.ok,
  ].filter(Boolean).length;

  const renderNavContent = (isMobile: boolean) => (
    <div className="flex flex-col h-full bg-[#0A0A0C] text-zinc-100 border-r border-zinc-800/80 select-none">
      {/* Brand Header */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-white/[0.07] gap-2 shrink-0">
        <BawdicSoftLogo collapsed={!isMobile && collapsed} />
        {isMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="p-1.5 rounded-lg text-zinc-500 hover:text-white hover:bg-white/[0.08] transition-colors shrink-0"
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

      {/* Workspace Mode Switcher (Inbound | Outbound | Email Sender | Overall) */}
      <div className="px-3 pt-3 pb-2 border-b border-white/[0.07] shrink-0">
        {(!collapsed || isMobile) && (
          <div className="px-1 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            Workspace
          </div>
        )}
        <div
          className={
            !isMobile && collapsed
              ? 'flex flex-col gap-1'
              : 'grid grid-cols-2 gap-1.5'
          }
        >
          {workspaceButtons.map((ws) => {
            const active = workspaceMode === ws.id;
            return (
              <button
                key={ws.id}
                type="button"
                onClick={() => {
                  onSelectWorkspace(ws.id);
                  if (isMobile) onCloseMobile();
                }}
                title={!isMobile && collapsed ? ws.label : undefined}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all ${
                  !isMobile && collapsed ? 'justify-center px-2' : ''
                } ${
                  active
                    ? 'bg-white text-zinc-950 shadow-xs'
                    : 'bg-white/[0.05] text-zinc-400 hover:bg-white/[0.1] hover:text-white'
                }`}
              >
                {ws.icon}
                {(isMobile || !collapsed) && <span className="truncate">{ws.label}</span>}
              </button>
            );
          })}
        </div>
      </div>

      {/* Navigation Links */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {visibleGroups.map((group) => (
          <div key={group.title}>
            {(!collapsed || isMobile) && (
              <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                {group.title}
              </div>
            )}
            <nav className="space-y-0.5" aria-label={group.title}>
              {group.items.map((item) => {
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
                    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-all ${
                      isActive
                        ? 'bg-white/[0.12] text-white shadow-xs ring-1 ring-white/[0.08]'
                        : 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100'
                    } ${!isMobile && collapsed ? 'justify-center px-2' : ''}`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className={isActive ? 'text-white' : 'text-zinc-500'}>
                        {item.icon}
                      </span>
                      {(isMobile || !collapsed) && (
                        <span className="truncate">{item.label}</span>
                      )}
                    </span>
                    {(isMobile || !collapsed) && item.badge !== undefined && (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold rounded-full tabular-nums ${
                          item.pulse
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            : isActive
                              ? 'bg-white/15 text-white'
                              : 'bg-white/[0.07] text-zinc-300'
                        }`}
                      >
                        {item.pulse && (
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        )}
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        ))}
      </div>

      {/* Bottom Obsidian Status Card (matching reference screenshots) */}
      {(!collapsed || isMobile) && (
        <div className="p-3 border-t border-white/[0.07] shrink-0">
          <button
            type="button"
            onClick={() => {
              onSelectNav('settings');
              if (isMobile) onCloseMobile();
            }}
            className="w-full text-left rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] p-3 transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center shrink-0">
                <img src={bawdicsoftLogo} alt="BawdicSoft" className="w-5 h-5 object-contain" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-white truncate">BawdicSoft</div>
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-400 mt-0.5">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      connectedCount >= 3 ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                  />
                  <span>
                    {status?.campaigns.running
                      ? 'Campaign running'
                      : `${connectedCount}/4 engines online`}
                  </span>
                </div>
              </div>
            </div>
          </button>
        </div>
      )}
    </div>
  );

  return (
    <>
      <aside
        className={`hidden md:block shrink-0 transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderNavContent(false)}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10 shadow-2xl">
            {renderNavContent(true)}
          </div>
        </div>
      )}
    </>
  );
};
