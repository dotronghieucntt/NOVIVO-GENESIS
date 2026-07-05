/**
 * uiTokens — Shared UI style tokens (single source of truth).
 *
 * Migrate pages từ local `const INPUT = ...` sang import từ đây.
 * Nguyen tắc:
 *  - INPUT/TEXTAREA/SELECT giữ dạng COMPACT (không min-h) vì nhiều trang
 *    dùng `${INPUT} text-xs py-1.5` / `h-6` cho input nhỏ. Dùng INPUT_LG cho form chính.
 *  - BTN_PRIMARY có min-h-[44px] (touch target) — cân với BTN_GHOST.
 *  - Biến thể màu: BTN_PRIMARY (violet/cyan mặc định), _ORANGE, _EMERALD, BTN_AMBER.
 */
export { cn } from '@/lib/utils'

// ─── Inputs (compact — dense forms, table rows, inline editors) ───────────────
export const INPUT = 'w-full px-3 py-2 bg-gray-950 border border-gray-700 rounded-xl text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-violet-500/50 transition-colors disabled:opacity-50'

// Inputs (large — primary full-width forms, 44px touch target)
export const INPUT_LG = `${INPUT} min-h-[44px]`

export const TEXTAREA = `${INPUT} resize-none`
export const TEXTAREA_LG = `${TEXTAREA} min-h-[44px]`

export const SELECT = `${INPUT} cursor-pointer`
export const SELECT_LG = `${SELECT} min-h-[44px]`

// ─── Labels & cards ───────────────────────────────────────────────────────────
export const LABEL = 'block text-xs font-medium text-gray-400 mb-1.5'
export const CARD = 'bg-gray-900 rounded-2xl border border-gray-800 p-5'

// ─── Buttons ──────────────────────────────────────────────────────────────────
// Primary (violet→cyan) — default. min-h-[44px] touch target.
export const BTN_PRIMARY = 'inline-flex items-center justify-center gap-2 sm:gap-3 md:gap-4 px-4 py-2 rounded-xl font-semibold text-sm min-h-[44px] bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-500 hover:to-cyan-500 text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed'

// Color variants — pages with intentional accent colors
export const BTN_PRIMARY_ORANGE = 'inline-flex items-center justify-center gap-2 sm:gap-3 md:gap-4 px-4 py-2 rounded-xl font-semibold text-sm min-h-[44px] bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-500 hover:to-amber-400 text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed'

export const BTN_PRIMARY_EMERALD = 'inline-flex items-center justify-center gap-2 sm:gap-3 md:gap-4 px-4 py-2 rounded-xl font-semibold text-sm min-h-[44px] bg-gradient-to-r from-emerald-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed'

export const BTN_AMBER = 'inline-flex items-center justify-center gap-2 sm:gap-3 md:gap-4 px-4 py-2 rounded-xl font-semibold text-sm min-h-[44px] bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed'

export const BTN_GHOST = 'inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-sm min-h-[44px] text-gray-400 hover:text-white border border-gray-700 hover:bg-gray-800 transition-all disabled:opacity-40'

export const ICON_BTN = 'p-1.5 rounded-lg text-gray-500 hover:text-white hover:bg-gray-800 transition-colors disabled:opacity-40'
