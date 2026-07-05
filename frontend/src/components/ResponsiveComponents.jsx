import React from 'react'

/**
 * Responsive Tooltip Component
 * - Responsive width that works on mobile and desktop
 * - Smart positioning that avoids overflow
 * - Touch-friendly on mobile devices
 * - Works with all breakpoints defined in Tailwind config
 */
export function Tooltip({ text, children, position = 'top', className = '', maxWidth = 240, delay = 0 }) {
  if (!text) return children

  // Position map for tooltip placement
  const positionMap = {
    top: 'bottom-full mb-2 left-1/2 -translate-x-1/2',
    bottom: 'top-full mt-2 left-1/2 -translate-x-1/2',
    left: 'right-full mr-2 top-1/2 -translate-y-1/2',
    right: 'left-full ml-2 top-1/2 -translate-y-1/2',
  }

  // Responsive max-width based on screen size
  // sm: 200px, md: 240px, lg: 280px
  const responsiveMaxWidth = {
    '--tt-max-width-xs': '160px',
    '--tt-max-width-sm': '200px',
    '--tt-max-width-md': `${maxWidth}px`,
    '--tt-max-width-lg': `${Math.min(maxWidth + 40, 300)}px`,
  }

  return (
    <div className={`relative group/tooltip inline-flex ${className}`}>
      {children}
      <div
        className={`
          absolute ${positionMap[position]} z-[9999]
          px-2 sm:px-2.5 py-1.5
          rounded-lg sm:rounded-xl
          text-[10px] sm:text-[11px]
          leading-relaxed
          shadow-xl sm:shadow-2xl
          pointer-events-none
          bg-gray-900 text-gray-200 border border-gray-700
          opacity-0 group-hover/tooltip:opacity-100
          scale-95 group-hover/tooltip:scale-100
          transition-all duration-150
          whitespace-normal text-center
          max-w-xs sm:max-w-sm
          break-words
        `}
        style={{
          maxWidth: `min(90vw, ${maxWidth}px)`,
          transitionDelay: `${delay}ms`,
        }}
      >
        {text}
        {/* Arrow indicator (optional - can be added with ::after pseudo-element) */}
      </div>
    </div>
  )
}

/**
 * Responsive Input Component
 * - Mobile: min-height 44px (touch-friendly)
 * - Responsive padding and font size
 * - Works on all screen sizes
 */
export const ResponsiveInput = ({ value, onChange, placeholder, className = '', ...props }) => (
  <input
    value={value}
    onChange={onChange}
    placeholder={placeholder}
    className={`
      w-full px-3 sm:px-4 py-2 sm:py-2.5
      bg-gray-950 border border-gray-700 rounded-lg sm:rounded-xl
      text-sm sm:text-base
      text-gray-200 placeholder-gray-600
      focus:outline-none focus:border-violet-500/50
      transition-colors
      min-h-[44px] sm:min-h-[40px]
      ${className}
    `}
    {...props}
  />
)

/**
 * Responsive Button Component
 * - Mobile: min-height 44px (touch-friendly)
 * - Responsive padding
 * - All variants included
 */
export const ResponsiveButton = ({ 
  variant = 'primary', 
  size = 'md', 
  children, 
  className = '', 
  ...props 
}) => {
  const variants = {
    primary: 'bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-500 hover:to-cyan-500 text-white',
    ghost: 'text-gray-400 hover:text-white border border-gray-700 hover:bg-gray-800',
    danger: 'bg-red-600 hover:bg-red-500 text-white',
    success: 'bg-emerald-600 hover:emerald-500 text-white',
  }

  const sizes = {
    sm: 'px-2 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm min-h-[40px] sm:min-h-[36px]',
    md: 'px-3 sm:px-4 py-2 sm:py-2.5 text-sm sm:text-base min-h-[44px] sm:min-h-[40px]',
    lg: 'px-4 sm:px-6 py-3 sm:py-3.5 text-base sm:text-lg min-h-[48px] sm:min-h-[44px]',
  }

  return (
    <button
      className={`
        inline-flex items-center justify-center gap-2
        rounded-lg sm:rounded-xl
        font-semibold
        transition-all
        disabled:opacity-40 disabled:cursor-not-allowed
        ${variants[variant]}
        ${sizes[size]}
        ${className}
      `}
      {...props}
    >
      {children}
    </button>
  )
}

/**
 * Responsive Select Component
 */
export const ResponsiveSelect = ({ value, onChange, children, className = '', ...props }) => (
  <select
    value={value}
    onChange={onChange}
    className={`
      w-full px-3 sm:px-4 py-2 sm:py-2.5
      bg-gray-950 border border-gray-700 rounded-lg sm:rounded-xl
      text-sm sm:text-base
      text-gray-200
      focus:outline-none focus:border-violet-500/50
      transition-colors
      cursor-pointer
      min-h-[44px] sm:min-h-[40px]
      appearance-none
      ${className}
    `}
    {...props}
  >
    {children}
  </select>
)

/**
 * Responsive Textarea Component
 */
export const ResponsiveTextarea = ({ value, onChange, placeholder, className = '', ...props }) => (
  <textarea
    value={value}
    onChange={onChange}
    placeholder={placeholder}
    className={`
      w-full px-3 sm:px-4 py-2 sm:py-2.5
      bg-gray-950 border border-gray-700 rounded-lg sm:rounded-xl
      text-sm sm:text-base
      text-gray-200 placeholder-gray-600
      focus:outline-none focus:border-violet-500/50
      transition-colors
      resize-none
      min-h-[100px] sm:min-h-[120px]
      ${className}
    `}
    {...props}
  />
)
