// Tooltip chuẩn — render qua portal tới document.body với position:fixed.
// Tránh bị clip bởi tổ tiên overflow-hidden/overflow-auto và bị sai hệ quy chiếu
// bởi transform (framer-motion motion.div). Wrapper là <span> → hợp lệ cả trong <p>.
import { useState, useEffect, useCallback, useRef } from 'react'
import { createPortal } from 'react-dom'

export function Tooltip({ text, children, position = 'top', maxWidth = 240, className = '', delay = 0 }) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef(null)
  const [coords, setCoords] = useState({ top: 0, left: 0, width: maxWidth })
  const timerRef = useRef(null)

  const compute = useCallback(() => {
    const el = triggerRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const GAP = 8
    const PAD = 8
    const viewportW = window.innerWidth || maxWidth
    const width = Math.min(maxWidth, Math.max(160, viewportW - PAD * 2))
    let top, left
    if (position === 'top' || position === 'bottom') {
      top = position === 'top' ? r.top - GAP : r.bottom + GAP
      left = r.left + r.width / 2
      left = Math.min(Math.max(left, PAD + width / 2), viewportW - PAD - width / 2)
    } else if (position === 'left') {
      top = r.top + r.height / 2
      left = Math.min(Math.max(r.left - GAP, PAD + width), viewportW - PAD)
    } else {
      top = r.top + r.height / 2
      left = Math.min(Math.max(r.right + GAP, PAD), viewportW - PAD - width)
    }
    setCoords({ top, left, width })
  }, [maxWidth, position])

  const show = useCallback(() => {
    compute()
    if (timerRef.current) clearTimeout(timerRef.current)
    if (delay > 0) timerRef.current = setTimeout(() => setOpen(true), delay)
    else setOpen(true)
  }, [compute, delay])

  const hide = useCallback(() => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null }
    setOpen(false)
  }, [])

  useEffect(() => {
    if (!open) return
    compute()
    const onScroll = () => compute()
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onScroll)
    }
  }, [open, compute])

  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current) }, [])

  if (!text) return children

  const transforms = {
    top:    'translate(-50%, -100%)',
    bottom: 'translate(-50%, 0)',
    left:   'translate(-100%, -50%)',
    right:  'translate(0, -50%)',
  }

  return (
    <>
      <span
        ref={triggerRef}
        className={`inline-flex ${className}`}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
      >
        {children}
      </span>
      {open && createPortal(
        <div
          style={{
            position: 'fixed',
            top: `${coords.top}px`,
            left: `${coords.left}px`,
            width: coords.width,
            maxWidth: coords.width,
            transform: transforms[position],
            zIndex: 9999,
            textAlign: 'center',
          }}
          className='px-2.5 py-1.5 rounded-xl text-[11px] leading-relaxed shadow-2xl pointer-events-none bg-gray-900 text-gray-200 border border-gray-700 whitespace-normal'
        >{text}</div>,
        document.body
      )}
    </>
  )
}

export default Tooltip
