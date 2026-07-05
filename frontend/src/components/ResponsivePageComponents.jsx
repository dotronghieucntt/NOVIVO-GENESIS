import React from 'react'

/**
 * ResponsivePage Component - Base wrapper for all page layouts
 * Provides consistent responsive structure across the app
 * 
 * Features:
 * - Mobile-first responsive layout
 * - Proper padding/spacing for all screen sizes
 * - Safe area support for notched devices
 * - Responsive sections and grids
 */
export function ResponsivePage({ 
  children, 
  title, 
  subtitle, 
  actions, 
  containerClassName = '',
  contentClassName = ''
}) {
  return (
    <div className={`flex flex-col h-full overflow-y-auto ${contentClassName}`}>
      {/* Header Section */}
      {(title || subtitle || actions) && (
        <div className="flex-shrink-0 border-b border-gray-800 bg-gray-950/50 backdrop-blur-sm">
          <div className="px-4 sm:px-6 md:px-8 py-4 sm:py-6 md:py-8 safe-area-left safe-area-right">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 sm:gap-6">
              <div className="flex-1 min-w-0">
                {title && <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-white truncate">{title}</h1>}
                {subtitle && <p className="text-xs sm:text-sm md:text-base text-gray-400 mt-1 line-clamp-2">{subtitle}</p>}
              </div>
              {actions && (
                <div className="flex flex-wrap gap-2 sm:gap-3 flex-shrink-0">
                  {actions}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Content Area */}
      <div className={`flex-1 overflow-y-auto px-4 sm:px-6 md:px-8 py-4 sm:py-6 md:py-8 safe-area-left safe-area-right ${containerClassName}`}>
        {children}
      </div>
    </div>
  )
}

/**
 * ResponsiveSection Component - For grouping related content
 * Responsive spacing and styling
 */
export function ResponsiveSection({ 
  title, 
  subtitle,
  children, 
  className = '',
  level = 'default'
}) {
  const levels = {
    default: 'bg-gray-900 border border-gray-800',
    elevated: 'bg-gray-950 border border-gray-800 shadow-lg',
    flat: 'bg-transparent',
  }

  return (
    <section className={`rounded-lg sm:rounded-xl md:rounded-2xl p-4 sm:p-6 md:p-8 ${levels[level]} ${className}`}>
      {(title || subtitle) && (
        <div className="mb-4 sm:mb-6 md:mb-8">
          {title && <h2 className="text-lg sm:text-xl md:text-2xl font-semibold text-white">{title}</h2>}
          {subtitle && <p className="text-xs sm:text-sm text-gray-400 mt-1">{subtitle}</p>}
        </div>
      )}
      {children}
    </section>
  )
}

/**
 * ResponsiveGrid Component - Auto-responsive grid layouts
 */
export function ResponsiveGrid({ 
  children, 
  columns = 3, 
  gap = 4,
  className = ''
}) {
  const colsMap = {
    1: 'grid-cols-1',
    2: 'grid-cols-1 sm:grid-cols-2',
    3: 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3',
    4: 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4',
    auto: 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5',
  }

  const gapMap = {
    2: 'gap-2',
    3: 'gap-3',
    4: 'gap-4',
    6: 'gap-6',
  }

  return (
    <div className={`grid ${colsMap[columns]} ${gapMap[gap]} ${className}`}>
      {children}
    </div>
  )
}

/**
 * ResponsiveCard Component - Responsive card/box element
 */
export function ResponsiveCard({ 
  children, 
  className = '', 
  hoverable = false,
  ...props
}) {
  return (
    <div
      className={`
        rounded-lg sm:rounded-xl md:rounded-2xl
        border border-gray-800
        p-3 sm:p-4 md:p-6
        bg-gray-900
        ${hoverable ? 'hover:border-gray-700 hover:shadow-lg transition-all cursor-pointer' : ''}
        ${className}
      `}
      {...props}
    >
      {children}
    </div>
  )
}

/**
 * ResponsiveTable Component - Responsive table wrapper
 * Automatically scrolls on small screens
 */
export function ResponsiveTable({ children, className = '' }) {
  return (
    <div className={`overflow-x-auto -mx-4 sm:-mx-6 md:-mx-8 ${className}`}>
      <table className="w-full text-xs sm:text-sm md:text-base">
        {children}
      </table>
    </div>
  )
}

/**
 * ResponsiveTableCell - Responsive cell padding
 */
export function ResponsiveTableCell({ children, className = '', ...props }) {
  return (
    <td className={`px-3 sm:px-4 md:px-6 py-2 sm:py-3 md:py-4 ${className}`} {...props}>
      {children}
    </td>
  )
}

/**
 * ResponsiveFlex Component - Responsive flex container
 */
export function ResponsiveFlex({ 
  children, 
  direction = 'col', 
  justify = 'start',
  align = 'start',
  gap = 4,
  className = '',
  ...props
}) {
  const directionMap = {
    col: 'flex-col md:flex-row',
    row: 'flex-row',
    wrap: 'flex-wrap',
  }

  const gapMap = {
    2: 'gap-2',
    3: 'gap-3',
    4: 'gap-4',
    6: 'gap-6',
    8: 'gap-8',
  }

  return (
    <div
      className={`flex ${directionMap[direction]} ${gapMap[gap]} justify-${justify} items-${align} ${className}`}
      {...props}
    >
      {children}
    </div>
  )
}

/**
 * ResponsiveModal Component - Responsive modal wrapper
 */
export function ResponsiveModal({ 
  isOpen, 
  onClose, 
  title, 
  children, 
  footer,
  size = 'md'
}) {
  if (!isOpen) return null

  const sizeMap = {
    sm: 'w-full max-w-xs sm:max-w-sm',
    md: 'w-full max-w-sm sm:max-w-md md:max-w-lg',
    lg: 'w-full max-w-md sm:max-w-lg md:max-w-2xl',
    xl: 'w-full max-w-lg sm:max-w-2xl md:max-w-4xl',
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 md:p-8 bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className={`${sizeMap[size]} bg-gray-900 border border-gray-800 rounded-lg sm:rounded-xl md:rounded-2xl shadow-2xl max-h-[90vh] overflow-y-auto`}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        {title && (
          <div className="flex items-center justify-between px-4 sm:px-6 md:px-8 py-3 sm:py-4 border-b border-gray-800 sticky top-0 bg-gray-950">
            <h2 className="text-lg sm:text-xl md:text-2xl font-semibold text-white">{title}</h2>
            <button
              onClick={onClose}
              className="p-1 hover:bg-gray-800 rounded-lg transition-colors"
            >
              ✕
            </button>
          </div>
        )}

        {/* Body */}
        <div className="px-4 sm:px-6 md:px-8 py-4 sm:py-6 md:py-8">
          {children}
        </div>

        {/* Footer */}
        {footer && (
          <div className="px-4 sm:px-6 md:px-8 py-3 sm:py-4 border-t border-gray-800 flex gap-3 justify-end">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}
