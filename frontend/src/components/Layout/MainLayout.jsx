import { Outlet } from 'react-router-dom'
import Sidebar, { MenuGuard } from './Sidebar'
import RightPanel from './RightPanel'
import FloatingChat from '@/components/Chat/FloatingChat'
import { useState } from 'react'
import { Menu, X } from 'lucide-react'

export default function MainLayout() {
  const [rightPanelOpen, setRightPanelOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  return (
    <div className="flex flex-col md:flex-row h-screen w-screen overflow-hidden" style={{ background: 'var(--bg-primary)' }}>
      {/* Mobile Header with Hamburger */}
      <div className="md:hidden flex items-center justify-between h-14 px-4 border-b border-gray-800 bg-gray-950/50 backdrop-blur-sm">
        <button
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="p-2 hover:bg-gray-800 rounded-lg transition-colors"
          aria-label="Toggle menu"
        >
          {mobileMenuOpen ? (
            <X size={20} className="text-gray-300" />
          ) : (
            <Menu size={20} className="text-gray-300" />
          )}
        </button>
        <div className="text-sm font-semibold text-gray-200">NOVIVO GENESIS</div>
        <div className="w-8" /> {/* Spacer for alignment */}
      </div>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-30 md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar - Hidden on mobile unless menu is open */}
      <div
        className={`
          fixed md:relative z-40 md:z-0
          top-14 md:top-0 left-0 bottom-0
          w-[260px] md:w-auto
          transform transition-all duration-300
          md:transform-none
          ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
        `}
      >
        <Sidebar
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed(p => !p)}
          onMobileItemClick={() => setMobileMenuOpen(false)}
        />
      </div>

      {/* Main Content - Responsive */}
      <main className="flex-1 flex flex-col overflow-hidden min-w-0">
        <MenuGuard>
          <Outlet context={{ rightPanelOpen, setRightPanelOpen }} />
        </MenuGuard>
      </main>

      {/* Right Settings Panel - drawer overlay on mobile, inline on md+ */}
      {rightPanelOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 md:hidden"
          onClick={() => setRightPanelOpen(false)}
        />
      )}
      {rightPanelOpen && <RightPanel onClose={() => setRightPanelOpen(false)} />}

      {/* Floating AI Chat Bubble */}
      <FloatingChat />
    </div>
  )
}
