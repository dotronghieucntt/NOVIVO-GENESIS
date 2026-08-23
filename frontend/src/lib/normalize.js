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

const CP1252_REVERSE = {
  0x20AC: 0x80,
  0x201A: 0x82,
  0x0192: 0x83,
  0x201E: 0x84,
  0x2026: 0x85,
  0x2020: 0x86,
  0x2021: 0x87,
  0x02C6: 0x88,
  0x2030: 0x89,
  0x0160: 0x8A,
  0x2039: 0x8B,
  0x0152: 0x8C,
  0x017D: 0x8E,
  0x2018: 0x91,
  0x2019: 0x92,
  0x201C: 0x93,
  0x201D: 0x94,
  0x2022: 0x95,
  0x2013: 0x96,
  0x2014: 0x97,
  0x02DC: 0x98,
  0x2122: 0x99,
  0x0161: 0x9A,
  0x203A: 0x9B,
  0x0153: 0x9C,
  0x017E: 0x9E,
  0x0178: 0x9F,
}

function cp1252Bytes(text) {
  const bytes = []
  for (const char of text) {
    const code = char.codePointAt(0)
    if (code <= 0xFF) {
      bytes.push(code)
    } else if (CP1252_REVERSE[code] != null) {
      bytes.push(CP1252_REVERSE[code])
    } else {
      return null
    }
  }
  return new Uint8Array(bytes)
}

function mojibakeScore(text) {
  const markers = ['Ã', 'Ä', 'Â', 'Å', 'Æ', 'Ð', 'ð', 'áº', 'á»', 'â€']
  return markers.reduce((sum, marker) => sum + text.split(marker).length - 1, 0)
    + Array.from(text).filter(char => {
      const code = char.codePointAt(0)
      return code >= 0x80 && code <= 0x9F
    }).length
}

export function repairMojibake(value) {
  if (typeof value !== 'string' || !value) return value
  let current = value
  for (let i = 0; i < 3; i += 1) {
    const bytes = cp1252Bytes(current)
    if (!bytes) break
    let decoded
    try {
      decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    } catch {
      break
    }
    if (decoded === current) break
    if (mojibakeScore(decoded) > mojibakeScore(current)) break
    current = decoded
  }
  return current
}

export function normalizeTextDeep(value) {
  if (typeof value === 'string') return repairMojibake(value)
  if (Array.isArray(value)) return value.map(normalizeTextDeep)
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, normalizeTextDeep(item)]),
    )
  }
  return value
}

export function unwrapList(data, keys = ['items', 'data', 'results', 'universes', 'sops', 'assignments']) {
  if (Array.isArray(data)) return data
  if (!data || typeof data !== 'object') return []
  for (const key of keys) {
    if (Array.isArray(data[key])) return data[key]
  }
  return []
}
