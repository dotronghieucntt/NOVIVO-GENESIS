import { motion } from 'framer-motion'
import { Clock, Database, Rocket } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { useSettings, NumberField, SaveBar, CARD } from './shared'

const AUTO_KEYS = [
  'ext_library_crawl_hours', 'checkin_overdue_days',
  'review_startup_delay_sec', 'trend_startup_delay_sec', 'ext_library_startup_delay_sec',
]

export default function AutomationTab() {
  const { user } = useAuth()
  const isAdmin = ['admin', 'superadmin', 'manager'].includes(user?.role)
  const { local, set, save, loading, saving } = useSettings()

  if (loading) return null

  return (
    <div className='flex-1 overflow-y-auto p-6 max-w-md sm:max-w-lg md:max-w-2xl lg:max-w-3xl w-full mx-auto'>
      <div className='space-y-3 md:space-y-4'>

        {/* Chu kỳ chạy lặp */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={CARD}>
          <div className='flex items-center gap-2 mb-4'>
            <Clock size={18} className='text-violet-400' />
            <h2 className='font-semibold text-white'>Chu kỳ chạy lặp</h2>
          </div>
          <div className='grid grid-cols-1 sm:grid-cols-2 gap-4'>
            <NumberField
              label='Crawl thư viện thực tế'
              tip='Bộ crawler tự động quét KHO TƯ LIỆU THỰC TẾ cho các vũ trụ active mỗi X giờ. Áp dụng từ chu kỳ tiếp theo.'
              value={local.ext_library_crawl_hours ?? '6'}
              onChange={v => set('ext_library_crawl_hours', v)}
              min={1} max={168} step={1}
              suffix='giờ/lần'
              disabled={!isAdmin}
            />
            <NumberField
              label='Hết hạn check-in'
              tip='Check-in học tập quá hạn sau X ngày sẽ tự chuyển sang "expired". Quy tắc học tập cốt lõi.'
              value={local.checkin_overdue_days ?? '14'}
              onChange={v => set('checkin_overdue_days', v)}
              min={1} max={90} step={1}
              suffix='ngày'
              disabled={!isAdmin}
            />
          </div>
        </motion.div>

        {/* Độ trễ khởi động */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={CARD}>
          <div className='flex items-center gap-2 mb-2'>
            <Rocket size={18} className='text-amber-400' />
            <h2 className='font-semibold text-white'>Độ trễ khởi động</h2>
          </div>
          <p className='text-[11px] text-gray-500 mb-4 flex items-center gap-1'>
            ⚠ Các giá trị này chỉ áp dụng khi <strong className='text-gray-400'>restart server</strong> — không có hiệu lực tức thì.
          </p>
          <div className='grid grid-cols-1 sm:grid-cols-3 gap-4'>
            <NumberField
              label='AI Review'
              tip='Chờ X giây sau khi server lên trước khi chạy AI Code Review lần đầu.'
              value={local.review_startup_delay_sec ?? '60'}
              onChange={v => set('review_startup_delay_sec', v)}
              min={0} max={600} step={10}
              suffix='giây'
              disabled={!isAdmin}
            />
            <NumberField
              label='Trend Monitor'
              tip='Chờ X giây trước khi Trend Spotter (Phòng Ban AI) chạy lần đầu.'
              value={local.trend_startup_delay_sec ?? '120'}
              onChange={v => set('trend_startup_delay_sec', v)}
              min={0} max={600} step={10}
              suffix='giây'
              disabled={!isAdmin}
            />
            <NumberField
              label='Ext-Library Crawler'
              tip='Chờ X giây trước khi crawler thư viện thực tế chạy lần đầu.'
              value={local.ext_library_startup_delay_sec ?? '180'}
              onChange={v => set('ext_library_startup_delay_sec', v)}
              min={0} max={600} step={10}
              suffix='giây'
              disabled={!isAdmin}
            />
          </div>
        </motion.div>

        {/* Ghi chú tổng */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={CARD}>
          <div className='flex items-start gap-3'>
            <Database size={16} className='text-cyan-400 flex-shrink-0 mt-0.5' />
            <div className='text-[12px] text-gray-400 leading-relaxed space-y-1'>
              <p>• <strong className='text-gray-300'>Chu kỳ chạy lặp</strong> (crawl, check-in): áp dụng từ chu kỳ tiếp theo, không cần restart.</p>
              <p>• <strong className='text-gray-300'>Độ trễ khởi động</strong>: chỉ áp dụng khi restart server.</p>
              <p>• <strong className='text-gray-300'>Review cycle</strong> &amp; <strong className='text-gray-300'>Trend cycle</strong>: chỉnh ở tab API (mục AI Code Review / AI Department).</p>
            </div>
          </div>
        </motion.div>

        {isAdmin && (
          <SaveBar onSave={() => save(AUTO_KEYS)} saving={saving} />
        )}
      </div>
    </div>
  )
}
