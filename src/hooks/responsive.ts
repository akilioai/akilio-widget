import { useEffect, useState } from 'react'

export const EJIBU_DESKTOP_QUERY = '(min-width: 1280px)'

export function useIsDesktop(query = EJIBU_DESKTOP_QUERY): boolean {
  const [isDesktop, setIsDesktop] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const mediaQuery = window.matchMedia(query)
    const update = () => setIsDesktop(mediaQuery.matches)
    update()
    mediaQuery.addEventListener?.('change', update)
    return () => mediaQuery.removeEventListener?.('change', update)
  }, [query])

  return isDesktop
}
