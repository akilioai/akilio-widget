import { useEffect, useMemo, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import type { EjibuChatMessage } from '../types'

export const MAX_EJIBU_HISTORY_MESSAGES = 60

export function safeJsonParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function useLocalMessages(options: {
  enabled: boolean
  projectKey: string
  locale: string
}): [EjibuChatMessage[], Dispatch<SetStateAction<EjibuChatMessage[]>>, string] {
  const storageKey = useMemo(
    () => `ejibu:${options.projectKey}:${options.locale || 'default'}:messages:v1`,
    [options.projectKey, options.locale]
  )
  const [messages, setMessages] = useState<EjibuChatMessage[]>([])
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    if (!options.enabled || typeof window === 'undefined') {
      setLoaded(true)
      return
    }

    const parsed = safeJsonParse<EjibuChatMessage[]>(window.localStorage.getItem(storageKey), [])
    setMessages(Array.isArray(parsed) ? parsed.slice(-MAX_EJIBU_HISTORY_MESSAGES) : [])
    setLoaded(true)
  }, [options.enabled, storageKey])

  useEffect(() => {
    if (!options.enabled || !loaded || typeof window === 'undefined') return
    window.localStorage.setItem(storageKey, JSON.stringify(messages.slice(-MAX_EJIBU_HISTORY_MESSAGES)))
  }, [messages, options.enabled, storageKey, loaded])

  return [messages, setMessages, storageKey]
}

export function useLocalString(options: {
  enabled: boolean
  key: string
  initialValue?: string
}): [string, Dispatch<SetStateAction<string>>] {
  const [value, setValue] = useState(options.initialValue || '')
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    if (!options.enabled || typeof window === 'undefined') {
      setLoaded(true)
      return
    }
    setValue(window.localStorage.getItem(options.key) || options.initialValue || '')
    setLoaded(true)
  }, [options.enabled, options.initialValue, options.key])

  useEffect(() => {
    if (!options.enabled || !loaded || typeof window === 'undefined') return
    if (value) window.localStorage.setItem(options.key, value)
    else window.localStorage.removeItem(options.key)
  }, [options.enabled, loaded, options.key, value])

  return [value, setValue]
}
