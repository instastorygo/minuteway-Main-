import { useCallback, useEffect, useState } from 'react'

export interface SiteCartLine {
  product_id: string
  quantity: number
}

function key(slug: string) {
  return `mw_site_cart_${slug}`
}

function read(slug: string): SiteCartLine[] {
  try {
    const raw = localStorage.getItem(key(slug))
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((line) => line?.product_id) : []
  } catch {
    return []
  }
}

function write(slug: string, lines: SiteCartLine[]) {
  localStorage.setItem(key(slug), JSON.stringify(lines))
  window.dispatchEvent(new CustomEvent('mw-site-cart', { detail: { slug } }))
}

export function useSiteCart(slug: string) {
  const [lines, setLines] = useState<SiteCartLine[]>(() => read(slug))

  useEffect(() => {
    setLines(read(slug))
    function onChange(event: Event) {
      const detail = (event as CustomEvent<{ slug?: string }>).detail
      if (!detail?.slug || detail.slug === slug) setLines(read(slug))
    }
    window.addEventListener('mw-site-cart', onChange)
    window.addEventListener('storage', onChange)
    return () => {
      window.removeEventListener('mw-site-cart', onChange)
      window.removeEventListener('storage', onChange)
    }
  }, [slug])

  const add = useCallback((productId: string, quantity = 1) => {
    const current = read(slug)
    const existing = current.find((line) => line.product_id === productId)
    if (existing) existing.quantity += quantity
    else current.push({ product_id: productId, quantity })
    write(slug, current)
  }, [slug])

  const update = useCallback((productId: string, quantity: number) => {
    const current = read(slug)
      .map((line) => (line.product_id === productId ? { ...line, quantity } : line))
      .filter((line) => line.quantity > 0)
    write(slug, current)
  }, [slug])

  const remove = useCallback((productId: string) => {
    write(slug, read(slug).filter((line) => line.product_id !== productId))
  }, [slug])

  const clear = useCallback(() => write(slug, []), [slug])

  return { lines, count: lines.reduce((sum, line) => sum + line.quantity, 0), add, update, remove, clear }
}
