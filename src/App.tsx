import { useState } from 'react';
import { Menu } from 'lucide-react';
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
        {activeNav === 'inbound' ? (
          <InboundLeadsPage
            onOpenMobileNav={() => setMobileMenuOpen(true)}
            onLeadsCountChange={setInboundCount}
          />
        ) : (
          <div className="min-h-screen flex flex-col bg-slate-50">
            <div className="md:hidden px-4 h-14 flex items-center border-b border-slate-200 bg-white">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                aria-label="Open navigation menu"
              >
                <Menu className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1">
              <OutboundLeadsPage />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
