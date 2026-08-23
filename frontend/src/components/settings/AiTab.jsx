import { motion } from 'framer-motion'
import { Bot, Brain, Sparkles } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { useSettings, NumberField, SaveBar, CARD, LABEL } from './shared'

const AI_KEYS = [
  'gemini_temperature', 'gemini_thinking_budget',
  'claude_temperature', 'claude_max_tokens',
  'max_duplication_rate', 'default_topics_per_day', 'history_days',
]

export default function AiTab() {
  const { user } = useAuth()
  const isAdmin = ['admin', 'superadmin', 'manager'].includes(user?.role)
  const { local, set, save, loading, saving } = useSettings()

  if (loading) return null

  const num = (k) => parseFloat(local[k]) || 0

  return (
    <div className='flex-1 overflow-y-auto p-6 max-w-md sm:max-w-lg md:max-w-2xl lg:max-w-3xl w-full mx-auto'>
      <div className='space-y-3 md:space-y-4'>

        {/* Gemini generation */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={CARD}>
          <div className='flex items-center gap-2 mb-4'>
            <Bot size={18} className='text-violet-400' />
            <h2 className='font-semibold text-white'>Google Gemini — Sinh nội dung</h2>
          </div>
          <div className='grid grid-cols-1 sm:grid-cols-2 gap-4'>
            <NumberField
              label='Temperature'
              tip='Độ sáng tạo: thấp = ổn định/chính xác, cao = đa dạng/đột phá. Mặc định 0.8.'
              value={local.gemini_temperature ?? '0.8'}
              onChange={v => set('gemini_temperature', v)}
              min={0} max={2} step={0.1}
              disabled={!isAdmin}
            />
            <NumberField
              label='Thinking Budget'
              tip='Token suy nghĩ cho dòng 2.5/3.x. Cao = chất lượng tốt nhưng chậm & tốn tiền. Mặc định 2048.'
              value={local.gemini_thinking_budget ?? '2048'}
              onChange={v => set('gemini_thinking_budget', v)}
              min={0} max={32768} step={256}
              suffix='token'
              disabled={!isAdmin}
            />
          </div>
        </motion.div>

        {/* Claude generation */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={CARD}>
          <div className='flex items-center gap-2 mb-4'>
            <Brain size={18} className='text-cyan-400' />
            <h2 className='font-semibold text-white'>Claude (Anthropic) — Sinh nội dung</h2>
          </div>
          <div className='grid grid-cols-1 sm:grid-cols-2 gap-4'>
            <NumberField
              label='Temperature'
              tip='Mặc định 0.5 — Claude thường dùng temp thấp hơn Gemini để kiểm soát hơn.'
              value={local.claude_temperature ?? '0.5'}
              onChange={v => set('claude_temperature', v)}
              min={0} max={2} step={0.1}
              disabled={!isAdmin}
            />
            <NumberField
              label='Max Tokens'
              tip='Giới hạn độ dài output mỗi lần gọi. Cao = trả lời dài hơn nhưng tốn tiền. Mặc định 4096.'
              value={local.claude_max_tokens ?? '4096'}
              onChange={v => set('claude_max_tokens', v)}
              min={256} max={32768} step={256}
              suffix='token'
              disabled={!isAdmin}
            />
          </div>
        </motion.div>

        {/* Content quality knobs */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={CARD}>
          <div className='flex items-center gap-2 mb-4'>
            <Sparkles size={18} className='text-amber-400' />
            <h2 className='font-semibold text-white'>Chất lượng nội dung</h2>
          </div>
          <div className='grid grid-cols-1 sm:grid-cols-3 gap-4'>
            <NumberField
              label='Trùng lặp tối đa'
              tip='Tỷ lệ trùng ý tưởng cho phép khi sinh chủ đề mới. 15% = 0.15.'
              value={num('max_duplication_rate') * 100}
              onChange={v => set('max_duplication_rate', (parseFloat(v) / 100).toString())}
              min={0} max={100} step={5}
              suffix='%'
              disabled={!isAdmin}
            />
            <NumberField
              label='Chủ đề / ngày'
              tip='Số chủ đề mặc định mỗi ngày khi generate.'
              value={local.default_topics_per_day ?? '3'}
              onChange={v => set('default_topics_per_day', v)}
              min={1} max={20} step={1}
              disabled={!isAdmin}
            />
            <NumberField
              label='Lưu lịch sử'
              tip='Số ngày giữ lịch sử chủ đề/kịch bản trước khi ẩn.'
              value={local.history_days ?? '30'}
              onChange={v => set('history_days', v)}
              min={7} max={365} step={1}
              suffix='ngày'
              disabled={!isAdmin}
            />
          </div>
        </motion.div>

        {isAdmin && (
          <SaveBar onSave={() => save(AI_KEYS)} saving={saving} note='Áp dụng ngay cho các lần sinh nội dung tiếp theo.' />
        )}
      </div>
    </div>
  )
}
