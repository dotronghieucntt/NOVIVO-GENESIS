export function asArray(value) {
  if (Array.isArray(value)) return value
  if (value === null || value === undefined || value === '') return []
  return [value]
}

export function asObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
}

export function asString(value, fallback = '') {
  if (value === null || value === undefined) return fallback
  return String(value)
}

export function asStringArray(value) {
  if (Array.isArray(value)) {
    return value.map(v => String(v ?? '').trim()).filter(Boolean)
  }
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) return []
    try {
      const parsed = JSON.parse(trimmed)
      if (Array.isArray(parsed)) return asStringArray(parsed)
    } catch {
      // Plain comma/newline-separated legacy value.
    }
    return trimmed.split(/[\n,]+/).map(v => v.trim()).filter(Boolean)
  }
  return []
}

export function unwrapList(data, keys = ['items', 'data', 'results', 'universes', 'sops', 'assignments']) {
  if (Array.isArray(data)) return data
  if (!data || typeof data !== 'object') return []
  for (const key of keys) {
    if (Array.isArray(data[key])) return data[key]
  }
  return []
}
