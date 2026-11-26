import { useState } from 'react';
import { Sidebar, type NavSection } from './components/Sidebar';
import { InboundLeadsPage } from './pages/InboundLeadsPage';
import { OutboundLeadsPage } from './pages/OutboundLeadsPage';

export function App() {
  const [activeNav, setActiveNav] = useState<NavSection>('inbound');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [inboundCount, setInboundCount] = useState<number | undefined>(undefined);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      <Sidebar
        activeNav={activeNav}
        onSelectNav={setActiveNav}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        inboundCount={inboundCount}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Both pages stay mounted so a running scrape (and loaded data) survive switching tabs. */}
        <div className={activeNav === 'inbound' ? 'contents' : 'hidden'}>
          <InboundLeadsPage
            onOpenMobileNav={() => setMobileMenuOpen(true)}
            onLeadsCountChange={setInboundCount}
          />
        </div>
        <div className={activeNav === 'outbound' ? 'contents' : 'hidden'}>
          <OutboundLeadsPage onOpenMobileNav={() => setMobileMenuOpen(true)} />
        </div>
      </div>
    </div>
  );
}

export default App;
