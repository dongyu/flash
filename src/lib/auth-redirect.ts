const INTERNAL_ORIGIN = 'https://flash.local'

function hasControlCharacter(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)
    if (code <= 0x1f || code === 0x7f) {
      return true
    }
  }
  return false
}

export function resolveSafeRedirect(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0) {
    return '/'
  }

  if (value !== value.trim() || hasControlCharacter(value)) {
    return '/'
  }

  if (
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\')
  ) {
    return '/'
  }

  try {
    const parsed = new URL(value, INTERNAL_ORIGIN)
    if (
      parsed.origin !== INTERNAL_ORIGIN ||
      !parsed.pathname.startsWith('/') ||
      parsed.pathname.startsWith('//')
    ) {
      return '/'
    }
  } catch {
    return '/'
  }

  return value
}
