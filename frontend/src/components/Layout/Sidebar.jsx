import { useNavigate, useLocation, Navigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Shield, LogOut, ChevronRight, ChevronDown, ChevronLeft, Moon, Sun, Settings,
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { useTheme } from '@/contexts/ThemeContext'
import { cn } from '@/lib/utils'
import { useState, useEffect, useMemo } from 'react'
import { planningApi, learningApi, academyApi } from '@/lib/api'
import { NAV, UNIVERSE_GROUPS } from '@/lib/menuSchema'
import logoFull from '/logo-full.png'

const ADMIN_ROLES = ['admin', 'superadmin', 'manager']

// Quyền truy cập menu: admin/tier<=1 → toàn quyền; còn lại theo permissions.menus[path]===true
export function canAccessMenu(user, path) {
  if (!path) return false
  if (path === '/' || path === '/workspace') return true
  if (ADMIN_ROLES.includes(user?.role)) return true
  if ((user?.company_tier ?? 4) <= 1) return true
  const menus = user?.permissions?.menus
  if (menus && typeof menus === 'object') return menus[path] === true
  return true
}

// Chặn truy cập URL trực tiếp vào menu đã tắt → redirect về '/'
export function MenuGuard({ children }) {
  const { user, loading } = useAuth()
  const { pathname } = useLocation()
  if (loading || !user) return children
  if (!canAccessMenu(user, pathname || '/')) return <Navigate to="/" replace />
  return children
}

// ─── Icon-only nav button (collapsed mode) ────────────────────────────────────
function NavIcon({ path, label, icon: Icon, badge, pendingCheckins, pendingExercises, active, onClick }) {
  return (
    <button
      title={label}
      onClick={onClick}
      className={cn(
        'relative w-8 h-8 flex items-center justify-center rounded-xl transition-colors flex-shrink-0',
        active
          ? 'bg-brand-500/15 text-brand-400'
          : 'text-secondary hover:text-primary hover:bg-white/[0.06]',
      )}
    >
      <Icon size={15} />
      {badge === 'learning' && pendingCheckins > 0 && (
        <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-violet-500 border border-bg-secondary" />
      )}
      {badge === 'academy' && pendingExercises > 0 && (
        <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-amber-500 border border-bg-secondary" />
      )}
    </button>
  )
}

export default function Sidebar({ collapsed = false, onToggleCollapse = () => {}, onMobileItemClick = () => {} }) {
  const { user, logout } = useAuth()
  const { theme, toggle } = useTheme()
  const navigate  = useNavigate()
  const { pathname } = useLocation()
  const [recentHistory, setRecentHistory]   = useState([])
  const [pendingCheckins, setPendingCheckins]   = useState(0)
  const [pendingExercises, setPendingExercises] = useState(0)
  const [backendOnline, setBackendOnline]   = useState(true)

  // Auto-expand the group containing the active route
  const activeGroupId = UNIVERSE_GROUPS.find(g => g.items.some(i => i.path === pathname))?.id
  const [openGroups, setOpenGroups] = useState(() => {
    const init = {}
    UNIVERSE_GROUPS.forEach(g => { init[g.id] = g.id === activeGroupId })
    return init
  })
  function toggleGroup(id) { setOpenGroups(p => ({ ...p, [id]: !p[id] })) }

  const handleNavigation = (path) => {
    navigate(path)
    onMobileItemClick()
  }

  useEffect(() => {
    planningApi.getHistory({ limit: 5 })
      .then(r => { setRecentHistory(r?.data?.items || []); setBackendOnline(true) })
      .catch(() => setBackendOnline(false))
  }, [])

  useEffect(() => {
    function fetchBadge() {
      if (!backendOnline) return
      learningApi.pendingCheckins()
        .then(r => { setPendingCheckins((Array.isArray(r?.data) ? r.data : []).length); setBackendOnline(true) })
        .catch(e => { if (e?.code === 'ERR_NETWORK') setBackendOnline(false) })
    }
    fetchBadge()
    const t = setInterval(fetchBadge, 60000)
    return () => clearInterval(t)
  }, [backendOnline])

  useEffect(() => {
    function fetchEx() {
      if (!backendOnline) return
      academyApi.myExercises({ status: 'pending' })
        .then(r => setPendingExercises((Array.isArray(r?.data) ? r.data : []).length))
        .catch(() => {})
    }
    fetchEx()
    const t = setInterval(fetchEx, 90000)
    return () => clearInterval(t)
  }, [backendOnline])

  const userInitial = user?.full_name?.[0] || user?.username?.[0]?.toUpperCase() || 'U'

  // Lọc menu theo quyền per-user
  const visibleNav = useMemo(() => NAV.filter(i => canAccessMenu(user, i.path)), [user])
  const visibleGroups = useMemo(
    () => UNIVERSE_GROUPS.map(g => ({ ...g, items: g.items.filter(i => canAccessMenu(user, i.path)) })).filter(g => g.items.length > 0),
    [user],
  )

  return (
    <aside
      className={cn(
        'flex-shrink-0 flex flex-col h-full border-r transition-all duration-200 ease-in-out',
        collapsed ? 'w-[52px]' : 'w-[260px]',
      )}
      style={{ background: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
    >
      {/* ── Header: Logo + Collapse toggle ─────────────────────────────────── */}
      <div
        className={cn(
          'flex items-center gap-2 border-b flex-shrink-0',
          collapsed ? 'justify-center py-3 px-2' : 'px-3 py-3 justify-between',
        )}
        style={{ borderColor: 'var(--border)' }}
      >
        {!collapsed && (
          <div className="flex-1 min-w-0 flex items-center justify-center" style={{ height: '55px' }}>
            <img src={logoFull} alt="NOVIVO GENESIS" style={{ height: '110px', width: 'auto' }} />
          </div>
        )}
        <button
          onClick={onToggleCollapse}
          title={collapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
          className="flex-shrink-0 w-7 h-7 flex items-center justify-center rounded-lg transition-colors"
          style={{ color: 'var(--text-secondary)' }}
          onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.07)'; e.currentTarget.style.color = 'var(--text-primary)' }}
          onMouseLeave={e => { e.currentTarget.style.background = ''; e.currentTarget.style.color = 'var(--text-secondary)' }}
        >
          {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
        </button>
      </div>

      {/* ── Navigation ─────────────────────────────────────────────────────── */}
      <nav
        className={cn(
          'flex flex-col flex-1 overflow-y-auto overflow-x-hidden min-h-0 py-2 scrollbar-thin',
          collapsed ? 'px-1.5 items-center gap-0.5' : 'px-2.5 gap-0.5',
        )}
      >
        {/* Top nav */}
        {visibleNav.map(({ path, label, icon: Icon }) =>
          collapsed ? (
            <NavIcon key={path} path={path} label={label} icon={Icon} active={pathname === path} onClick={() => handleNavigation(path)} />
          ) : (
            <button key={path} onClick={() => handleNavigation(path)} className={cn('sidebar-item', pathname === path && 'active')}>
              <Icon size={16} />
              <span>{label}</span>
              {pathname === path && (
                <motion.div layoutId="nav-indicator" className="ml-auto w-1.5 h-1.5 rounded-full bg-brand-400" />
              )}
            </button>
          )
        )}

        {/* Section divider / label */}
        {collapsed
          ? <div className="w-7 h-px my-1.5" style={{ background: 'var(--border)' }} />
          : <p className="text-[10px] font-bold uppercase tracking-widest px-2 mt-3 mb-1" style={{ color: 'var(--text-secondary)' }}>Universe Engine</p>
        }

        {/* Universe groups */}
        {visibleGroups.map(group => {
          const isOpen   = openGroups[group.id]
          const hasActive = group.items.some(i => i.path === pathname)

          if (collapsed) {
            return (
              <div key={group.id} className="w-full flex flex-col items-center">
                {/* Group dot toggle */}
                <button
                  onClick={() => toggleGroup(group.id)}
                  title={group.label}
                  className="w-8 h-5 flex items-center justify-center"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full transition-opacity"
                    style={{ background: group.accent, opacity: isOpen || hasActive ? 1 : 0.3 }}
                  />
                </button>
                {/* Items */}
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.15 }}
                      style={{ overflow: 'hidden' }}
                      className="w-full flex flex-col items-center gap-0.5"
                    >
                      {group.items.map(({ path, label, icon: Icon, badge }) => (
                        <NavIcon
                          key={path} path={path} label={label} icon={Icon} badge={badge}
                          pendingCheckins={pendingCheckins} pendingExercises={pendingExercises}
                          active={pathname === path} onClick={() => handleNavigation(path)}
                        />
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )
          }

          return (
            <div key={group.id}>
              <button
                onClick={() => toggleGroup(group.id)}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left transition-colors hover:bg-white/[0.04] mb-0.5"
              >
                <span
                  className="flex-1 text-[10px] font-bold uppercase tracking-widest truncate"
                  style={{ color: hasActive ? group.accent : 'var(--text-secondary)' }}
                >
                  {group.label}
                </span>
                {hasActive && (
                  <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: group.accent }} />
                )}
                <ChevronDown
                  size={11}
                  className="flex-shrink-0 transition-transform duration-200"
                  style={{ transform: isOpen ? 'rotate(0deg)' : 'rotate(-90deg)', color: 'var(--text-secondary)' }}
                />
              </button>

              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    style={{ overflow: 'hidden' }}
                  >
                    <div className="flex flex-col gap-0.5 pl-2 mb-1">
                      {group.items.map(({ path, label, icon: Icon, badge }) => (
                        <button key={path} onClick={() => handleNavigation(path)} className={cn('sidebar-item', pathname === path && 'active')}>
                          <Icon size={14} />
                          <span className="flex-1 text-left">{label}</span>
                          {badge === 'learning' && pendingCheckins > 0 && (
                            <span className="ml-auto flex-shrink-0 min-w-[18px] h-[18px] px-1 rounded-full bg-violet-500 text-white text-[10px] font-bold flex items-center justify-center">
                              {pendingCheckins > 99 ? '99+' : pendingCheckins}
                            </span>
                          )}
                          {badge === 'academy' && pendingExercises > 0 && (
                            <span className="ml-auto flex-shrink-0 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-white text-[10px] font-bold flex items-center justify-center">
                              {pendingExercises > 99 ? '99+' : pendingExercises}
                            </span>
                          )}
                          {pathname === path && !badge && (
                            <motion.div layoutId="nav-indicator" className="ml-auto w-1.5 h-1.5 rounded-full bg-brand-400" />
                          )}
                        </button>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )
        })}

        {/* Admin */}
        {ADMIN_ROLES.includes(user?.role) && (
          collapsed ? (
            <NavIcon path="/admin" label="Admin" icon={Shield} active={pathname === '/admin'} onClick={() => handleNavigation('/admin')} />
          ) : (
            <button onClick={() => handleNavigation('/admin')} className={cn('sidebar-item', pathname === '/admin' && 'active')}>
              <Shield size={16} />
              <span>Admin</span>
              {pathname === '/admin' && <motion.div layoutId="nav-indicator" className="ml-auto w-1.5 h-1.5 rounded-full bg-brand-400" />}
            </button>
          )
        )}

        {/* Settings */}
        {ADMIN_ROLES.includes(user?.role) && (
          collapsed ? (
            <NavIcon path="/settings" label="Cài đặt" icon={Settings} active={pathname === '/settings'} onClick={() => handleNavigation('/settings')} />
          ) : (
            <button onClick={() => handleNavigation('/settings')} className={cn('sidebar-item', pathname === '/settings' && 'active')}>
              <Settings size={16} />
              <span>Cài đặt</span>
              {pathname === '/settings' && <motion.div layoutId="nav-indicator" className="ml-auto w-1.5 h-1.5 rounded-full bg-brand-400" />}
            </button>
          )
        )}
      </nav>

      {/* ── Recent History (expanded only) ─────────────────────────────────── */}
      {!collapsed && (
        <div className="px-2.5 mt-1 mb-2 flex-shrink-0">
          <p className="text-[10px] font-bold uppercase tracking-widest px-2 mb-1.5" style={{ color: 'var(--text-secondary)' }}>
            Gần đây
          </p>
          <div className="flex flex-col gap-0.5">
            {recentHistory.map(h => (
              <button key={h.id} className="sidebar-item text-left" onClick={() => handleNavigation('/workspace')}>
                <ChevronRight size={11} className="flex-shrink-0" />
                <span className="truncate text-xs">{h.topic}</span>
              </button>
            ))}
            {recentHistory.length === 0 && (
              <p className="text-xs px-2 py-1" style={{ color: 'var(--text-secondary)' }}>Chưa có lịch sử</p>
            )}
          </div>
        </div>
      )}

      {/* ── Bottom: Theme + User ────────────────────────────────────────────── */}
      <div
        className={cn(
          'flex-shrink-0 pb-3 flex flex-col',
          collapsed ? 'px-1.5 items-center gap-1.5 pt-1' : 'px-2.5 gap-1',
        )}
        style={{ borderTop: '1px solid var(--border)' }}
      >
        {collapsed ? (
          <>
            <button
              title={theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
              onClick={toggle}
              className="mt-2 w-8 h-8 flex items-center justify-center rounded-xl transition-colors"
              style={{ color: 'var(--text-secondary)' }}
              onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; e.currentTarget.style.color = 'var(--text-primary)' }}
              onMouseLeave={e => { e.currentTarget.style.background = ''; e.currentTarget.style.color = 'var(--text-secondary)' }}
            >
              {theme === 'dark' ? <Moon size={15} /> : <Sun size={15} />}
            </button>
            <div
              title={user?.full_name || user?.username}
              className="w-8 h-8 rounded-lg bg-gradient-to-br from-pink-500 to-violet-600 flex items-center justify-center text-xs font-bold text-white cursor-default"
            >
              {userInitial}
            </div>
            <button
              title="Đăng xuất"
              onClick={logout}
              className="w-8 h-8 flex items-center justify-center rounded-xl transition-colors"
              style={{ color: 'var(--text-secondary)' }}
              onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; e.currentTarget.style.color = 'var(--text-primary)' }}
              onMouseLeave={e => { e.currentTarget.style.background = ''; e.currentTarget.style.color = 'var(--text-secondary)' }}
            >
              <LogOut size={14} />
            </button>
          </>
        ) : (
          <>
            <button onClick={toggle} className="sidebar-item mt-1">
              {theme === 'dark' ? <Moon size={15} /> : <Sun size={15} />}
              <span>{theme === 'dark' ? 'Dark Mode' : 'Light Mode'}</span>
            </button>
            <div
              className="flex items-center gap-2.5 px-3 py-2 rounded-xl"
              style={{ background: 'rgba(139,92,246,0.08)' }}
            >
              <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-pink-500 to-violet-600 flex items-center justify-center text-xs font-bold text-white flex-shrink-0">
                {userInitial}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                  {user?.full_name || user?.username}
                </p>
                <p className="text-[10px] capitalize" style={{ color: 'var(--text-secondary)' }}>{user?.role}</p>
              </div>
              <button onClick={logout} className="btn-icon flex-shrink-0" title="Đăng xuất">
                <LogOut size={13} />
              </button>
            </div>
          </>
        )}
      </div>
    </aside>
  )
}
