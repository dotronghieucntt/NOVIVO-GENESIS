import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Users, BarChart3, Plus, Trash2, UserCheck, UserX,
  Loader2, Shield, Activity, X, AlertTriangle,
} from 'lucide-react'
import { adminApi, authApi } from '@/lib/api'
import { formatDate } from '@/lib/utils'
import { unwrapList, asObject } from '@/lib/normalize'
import toast from 'react-hot-toast'
import { Tooltip } from '@/components/Tooltip'
import { INPUT, TEXTAREA, SELECT, BTN_PRIMARY, BTN_GHOST, LABEL, CARD } from '@/lib/uiTokens'

// ─── Style tokens — import từ @/lib/uiTokens ───
// BTN_ICON giữ local (không có trong uiTokens)
const BTN_ICON    = 'p-1.5 rounded-lg text-gray-400 hover:text-white transition-all disabled:opacity-40'

// ─── Tooltip ──────────────────────────────────────────────────────────────────

// ─── ConfirmModal ─────────────────────────────────────────────────────────────
function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = 'Xác nhận', danger = true }) {
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onCancel])
  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 md:p-5"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
      onClick={onCancel}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex flex-col items-center gap-3 mb-2 sm:mb-4 md:mb-5">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${danger ? 'bg-red-500/15' : 'bg-violet-500/15'}`}>
            <AlertTriangle size={20} className={danger ? 'text-red-400' : 'text-violet-400'} />
          </div>
          <h3 className="text-sm font-semibold text-white text-center">{title}</h3>
          <p className="text-xs text-gray-500 text-center leading-relaxed">{message}</p>
        </div>
        <div className="flex gap-2 sm:gap-3 md:gap-4">
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Hủy</button>
          <button
            onClick={onConfirm}
            className={`flex-1 inline-flex items-center justify-center gap-2 sm:gap-3 md:gap-4 px-4 py-2 rounded-xl font-semibold text-sm transition-all ${danger ? 'bg-red-600 hover:bg-red-500 text-white' : 'bg-violet-600 hover:bg-violet-500 text-white'}`}
          >{confirmLabel}</button>
        </div>
      </motion.div>
    </div>
  )
}

// ─── Tabs ─────────────────────────────────────────────────────────────────────
const TABS = [
  { id: 'stats',     label: 'Tổng quan',    icon: BarChart3,  tooltip: 'Thống kê tổng hợp hệ thống và sao lưu dữ liệu' },
  { id: 'users',     label: 'Nhân viên',    icon: Users,      tooltip: 'Quản lý tài khoản nhân viên' },
]

export default function AdminPage() {
  const [tab, setTab] = useState('stats')
  const [stats, setStats] = useState(null)
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(false)

  // Forms
  const [newUser, setNewUser] = useState({ username: '', email: '', password: '', full_name: '', role: 'staff' })
  const [submitting, setSubmitting] = useState(false)

  const [backupting, setBackupting] = useState(false)
  const [backupInfo, setBackupInfo] = useState(null)

  useEffect(() => {
    if (tab === 'stats') {
      adminApi.getStats().then((r) => setStats(asObject(r.data))).catch(() => {})
    } else if (tab === 'users') {
      setLoading(true)
      authApi.listUsers()
        .then((r) => {
          setUsers(unwrapList(r.data))
        })
        .catch(() => toast.error('Không tải được danh sách nhân viên'))
        .finally(() => setLoading(false))
    }
  }, [tab])

  const toggleUser = async (user) => {
    await adminApi.updateUser(user.id, { is_active: !user.is_active })
    setUsers((prev) => prev.map((u) => u.id === user.id ? { ...u, is_active: !u.is_active } : u))
  }

  const createBackup = async () => {
    setBackupting(true)
    try {
      const r = await adminApi.createBackup()
      setBackupInfo(asObject(r.data.backup))
      toast.success('Đã sao lưu dữ liệu hệ thống')
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Không thể sao lưu dữ liệu')
    } finally { setBackupting(false) }
  }

  const createUser = async (e) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      await authApi.register({
        username: newUser.username,
        email: newUser.email,
        password: newUser.password,
        fullName: newUser.full_name,
        role: newUser.role === 'admin' ? 'admin' : 'employee',
      })
      toast.success('Tạo tài khoản thành công!')
      setNewUser({ username: '', email: '', password: '', full_name: '', role: 'staff' })
      authApi.listUsers().then((r) => {
        setUsers(unwrapList(r.data))
      }).catch(() => {})
    } catch (err) {
      toast.error(err.response?.data?.message || err.response?.data?.detail || 'Lỗi tạo tài khoản')
    } finally { setSubmitting(false) }
  }





















  return (
    <div className="flex flex-col h-full overflow-hidden bg-gray-950">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 sm:px-6 py-3 sm:py-4 border-b border-gray-800 flex-shrink-0">
        <div className="w-9 h-9 rounded-xl bg-violet-500/15 flex items-center justify-center">
          <Shield size={18} className="text-violet-400" />
        </div>
        <h1 className="font-bold text-lg text-white">Admin Panel</h1>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 px-4 sm:px-6 pt-3 border-b border-gray-800 flex-shrink-0">
        {TABS.map(({ id, label, icon: Icon, tooltip }) => (
          <Tooltip key={id} text={tooltip} position="bottom" maxWidth={220}>
            <button onClick={() => setTab(id)}
              className={`flex items-center gap-2 sm:gap-3 md:gap-4 px-4 py-2.5 text-sm font-medium rounded-t-xl transition-all border-b-2 ${
                tab === id ? 'text-violet-300 border-violet-500' : 'text-gray-500 border-transparent hover:text-gray-200'
              }`}>
              <Icon size={14} />{label}
            </button>
          </Tooltip>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
        {/* ── STATS ── */}
        {tab === 'stats' && stats && (
          <div className="space-y-3 sm:space-y-4 md:space-y-5 lg:space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3 md:gap-4 lg:gap-5">
              {[
                { label: 'Người dùng', value: stats.total_users, icon: Users },
                { label: 'Kịch bản', value: stats.total_scripts, icon: Activity },
                { label: 'Ý tưởng', value: stats.total_topics, icon: BarChart3 },
              ].map(({ label, value, icon: Icon }) => (
                <div key={label} className={`${CARD} p-4`}>
                  <Icon size={18} className="text-violet-400 mb-2" />
                  <p className="text-xl sm:text-2xl font-bold text-white">{value}</p>
                  <p className="text-xs text-gray-400">{label}</p>
                </div>
              ))}
            </div>

            <div className={`${CARD} p-5`}>
              <div className="flex items-center justify-between mb-2 sm:mb-4 md:mb-5">
                <h3 className="font-semibold text-sm text-white">Kịch bản theo trạng thái</h3>
                <Tooltip text="Tạo file sao lưu toàn bộ cơ sở dữ liệu." position="bottom" maxWidth={200}>
                  <button onClick={createBackup} disabled={backupting} className={BTN_PRIMARY}>
                    {backupting ? <><Loader2 size={14} className="animate-spin" /> Đang sao lưu...</> : 'Sao lưu hệ thống'}
                  </button>
                </Tooltip>
              </div>
              {backupInfo && (
                <div className="rounded-xl border border-green-500/20 bg-green-500/10 p-3 mb-3 sm:mb-4 md:mb-5 text-xs text-green-100">
                  <div><strong>Backup:</strong> {backupInfo.backup_file}</div>
                  <div><strong>Kích thước:</strong> {(backupInfo.size / 1024).toFixed(1)} KB</div>
                  <div><strong>Thời gian:</strong> {new Date(backupInfo.created_at).toLocaleString()}</div>
                </div>
              )}
              <div className="space-y-3">
                {Object.entries(stats.scripts_by_status || {}).map(([status, count]) => (
                  <div key={status} className="flex items-center gap-2 sm:gap-3 md:gap-4">
                    <span className="text-sm text-gray-400 w-28">{status}</span>
                    <div className="flex-1 h-2 rounded-full bg-gray-800">
                      <div
                        className="h-2 rounded-full bg-gradient-to-r from-violet-600 to-purple-400 transition-all"
                        style={{ width: `${stats.total_scripts > 0 ? (count / stats.total_scripts * 100) : 0}%` }}
                      />
                    </div>
                    <span className="text-sm font-semibold text-white w-6 text-right">{count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ── USERS ── */}
        {tab === 'users' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {/* User list */}
            <div className={`${CARD} p-5`}>
              <h3 className="font-semibold text-sm text-white mb-2 sm:mb-4 md:mb-5">Danh sách tài khoản</h3>
              {loading ? (
                <div className="flex justify-center py-8"><Loader2 size={20} className="animate-spin text-violet-400" /></div>
              ) : (
                <div className="space-y-2 sm:space-y-3 md:space-y-4">
                  {users.map((u) => (
                    <div key={u._id || u.id || u.username} className="flex items-center gap-3 p-3 rounded-xl bg-gray-800/50">
                      <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-purple-700 flex items-center justify-center text-xs font-bold text-white">
                        {(u.username || u.userName || '?')[0]?.toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-200 truncate">{u.fullName || u.full_name || u.username || u.userName}</p>
                        <p className="text-xs text-gray-500 capitalize">{u.role} · {u.email}</p>
                      </div>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                        u.isActive === false ? 'bg-red-500/15 text-red-400' : 'bg-green-500/15 text-green-400'
                      }`}>
                        {u.isActive === false ? 'Inactive' : 'Active'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Create user form */}
            <div className={`${CARD} p-5`}>
              <h3 className="font-semibold text-sm text-white mb-2 sm:mb-4 md:mb-5">Tạo tài khoản mới</h3>
              <form onSubmit={createUser} className="space-y-3">
                {[
                  { key: 'full_name', label: 'Họ và tên', placeholder: 'Nguyễn Văn A' },
                  { key: 'username',  label: 'Username',   placeholder: 'staff01' },
                  { key: 'email',     label: 'Email',      placeholder: 'staff@company.com', type: 'email' },
                  { key: 'password',  label: 'Mật khẩu',   placeholder: '••••••••',          type: 'password' },
                ].map(({ key, label, placeholder, type = 'text' }) => (
                  <div key={key}>
                    <label className={LABEL}>{label}</label>
                    <input className={INPUT} type={type} placeholder={placeholder}
                      value={newUser[key]}
                      onChange={(e) => setNewUser((p) => ({ ...p, [key]: e.target.value }))} />
                  </div>
                ))}
                <div>
                  <label className={LABEL}>Vai trò</label>
                  <select className={SELECT} value={newUser.role} onChange={(e) => setNewUser((p) => ({ ...p, role: e.target.value }))}>
                    <option value="employee" style={{ background: '#030712' }}>Employee</option>
                    <option value="manager" style={{ background: '#030712' }}>Manager</option>
                    <option value="accountant" style={{ background: '#030712' }}>Accountant</option>
                    <option value="admin" style={{ background: '#030712' }}>Admin</option>
                  </select>
                </div>
                <Tooltip text="Tạo tài khoản mới và gửi về hệ thống." position="top" className="w-full">
                  <button type="submit" disabled={submitting} className={`w-full ${BTN_PRIMARY}`}>
                    {submitting ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                    Tạo tài khoản
                  </button>
                </Tooltip>
              </form>
            </div>
          </div>
        )}

      </div>
    </div>
  )
}



