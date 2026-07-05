import pathlib, re

path = pathlib.Path(r'c:\Users\HIEU\Desktop\NOVIVO GENESIS\frontend\src\pages\LibraryPage.jsx')
src = path.read_text(encoding='utf-8')

# ── 1. Add BTN_GHOST + Tooltip + ConfirmModal after the `cn` helper ─────────
OLD_CN = "function cn(...classes) { return classes.filter(Boolean).join(' ') }"
NEW_CN = r"""function cn(...classes) { return classes.filter(Boolean).join(' ') }

const BTN_GHOST = 'inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-sm text-gray-400 hover:text-white border border-gray-700 hover:bg-gray-800 transition-all disabled:opacity-40'

// ─── Tooltip ──────────────────────────────────────────────────────────────────
function Tooltip({ text, children, position = 'top', maxWidth = 220 }) {
  if (!text) return children
  const posMap = {
    top:    'bottom-full mb-2 left-1/2 -translate-x-1/2',
    bottom: 'top-full mt-2 left-1/2 -translate-x-1/2',
    left:   'right-full mr-2 top-1/2 -translate-y-1/2',
    right:  'left-full ml-2 top-1/2 -translate-y-1/2',
  }
  return (
    <div className="relative group/tt inline-flex">
      {children}
      <div
        className={`absolute ${posMap[position]} z-[9999] px-2.5 py-1.5 rounded-xl text-[11px] leading-relaxed shadow-2xl pointer-events-none bg-gray-900 text-gray-200 border border-gray-700 opacity-0 group-hover/tt:opacity-100 scale-95 group-hover/tt:scale-100 transition-all duration-150`}
        style={{ width: maxWidth, whiteSpace: 'normal', textAlign: 'center' }}
      >{text}</div>
    </div>
  )
}

// ─── ConfirmModal ─────────────────────────────────────────────────────────────
function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = 'Xóa' }) {
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onCancel])
  return (
    <div className='fixed inset-0 z-[9999] flex items-center justify-center p-4'
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
      onClick={onCancel}>
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
        className='bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-sm shadow-2xl'
        onClick={e => e.stopPropagation()}>
        <div className='flex flex-col items-center gap-3 mb-4'>
          <div className='w-10 h-10 rounded-xl flex items-center justify-center bg-red-500/15'>
            <AlertTriangle size={20} className='text-red-400' />
          </div>
          <h3 className='text-sm font-semibold text-white text-center'>{title}</h3>
          <p className='text-xs text-gray-500 text-center leading-relaxed'>{message}</p>
        </div>
        <div className='flex gap-3'>
          <button onClick={onCancel} className={`flex-1 ${BTN_GHOST}`}>Huỷ</button>
          <button onClick={onConfirm} className='flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm bg-red-600 hover:bg-red-500 text-white transition-all'>
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </div>
  )
}"""

assert OLD_CN in src, "cn helper not found"
src = src.replace(OLD_CN, NEW_CN, 1)
print("✓ Added Tooltip + ConfirmModal + BTN_GHOST")

# ── 2. ExtItemRow: add confirmDel state ──────────────────────────────────────
OLD_EXT_STATE = """function ExtItemRow({ item, universeId, onDeleted }) {
  const [deleting, setDeleting] = useState(false)"""
NEW_EXT_STATE = """function ExtItemRow({ item, universeId, onDeleted }) {
  const [deleting, setDeleting] = useState(false)
  const [confirmDel, setConfirmDel] = useState(false)"""
assert OLD_EXT_STATE in src, "ExtItemRow state not found"
src = src.replace(OLD_EXT_STATE, NEW_EXT_STATE, 1)
print("✓ Added confirmDel state to ExtItemRow")

# ── 3. ExtItemRow: replace confirm() in doDelete ─────────────────────────────
OLD_EXT_DEL = """  async function doDelete() {
    if (!confirm('Xóa tài liệu này?')) return
    setDeleting(true)"""
NEW_EXT_DEL = """  async function doDelete() {
    setDeleting(true)"""
assert OLD_EXT_DEL in src, "ExtItemRow confirm not found"
src = src.replace(OLD_EXT_DEL, NEW_EXT_DEL, 1)
print("✓ Removed confirm() from ExtItemRow.doDelete")

# ── 4. ExtItemRow: replace delete button + add ConfirmModal render ───────────
OLD_EXT_BTN = """      <button onClick={doDelete} disabled={deleting} className="shrink-0 text-white/20 hover:text-rose-400 transition-colors mt-0.5">
        {deleting ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
      </button>
    </div>
  )
}"""
NEW_EXT_BTN = """      <Tooltip text="Xóa tài liệu này." position="left">
        <button onClick={() => setConfirmDel(true)} disabled={deleting} className="shrink-0 text-white/20 hover:text-rose-400 transition-colors mt-0.5">
          {deleting ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
        </button>
      </Tooltip>
    </div>
    <AnimatePresence>
      {confirmDel && (
        <ConfirmModal
          title="Xóa tài liệu này?"
          message={`"${item.title}" sẽ bị xóa vĩnh viễn.`}
          onConfirm={doDelete}
          onCancel={() => setConfirmDel(false)}
        />
      )}
    </AnimatePresence>
  )
}"""
assert OLD_EXT_BTN in src, "ExtItemRow delete button not found"
src = src.replace(OLD_EXT_BTN, NEW_EXT_BTN, 1)
print("✓ Wrapped ExtItemRow delete button with Tooltip + ConfirmModal")

# ── 5. IntSectionPanel: add confirmDeleteId state ────────────────────────────
OLD_INT_STATE = """function IntSectionPanel({ universeId, section }) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [formTitle, setFormTitle] = useState('')
  const [formDesc, setFormDesc] = useState('')
  const [saving, setSaving] = useState(false)"""
NEW_INT_STATE = """function IntSectionPanel({ universeId, section }) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [formTitle, setFormTitle] = useState('')
  const [formDesc, setFormDesc] = useState('')
  const [saving, setSaving] = useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)"""
assert OLD_INT_STATE in src, "IntSectionPanel state not found"
src = src.replace(OLD_INT_STATE, NEW_INT_STATE, 1)
print("✓ Added confirmDeleteId state to IntSectionPanel")

# ── 6. IntSectionPanel: replace confirm() in deleteItem ──────────────────────
OLD_INT_DEL = """  async function deleteItem(id) {
    if (!confirm('Xóa mục này?')) return
    try {"""
NEW_INT_DEL = """  async function deleteItem(id) {
    try {"""
assert OLD_INT_DEL in src, "IntSectionPanel confirm not found"
src = src.replace(OLD_INT_DEL, NEW_INT_DEL, 1)
print("✓ Removed confirm() from IntSectionPanel.deleteItem")

# ── 7. IntSectionPanel: replace delete button + add ConfirmModal ─────────────
OLD_INT_BTN = """              {!section.readonly && (
                <button onClick={() => deleteItem(item.id)} className="shrink-0 text-white/20 hover:text-rose-400 transition-colors mt-0.5">
                  <Trash2 size={12} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}"""
NEW_INT_BTN = """              {!section.readonly && (
                <Tooltip text="Xóa mục này." position="left">
                  <button onClick={() => setConfirmDeleteId(item.id)} className="shrink-0 text-white/20 hover:text-rose-400 transition-colors mt-0.5">
                    <Trash2 size={12} />
                  </button>
                </Tooltip>
              )}
            </div>
          ))}
        </div>
      )}
      <AnimatePresence>
        {confirmDeleteId != null && (
          <ConfirmModal
            title="Xóa mục này?"
            message="Mục sẽ bị xóa vĩnh viễn khỏi thư viện."
            onConfirm={() => { deleteItem(confirmDeleteId); setConfirmDeleteId(null) }}
            onCancel={() => setConfirmDeleteId(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}"""
assert OLD_INT_BTN in src, "IntSectionPanel delete button not found"
src = src.replace(OLD_INT_BTN, NEW_INT_BTN, 1)
print("✓ Wrapped IntSectionPanel delete button with Tooltip + ConfirmModal")

# ── Write file ────────────────────────────────────────────────────────────────
path.write_text(src, encoding='utf-8')
lines = src.count('\n') + 1
print(f"LibraryPage done — {lines} lines")
