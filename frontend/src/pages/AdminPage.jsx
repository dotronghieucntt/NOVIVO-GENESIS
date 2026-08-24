import { useEffect, useState } from 'react'
import {
  Users, BarChart3, Plus,
  Loader2, Shield, Activity,
} from 'lucide-react'
import { adminApi, authApi } from '@/lib/api'
import { unwrapList, asObject } from '@/lib/normalize'
import toast from 'react-hot-toast'
import { Tooltip } from '@/components/Tooltip'
import { INPUT_LG, SELECT_LG, BTN_PRIMARY, BTN_GHOST, LABEL, CARD } from '@/lib/uiTokens'

// ─── Style tokens — import từ @/lib/uiTokens ───

// ─── Tabs ─────────────────────────────────────────────────────────────────────
const TABS = [
  { id: 'stats',     label: 'Tổng quan',    icon: BarChart3,  tooltip: 'Thống kê tổng hợp hệ thống và sao lưu dữ liệu' },
  { id: 'users',     label: 'Nhân viên',    icon: Users,      tooltip: 'Quản lý tài khoản nhân viên' },
]

export default function AdminPage() {
  const [tab, setTab] = useState('stats')
  const [stats, setStats] = useState(null)
  const [statsLoading, setStatsLoading] = useState(false)
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(false)

  // Forms
  const [newUser, setNewUser] = useState({ username: '', email: '', password: '', full_name: '', role: 'employee' })
  const [submitting, setSubmitting] = useState(false)

  const [backupting, setBackupting] = useState(false)
  const [backupInfo, setBackupInfo] = useState(null)

  // Dữ liệu mồ côi — dòng của vũ trụ đã xóa còn sót lại ở các bảng khác.
  const [orphans, setOrphans] = useState(null)
  const [orphanScanning, setOrphanScanning] = useState(false)
  const [orphanPurging, setOrphanPurging] = useState(false)

  // Danh sách backup đã tạo — trước đây chỉ thấy được file vừa tạo trong phiên này.
  const [backups, setBackups] = useState(null)
  const [backupsLoading, setBackupsLoading] = useState(false)
  const [downloading, setDownloading] = useState('')

  // Tìm kiếm ngữ nghĩa (RAG) — số dòng trong DB so với số vector đã index.
  const [rag, setRag] = useState(null)
  const [ragLoading, setRagLoading] = useState(false)
  const [ragReindexing, setRagReindexing] = useState(false)

  useEffect(() => {
    if (tab === 'stats') {
      setStatsLoading(true)
      adminApi.getStats()
        .then((r) => setStats(asObject(r.data)))
        .catch(() => toast.error('Không tải được thống kê hệ thống'))
        .finally(() => setStatsLoading(false))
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

  const createBackup = async () => {
    setBackupting(true)
    try {
      const r = await adminApi.createBackup()
      setBackupInfo(asObject(r.data.backup))
      toast.success('Đã sao lưu dữ liệu hệ thống')
      if (backups) loadBackups()
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Không thể sao lưu dữ liệu')
    } finally { setBackupting(false) }
  }

  const loadBackups = async () => {
    setBackupsLoading(true)
    try {
      const r = await adminApi.listBackups()
      setBackups(unwrapList(r.data?.backups ?? r.data))
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Không tải được danh sách backup')
    } finally { setBackupsLoading(false) }
  }

  const downloadBackup = async (filename) => {
    setDownloading(filename)
    try {
      await adminApi.downloadBackup(filename)
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Không tải được file backup')
    } finally { setDownloading('') }
  }

  const loadRag = async () => {
    setRagLoading(true)
    try {
      const r = await adminApi.ragStatus()
      setRag(asObject(r.data))
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Không đọc được trạng thái RAG')
    } finally { setRagLoading(false) }
  }

  const reindexRag = async () => {
    setRagReindexing(true)
    try {
      const r = await adminApi.ragReindexAll()
      setRag(asObject(r.data?.status))
      const failed = Object.values(r.data?.results || {}).filter(x => !x.ok).length
      if (failed) toast.error(`Index lại xong nhưng ${failed} module lỗi — xem log server.`)
      else toast.success('Đã index lại toàn bộ tìm kiếm ngữ nghĩa.')
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Index lại thất bại')
    } finally { setRagReindexing(false) }
  }

  const scanOrphans = async () => {
    setOrphanScanning(true)
    try {
      const r = await adminApi.scanOrphans()
      setOrphans(asObject(r.data))
      if (!r.data?.total) toast.success('Không có dữ liệu mồ côi nào.')
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Không quét được dữ liệu mồ côi')
    } finally { setOrphanScanning(false) }
  }

  const purgeOrphans = async () => {
    setOrphanPurging(true)
    try {
      const r = await adminApi.purgeOrphans()
      toast.success(`Đã dọn ${r.data?.total ?? 0} dòng mồ côi.`)
      setOrphans(null)
      await scanOrphans()
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Không dọn được dữ liệu mồ côi')
    } finally { setOrphanPurging(false) }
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
        role: newUser.role,
      })
      toast.success('Tạo tài khoản thành công!')
      setNewUser({ username: '', email: '', password: '', full_name: '', role: 'employee' })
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
        {tab === 'stats' && statsLoading && (
          <div className="flex justify-center py-8"><Loader2 size={20} className="animate-spin text-violet-400" /></div>
        )}
        {tab === 'stats' && !statsLoading && !stats && (
          <p className="text-sm text-gray-500 text-center py-8">Không tải được thống kê hệ thống.</p>
        )}
        {tab === 'stats' && !statsLoading && stats && (
          <div className="space-y-3 sm:space-y-4 md:space-y-5 lg:space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3 md:gap-4 lg:gap-5">
              {[
                { label: 'Người dùng', value: stats.total_users, icon: Users },
                { label: 'Kịch bản', value: stats.total_scripts, icon: Activity },
                { label: 'Ý tưởng', value: stats.total_topics, icon: BarChart3 },
              ].map(({ label, value, icon: Icon }) => (
                <div key={label} className="bg-gray-900 rounded-2xl border border-gray-800 p-4">
                  <Icon size={18} className="text-violet-400 mb-2" />
                  <p className="text-xl sm:text-2xl font-bold text-white">{value}</p>
                  <p className="text-xs text-gray-400">{label}</p>
                </div>
              ))}
            </div>

            <div className={`${CARD} p-5`}>
              <div className="flex items-center justify-between gap-2 mb-2 sm:mb-4 md:mb-5">
                <h3 className="font-semibold text-sm text-white min-w-0 truncate">Kịch bản theo trạng thái</h3>
                <Tooltip text="Tạo file sao lưu toàn bộ cơ sở dữ liệu." position="bottom" maxWidth={200} className="shrink-0">
                  <button onClick={createBackup} disabled={backupting} className={BTN_PRIMARY}>
                    {backupting ? <><Loader2 size={14} className="animate-spin" /> Đang sao lưu...</> : 'Sao lưu hệ thống'}
                  </button>
                </Tooltip>
              </div>
              {backupInfo && (
                <div className="rounded-xl border border-green-500/20 bg-green-500/10 p-3 mb-3 sm:mb-4 md:mb-5 text-xs text-green-100 break-words">
                  <div><strong>Backup:</strong> {backupInfo.backup_file}</div>
                  <div><strong>Kích thước:</strong> {(backupInfo.size / 1024).toFixed(1)} KB</div>
                  <div><strong>Thời gian:</strong> {new Date(backupInfo.created_at).toLocaleString()}</div>
                </div>
              )}

              {/* Tìm kiếm ngữ nghĩa (RAG) */}
              <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 mb-3 sm:mb-4 md:mb-5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white/85">Tìm kiếm ngữ nghĩa (RAG)</div>
                    <div className="text-[10px] text-white/40 mt-0.5 break-words">
                      Số dòng trong DB so với số vector đã index. Thiếu vector = trang đó tìm kiếm luôn ra rỗng.
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button onClick={loadRag} disabled={ragLoading} className={BTN_GHOST}>
                      {ragLoading ? <><Loader2 size={13} className="animate-spin" /> Đang kiểm tra…</> : 'Kiểm tra'}
                    </button>
                    {rag && !rag.healthy && (
                      <button onClick={reindexRag} disabled={ragReindexing}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-semibold text-xs min-h-[40px] bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white transition-all">
                        {ragReindexing ? <><Loader2 size={13} className="animate-spin" /> Đang index…</> : 'Index lại tất cả'}
                      </button>
                    )}
                  </div>
                </div>
                {rag && (
                  <div className="space-y-0.5">
                    {(rag.modules || []).map(m => (
                      <div key={m.key} className="flex items-center gap-2 text-[10px]">
                        <span className="flex-1 min-w-0 truncate text-white/55">{m.label}</span>
                        <span className={
                          m.state === 'ok' ? 'text-green-400/70 shrink-0'
                          : m.state === 'stale' ? 'text-amber-400 shrink-0'
                          : 'text-rose-400 shrink-0'
                        }>
                          {m.vectors ?? '?'} / {m.rows ?? '?'}
                          {m.state === 'stale' ? ' — thiếu vector' : m.state === 'unreachable' ? ' — không đọc được' : ''}
                        </span>
                      </div>
                    ))}
                    {rag.healthy && <div className="text-[10px] text-green-300/70 pt-1">Mọi index đều đầy đủ.</div>}
                    {ragReindexing && <div className="text-[10px] text-white/35 pt-1">Mỗi dòng là một lần gọi embedding — có thể mất vài phút.</div>}
                  </div>
                )}
              </div>

              {/* Các bản sao lưu đã có */}
              <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 mb-3 sm:mb-4 md:mb-5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white/85">Bản sao lưu đã có</div>
                    <div className="text-[10px] text-white/40 mt-0.5">Lưu trong thư mục <code>backend/backups/</code>.</div>
                  </div>
                  <button onClick={loadBackups} disabled={backupsLoading} className={BTN_GHOST}>
                    {backupsLoading ? <><Loader2 size={13} className="animate-spin" /> Đang tải…</> : 'Xem danh sách'}
                  </button>
                </div>
                {backups && (
                  backups.length === 0 ? (
                    <div className="text-[10px] text-white/30">Chưa có bản sao lưu nào.</div>
                  ) : (
                    <div className="space-y-1">
                      {backups.map(b => (
                        <div key={b.file} className="flex items-center gap-2 text-[11px]">
                          <span className="flex-1 min-w-0 truncate text-white/70">{b.file}</span>
                          <span className="shrink-0 text-white/30">{(b.size / 1024 / 1024).toFixed(1)} MB</span>
                          <span className="shrink-0 text-white/25 hidden sm:inline">{new Date(b.created_at).toLocaleString()}</span>
                          <button onClick={() => downloadBackup(b.file)} disabled={downloading === b.file}
                            className="shrink-0 px-2 py-1 rounded-lg text-[10px] bg-white/[0.06] hover:bg-white/[0.12] text-white/70 disabled:opacity-40 transition-colors">
                            {downloading === b.file ? 'Đang tải…' : 'Tải về'}
                          </button>
                        </div>
                      ))}
                    </div>
                  )
                )}
              </div>

              {/* Dọn dữ liệu mồ côi */}
              <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 mb-3 sm:mb-4 md:mb-5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white/85">Dữ liệu mồ côi</div>
                    <div className="text-[10px] text-white/40 mt-0.5 break-words">
                      Dòng còn sót của những vũ trụ đã bị xóa — không hiện ở bất kỳ trang nào nhưng vẫn chiếm chỗ.
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button onClick={scanOrphans} disabled={orphanScanning} className={BTN_GHOST}>
                      {orphanScanning ? <><Loader2 size={13} className="animate-spin" /> Đang quét…</> : 'Quét'}
                    </button>
                    {orphans?.total > 0 && (
                      <button onClick={purgeOrphans} disabled={orphanPurging}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-semibold text-xs min-h-[40px] bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white transition-all">
                        {orphanPurging ? <><Loader2 size={13} className="animate-spin" /> Đang dọn…</> : `Dọn ${orphans.total} dòng`}
                      </button>
                    )}
                  </div>
                </div>
                {orphans && (
                  orphans.total > 0 ? (
                    <div className="text-[10px] text-amber-200/80 space-y-0.5 break-words">
                      <div>Vũ trụ đã xóa còn dữ liệu: {(orphans.orphan_universe_ids || []).join(', ')}</div>
                      {Object.entries(orphans.rows || {})
                        .sort((a, b) => b[1] - a[1])
                        .map(([table, n]) => <div key={table} className="text-white/40">{table}: {n}</div>)}
                      <div className="text-white/30 pt-1">Nên bấm "Sao lưu hệ thống" trước khi dọn.</div>
                    </div>
                  ) : (
                    <div className="text-[10px] text-green-300/70">Sạch — không còn dòng mồ côi nào.</div>
                  )
                )}
              </div>
              <div className="space-y-3">
                {Object.entries(stats.scripts_by_status || {}).map(([status, count]) => (
                  <div key={status} className="flex items-center gap-2 sm:gap-3 md:gap-4">
                    <span className="text-sm text-gray-400 w-28 shrink-0 truncate">{status}</span>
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
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4 md:gap-6 items-start">
            {/* User list */}
            <div className={`${CARD} p-5`}>
              <h3 className="font-semibold text-sm text-white mb-2 sm:mb-4 md:mb-5">Danh sách tài khoản</h3>
              {loading ? (
                <div className="flex justify-center py-8"><Loader2 size={20} className="animate-spin text-violet-400" /></div>
              ) : (
                <div className="space-y-2 sm:space-y-3 md:space-y-4">
                  {users.map((u) => (
                    <div key={u._id || u.id || u.username} className="flex items-center gap-3 p-3 rounded-xl bg-gray-800/50">
                      <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-purple-700 flex items-center justify-center text-xs font-bold text-white shrink-0">
                        {(u.username || u.userName || '?')[0]?.toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-200 truncate">{u.fullName || u.full_name || u.username || u.userName}</p>
                        <p className="text-xs text-gray-500 capitalize truncate">{u.role} · {u.email}</p>
                      </div>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ${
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
                    <input className={INPUT_LG} type={type} placeholder={placeholder}
                      value={newUser[key]}
                      onChange={(e) => setNewUser((p) => ({ ...p, [key]: e.target.value }))} />
                  </div>
                ))}
                <div>
                  <label className={LABEL}>Vai trò</label>
                  <select className={SELECT_LG} value={newUser.role} onChange={(e) => setNewUser((p) => ({ ...p, role: e.target.value }))}>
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



