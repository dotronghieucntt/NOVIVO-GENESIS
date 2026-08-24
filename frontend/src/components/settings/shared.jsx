import { useState, useEffect, useCallback } from 'react'
import { Loader2, Save, Info } from 'lucide-react'
import { settingsApi } from '@/lib/api'
import { cn } from '@/lib/utils'
import toast from 'react-hot-toast'

// Shared styles — single source of truth là uiTokens.
// LƯU Ý: 'export ... from' CHỈ tái xuất cho module khác import, nó KHÔNG tạo
// binding trong scope của chính file này. Trước đây file chỉ có dòng re-export,
// nên NumberField và SaveBar dưới đây tham chiếu tới LABEL / INPUT / BTN_PRIMARY
// chưa hề tồn tại và crash ngay khi render — kéo theo tab AI và tab Tự Động Hóa
// của trang Cài đặt (kể cả nút Lưu). Build không bắt được vì cú pháp vẫn hợp lệ.
import { INPUT, LABEL, CARD, BTN_PRIMARY } from '@/lib/uiTokens'
export { INPUT, LABEL, CARD, BTN_PRIMARY }

// Tooltip gọn (dùng trong các tab setting mới)
export function MiniTip({ text, children = <Info size={11} className='text-gray-500 flex-shrink-0 mt-0.5' /> }) {
  if (!text) return children
  return (
    <span className='relative group/tt inline-flex'>
      {children}
      <span className='absolute z-[9999] left-0 top-full mt-1 px-2 py-1 rounded-lg text-[11px] leading-relaxed shadow-2xl pointer-events-none bg-gray-900 text-gray-200 border border-gray-700 opacity-0 group-hover/tt:opacity-100 transition-opacity w-56 whitespace-normal'>
        {text}
      </span>
    </span>
  )
}

// Hook: load toàn bộ settings, theo dõi working copy, trả save()
export function useSettings() {
  const [remote, setRemote] = useState({})
  const [local, setLocal] = useState({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const r = await settingsApi.get()
      setRemote(r.data || {})
      setLocal(r.data || {})
    } catch {
      toast.error('Không tải được cài đặt')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const set = useCallback((key, val) => {
    setLocal(p => ({ ...p, [key]: val }))
  }, [])

  // Chỉ gửi các key thay đổi vs remote, giới hạn trong allowedKeys
  const save = useCallback(async (allowedKeys) => {
    setSaving(true)
    try {
      const payload = {}
      for (const k of allowedKeys) {
        if (String(local[k] ?? '') !== String(remote[k] ?? '')) {
          payload[k] = String(local[k] ?? '')
        }
      }
      if (Object.keys(payload).length === 0) {
        toast('Không có thay đổi nào', { icon: 'ℹ️' })
        return
      }
      await settingsApi.update(payload)
      toast.success('Đã lưu cài đặt!')
      await load()
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Lỗi khi lưu cài đặt')
    } finally {
      setSaving(false)
    }
  }, [local, remote, load])

  return { remote, local, set, save, loading, saving }
}

// Ô nhập số có label + tooltip + đơn vị
export function NumberField({ label, tip, value, onChange, min, max, step = 1, suffix, disabled }) {
  return (
    <div>
      <label className={LABEL + ' flex items-center gap-1'}>
        {label}
        {tip && <MiniTip text={tip} />}
      </label>
      <div className='flex items-center gap-2'>
        <input
          type='number'
          className={INPUT + ' w-32 text-center'}
          value={value ?? ''}
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          onChange={e => onChange(e.target.value)}
        />
        {suffix && <span className='text-sm text-gray-400 flex-shrink-0'>{suffix}</span>}
      </div>
    </div>
  )
}

export function SaveBar({ onSave, saving, disabled, note }) {
  return (
    <div>
      <button onClick={onSave} disabled={disabled || saving} className={BTN_PRIMARY + ' w-full py-3 text-sm'}>
        {saving ? <Loader2 size={16} className='animate-spin' /> : <Save size={16} />}
        Lưu cài đặt
      </button>
      {note && <p className='text-[11px] text-gray-500 text-center mt-2'>{note}</p>}
    </div>
  )
}
