import { useCallback, useEffect, useState } from 'react';
import { ToastProvider } from './components/common/ToastProvider';
import { Sidebar, type NavSection, type WorkspaceMode } from './components/Sidebar';
import { BulkSearchPage } from './pages/BulkSearchPage';
import { CampaignsPage } from './pages/CampaignsPage';
import { DomainSearchPage } from './pages/DomainSearchPage';
import { EmailFinderPage } from './pages/EmailFinderPage';
import { EmailVerifierPage } from './pages/EmailVerifierPage';
import { InboundLeadsPage } from './pages/InboundLeadsPage';
import { LeadListsPage } from './pages/LeadListsPage';
import { OutboundLeadsPage } from './pages/OutboundLeadsPage';
import { OutreachLogPage } from './pages/OutreachLogPage';
import { OverviewPage } from './pages/OverviewPage';
import { SettingsPage } from './pages/SettingsPage';
import { TemplatesPage } from './pages/TemplatesPage';
import { fetchIntegrationsStatus } from './services/integrationsApi';
import type { CrossNavIntent, IntegrationsStatus } from './types/integrations';

export function App() {
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>('overall');
  const [activeNav, setActiveNav] = useState<NavSection>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  const [inboundCount, setInboundCount] = useState<number | undefined>(undefined);
  const [leadFilesCount, setLeadFilesCount] = useState<number | undefined>(undefined);
  const [sentCount, setSentCount] = useState<number | undefined>(undefined);
  const [activeBulkCount, setActiveBulkCount] = useState<number | undefined>(undefined);
  const [status, setStatus] = useState<IntegrationsStatus | null>(null);

  const [intent, setIntent] = useState<CrossNavIntent | null>(null);

  const refreshStatus = useCallback(() => {
    fetchIntegrationsStatus()
      .then(setStatus)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    refreshStatus();
    const timer = setInterval(refreshStatus, 20_000);
    return () => clearInterval(timer);
  }, [refreshStatus]);

  const handleSelectWorkspace = useCallback((mode: WorkspaceMode) => {
    setWorkspaceMode(mode);
    if (mode === 'inbound') setActiveNav('inbound');
    else if (mode === 'outbound') setActiveNav('outbound');
    else if (mode === 'email-sender') setActiveNav('campaigns');
    else setActiveNav('overview');
  }, []);

  const handleNavigate = useCallback((next: Omit<CrossNavIntent, 'nonce'>) => {
    setActiveNav(next.section);
    setIntent({ ...next, nonce: Date.now() });
  }, []);

  const handleSelectNav = useCallback((nav: NavSection) => {
    setActiveNav(nav);
  }, []);

  const openMobileNav = useCallback(() => setMobileMenuOpen(true), []);

  return (
    <ToastProvider>
      <div className="min-h-screen bg-[#FAFAFA] text-zinc-950 flex">
        <Sidebar
          activeNav={activeNav}
          onSelectNav={handleSelectNav}
          workspaceMode={workspaceMode}
          onSelectWorkspace={handleSelectWorkspace}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          inboundCount={inboundCount}
          leadFilesCount={leadFilesCount}
          sentCount={sentCount}
          activeBulkCount={activeBulkCount}
          status={status}
        />

        <div className="flex-1 min-w-0 flex flex-col">
          {/* Keep Inbound and Outbound mounted so running scrapes & CRM data survive tab switches */}
          <div className={activeNav === 'inbound' ? 'contents' : 'hidden'}>
            <InboundLeadsPage
              onOpenMobileNav={openMobileNav}
              onLeadsCountChange={setInboundCount}
              activeNav={activeNav}
              onNavigate={handleNavigate}
              inboundConfigured={status?.inbound.configured}
            />
          </div>
          <div className={activeNav === 'outbound' ? 'contents' : 'hidden'}>
            <OutboundLeadsPage
              onOpenMobileNav={openMobileNav}
              activeNav={activeNav}
              onNavigate={handleNavigate}
            />
          </div>

          {activeNav === 'overview' && (
            <OverviewPage
              onOpenMobileNav={openMobileNav}
              status={status}
              onRefreshStatus={refreshStatus}
              onNavigate={handleNavigate}
              activeNav={activeNav}
            />
          )}

          {activeNav === 'domain-search' && (
            <DomainSearchPage
              onOpenMobileNav={openMobileNav}
              activeNav={activeNav}
              onNavigate={handleNavigate}
              initialDomain={intent?.section === 'domain-search' ? intent.domain : undefined}
            />
          )}

          {activeNav === 'email-finder' && (
            <EmailFinderPage
              onOpenMobileNav={openMobileNav}
              activeNav={activeNav}
              onNavigate={handleNavigate}
              initialDomain={intent?.section === 'email-finder' ? intent.domain : undefined}
              initialFirst={intent?.section === 'email-finder' ? intent.firstName : undefined}
              initialLast={intent?.section === 'email-finder' ? intent.lastName : undefined}
            />
          )}

          {activeNav === 'verify' && (
            <EmailVerifierPage
              onOpenMobileNav={openMobileNav}
              activeNav={activeNav}
              onNavigate={handleNavigate}
              initialEmail={intent?.section === 'verify' ? intent.email : undefined}
            />
          )}

          {activeNav === 'bulk-search' && (
            <BulkSearchPage
              onOpenMobileNav={openMobileNav}
              activeNav={activeNav}
              onNavigate={handleNavigate}
              initialJobId={intent?.section === 'bulk-search' ? intent.bulkJobId : undefined}
              onActiveBulkCountChange={setActiveBulkCount}
            />
          )}

          {activeNav === 'campaigns' && (
            <CampaignsPage
              onOpenMobileNav={openMobileNav}
              activeNav={activeNav}
              onNavigate={handleNavigate}
              initialLeadFile={intent?.section === 'campaigns' ? intent.leadFile : undefined}
              onCountsChange={({ leadFiles, sent }) => {
                if (leadFiles !== undefined) setLeadFilesCount(leadFiles);
                if (sent !== undefined) setSentCount(sent);
              }}
            />
          )}

          {activeNav === 'lead-lists' && (
            <LeadListsPage
              onOpenMobileNav={openMobileNav}
              activeNav={activeNav}
              onNavigate={handleNavigate}
              onLeadFilesCountChange={setLeadFilesCount}
            />
          )}

          {activeNav === 'sent-emails' && (
            <OutreachLogPage
              onOpenMobileNav={openMobileNav}
              activeNav={activeNav}
              onNavigate={handleNavigate}
            />
          )}

          {activeNav === 'templates' && (
            <TemplatesPage
              onOpenMobileNav={openMobileNav}
              activeNav={activeNav}
              onNavigate={handleNavigate}
            />
          )}

          {activeNav === 'settings' && (
            <SettingsPage
              onOpenMobileNav={openMobileNav}
              activeNav={activeNav}
              onNavigate={handleNavigate}
              status={status}
              onRefreshStatus={refreshStatus}
            />
          )}
        </div>
      </div>
    </ToastProvider>
  );
}

export default App;
