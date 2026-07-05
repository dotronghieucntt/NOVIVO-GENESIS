import { useState, useEffect, useMemo, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Search, Loader2, Save, RotateCcw, Shield, ChevronDown, Users, Crown,
} from 'lucide-react'
import { settingsApi } from '@/lib/api'
import { ALL_MENU_GROUPS } from '@/lib/menuSchema'
import { cn } from '@/lib/utils'
import toast from 'react-hot-toast'

const CARD   = 'bg-gray-900 rounded-2xl border border-gray-800 p-4'
const INPUT  = 'w-full px-3 py-2 bg-gray-950 border border-gray-700 rounded-xl text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-violet-500/50 transition-colors'
const BTN_PRIMARY = 'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-500 hover:to-cyan-500 text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed'

const TIER_LABELS = {
  1: 'Founder',
  2: 'Nhân sự chủ chốt',
  3: 'Nhân viên cao cấp',
  4: 'Nhân viên phổ thông',
}

const FEATURE_LABELS = {
  caption:            'Viết phụ đề',
  thumbnail:          'Thumbnail & Tiêu đề',
  timeline:           'Timeline',
  schedule:           'Lên lịch đăng',
  rules:              'Quy tắc viral',
  formulas:           'Công thức lõi',
  universe_assignment:'Gán vũ trụ',
}

// Toggle 3 trạng thái hiển thị: bật/tắt + chấm override (khác default tier)
function Toggle({ value, overridden, onToggle, onReset }) {
  return (
    <span className='flex items-center gap-1.5 flex-shrink-0'>
      {overridden && (
        <button
          onClick={onReset}
          title='Đặt lại theo mặc định tier'
          className='text-gray-500 hover:text-violet-300 transition-colors'
        >
          <RotateCcw size={12} />
        </button>
      )}
      <button
        onClick={onToggle}
        className={cn(
          'relative w-9 h-5 rounded-full transition-colors',
          value ? 'bg-violet-600' : 'bg-gray-700',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform',
            value && 'translate-x-4',
          )}
        />
      </button>
      {overridden && <span className='w-1.5 h-1.5 rounded-full bg-amber-400' title='Đã ghi đè mặc định' />}
    </span>
  )
}

function GroupSection({ group, items, displayMenus, tierDefaults, onToggle, onReset }) {
  const [open, setOpen] = useState(true)
  return (
    <div className={CARD}>
      <button
        onClick={() => setOpen(o => !o)}
        className='w-full flex items-center gap-2 mb-0'
      >
        <span className='w-2 h-2 rounded-full' style={{ background: group.accent }} />
        <span className='flex-1 text-left text-xs font-bold uppercase tracking-widest text-gray-300'>
          {group.label}
        </span>
        <span className='text-[10px] text-gray-500'>
          {items.filter(p => displayMenus[p]).length}/{items.length} bật
        </span>
        <ChevronDown
          size={14}
          className='text-gray-500 transition-transform'
          style={{ transform: open ? 'rotate(0deg)' : 'rotate(-90deg)' }}
        />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.15 }}
            style={{ overflow: 'hidden' }}
            className='mt-2'
          >
            <div className='flex flex-col gap-0.5'>
              {items.map(path => {
                const meta = group.items.find(it => it.path === path)
                const Icon = meta?.icon
                const value = !!displayMenus[path]
                const overridden = path in (tierDefaults || {}) && displayMenus[path] !== tierDefaults[path]
                return (
                  <div
                    key={path}
                    className='flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white/[0.03] transition-colors'
                  >
                    {Icon && <Icon size={14} className='text-gray-400 flex-shrink-0' />}
                    <span className='flex-1 text-sm text-gray-200 truncate'>{meta?.label || path}</span>
                    <Toggle
                      value={value}
                      overridden={overridden}
                      onToggle={() => onToggle(path)}
                      onReset={() => onReset(path)}
                    />
                  </div>
                )
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default function PermissionsTab() {
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState(null)

  // Working state cho user đang chọn
  const [detail, setDetail] = useState(null)      // raw GET response
  const [displayMenus, setDisplayMenus] = useState({})
  const [displayFeatures, setDisplayFeatures] = useState({})
  const [tierMenuDefaults, setTierMenuDefaults] = useState({})
  const [tierFeatureDefaults, setTierFeatureDefaults] = useState({})
  const [featureOverridden, setFeatureOverridden] = useState({})
  const [pendingMenus, setPendingMenus] = useState({})       // path -> bool|null
  const [pendingFeatures, setPendingFeatures] = useState({}) // key -> bool|null
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    settingsApi.listPermissionUsers()
      .then(r => {
        const list = r.data || []
        setUsers(list)
        if (list.length > 0) setSelectedId(list[0].id)
      })
      .catch(() => toast.error('Không tải được danh sách user'))
      .finally(() => setLoading(false))
  }, [])

  const loadDetail = useCallback(async (userId) => {
    try {
      const r = await settingsApi.getPermissionUser(userId)
      const d = r.data || {}
      setDetail(d)
      const perms = d.permissions || {}
      setDisplayMenus({ ...(perms.menus || {}) })
      setDisplayFeatures({ ...(perms.features || {}) })
      setTierMenuDefaults(d.menu_tier_defaults || {})
      setTierFeatureDefaults(d.tier_defaults || {}) // flat feature defaults
      // Feature override marker: key có trong d.overrides (flat)
      const fo = {}
      Object.keys(FEATURE_LABELS).forEach(k => { fo[k] = (d.overrides && k in d.overrides) })
      setFeatureOverridden(fo)
      setPendingMenus({})
      setPendingFeatures({})
    } catch {
      toast.error('Không tải được quyền của user')
    }
  }, [])

  useEffect(() => {
    if (selectedId != null) loadDetail(selectedId)
  }, [selectedId, loadDetail])

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return users
    return users.filter(u => (u.username || '').toLowerCase().includes(q) || (u.full_name || '').toLowerCase().includes(q))
  }, [users, search])

  // Nhóm menu cho user này: chỉ các path có trong displayMenus
  const groups = useMemo(() => {
    return ALL_MENU_GROUPS
      .map(g => ({ ...g, paths: g.items.map(it => it.path).filter(p => p in displayMenus) }))
      .filter(g => g.paths.length > 0)
  }, [displayMenus])

  const hasEdits = Object.keys(pendingMenus).length > 0 || Object.keys(pendingFeatures).length > 0

  const toggleMenu = (path) => {
    const newVal = !displayMenus[path]
    setDisplayMenus(p => ({ ...p, [path]: newVal }))
    setPendingMenus(p => ({ ...p, [path]: newVal }))
  }
  const resetMenu = (path) => {
    const def = tierMenuDefaults[path]
    setDisplayMenus(p => ({ ...p, [path]: def }))
    setPendingMenus(p => ({ ...p, [path]: null }))
  }
  const toggleFeature = (key) => {
    const newVal = !displayFeatures[key]
    setDisplayFeatures(p => ({ ...p, [key]: newVal }))
    setFeatureOverridden(p => ({ ...p, [key]: true }))
    setPendingFeatures(p => ({ ...p, [key]: newVal }))
  }
  const resetFeature = (key) => {
    const def = tierFeatureDefaults[key]
    setDisplayFeatures(p => ({ ...p, [key]: def }))
    setFeatureOverridden(p => ({ ...p, [key]: false }))
    setPendingFeatures(p => ({ ...p, [key]: null }))
  }

  const save = async () => {
    if (!selectedId || !hasEdits) return
    setSaving(true)
    try {
      const body = {}
      if (Object.keys(pendingMenus).length) body.menus = pendingMenus
      if (Object.keys(pendingFeatures).length) body.features = pendingFeatures
      await settingsApi.updatePermissionUser(selectedId, body)
      toast.success('Đã lưu phân quyền')
      await loadDetail(selectedId)
      // Cập nhật lại overview list (permission summary)
      const r = await settingsApi.listPermissionUsers()
      setUsers(r.data || [])
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Lỗi khi lưu phân quyền')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className='flex-1 flex items-center justify-center'>
        <Loader2 size={24} className='animate-spin text-violet-400' />
      </div>
    )
  }

  return (
    <div className='flex-1 flex overflow-hidden'>
      {/* Panel trái: danh sách user */}
      <div className='w-64 flex-shrink-0 border-r border-gray-800 flex flex-col'>
        <div className='p-3 border-b border-gray-800'>
          <div className='relative'>
            <Search size={14} className='absolute left-3 top-1/2 -translate-y-1/2 text-gray-500' />
            <input
              className={INPUT + ' pl-9'}
              placeholder='Tìm user...'
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
        </div>
        <div className='flex-1 overflow-y-auto p-2'>
          {filteredUsers.map(u => (
            <button
              key={u.id}
              onClick={() => setSelectedId(u.id)}
              className={cn(
                'w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left transition-colors mb-0.5',
                selectedId === u.id ? 'bg-violet-600/15 text-white' : 'text-gray-300 hover:bg-white/[0.04]',
              )}
            >
              <div className='w-7 h-7 rounded-lg bg-gradient-to-br from-pink-500 to-violet-600 flex items-center justify-center text-[11px] font-bold text-white flex-shrink-0'>
                {(u.full_name || u.username || 'U')[0]?.toUpperCase()}
              </div>
              <div className='flex-1 min-w-0'>
                <p className='text-sm font-semibold truncate'>{u.full_name || u.username}</p>
                <p className='text-[10px] text-gray-500 truncate flex items-center gap-1'>
                  {u.role === 'admin' && <Shield size={9} />}
                  {u.role} · Tier {u.company_tier}
                </p>
              </div>
            </button>
          ))}
          {filteredUsers.length === 0 && (
            <p className='text-xs text-gray-500 text-center py-6'>Không tìm thấy user</p>
          )}
        </div>
      </div>

      {/* Panel phải: cấu hình quyền */}
      <div className='flex-1 flex flex-col overflow-hidden'>
        {detail && (
          <>
            <div className='flex items-center gap-3 px-6 py-3 border-b border-gray-800 flex-shrink-0'>
              <Users size={16} className='text-violet-400' />
              <div className='flex-1'>
                <p className='font-semibold text-white text-sm'>{detail.full_name || detail.username}</p>
                <p className='text-[11px] text-gray-500'>
                  @{detail.username} · {detail.role} · Tier {detail.company_tier} — {TIER_LABELS[detail.company_tier] || ''}
                </p>
              </div>
              <button onClick={save} disabled={!hasEdits || saving} className={BTN_PRIMARY + ' text-xs px-3 py-2'}>
                {saving ? <Loader2 size={14} className='animate-spin' /> : <Save size={14} />}
                Lưu
              </button>
            </div>

            <div className='flex-1 overflow-y-auto p-4 space-y-3 max-w-3xl w-full'>
              {/* Ghi chú tier default */}
              <div className='flex items-start gap-2 px-3 py-2 rounded-xl bg-violet-500/5 border border-violet-500/15'>
                <Crown size={14} className='text-violet-400 flex-shrink-0 mt-0.5' />
                <p className='text-[11px] text-gray-400 leading-relaxed'>
                  Menu mặc định theo <span className='text-violet-300'>Tier {detail.company_tier}</span> ({TIER_LABELS[detail.company_tier]}).
                  Bật/tắt để ghi đè cho user này. Nhấn&nbsp;
                  <RotateCcw size={10} className='inline' />&nbsp;để về mặc định tier.
                </p>
              </div>

              {/* 5 nhóm menu */}
              {groups.map(g => (
                <GroupSection
                  key={g.id}
                  group={g}
                  items={g.paths}
                  displayMenus={displayMenus}
                  tierDefaults={tierMenuDefaults}
                  onToggle={toggleMenu}
                  onReset={resetMenu}
                />
              ))}

              {/* Chức năng (features) */}
              <div className={CARD}>
                <div className='flex items-center gap-2 mb-2'>
                  <span className='w-2 h-2 rounded-full bg-cyan-400' />
                  <span className='text-xs font-bold uppercase tracking-widest text-gray-300'>Chức năng giới hạn</span>
                </div>
                <div className='flex flex-col gap-0.5'>
                  {Object.entries(FEATURE_LABELS).map(([key, label]) => {
                    const value = !!displayFeatures[key]
                    const overridden = !!featureOverridden[key]
                    return (
                      <div key={key} className='flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white/[0.03] transition-colors'>
                        <span className='flex-1 text-sm text-gray-200'>{label}</span>
                        <Toggle
                          value={value}
                          overridden={overridden}
                          onToggle={() => toggleFeature(key)}
                          onReset={() => resetFeature(key)}
                        />
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
