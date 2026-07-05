import React from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { EjibuWidget } from './EjibuWidget'
import type { EjibuMode, EjibuThemeConfig, EjibuWidgetProps } from './types'
import driverCss from 'driver.js/dist/driver.css?inline'
import widgetCss from './styles.css?inline'

type Nullable<T> = T | null | undefined

export interface EjibuVanillaOptions extends Omit<EjibuWidgetProps, 'pageContext'> {
  target?: string | HTMLElement
  pageContext?: EjibuWidgetProps['pageContext']
}

export interface EjibuVanillaInstance {
  id: string
  element: HTMLElement
  root: Root
  destroy: () => void
}

export interface EjibuVanillaApi {
  mount: (options: EjibuVanillaOptions) => EjibuVanillaInstance
  init: (options: EjibuVanillaOptions) => EjibuVanillaInstance
  destroy: (id: string) => void
  destroyAll: () => void
}

declare global {
  interface Window {
    Ejibu?: EjibuVanillaApi
  }
}

const STYLE_ID = 'ejibu-widget-runtime-styles'
const instances = new Map<string, EjibuVanillaInstance>()

function createId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return `ejibu-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function injectStyles() {
  if (typeof document === 'undefined') return
  if (document.getElementById(STYLE_ID)) return

  const style = document.createElement('style')
  style.id = STYLE_ID
  style.setAttribute('data-ejibu', 'true')
  style.textContent = `${driverCss}\n${widgetCss}`
  document.head.appendChild(style)
}

function resolveTarget(target?: string | HTMLElement): HTMLElement {
  if (target instanceof HTMLElement) return target

  if (typeof target === 'string') {
    const existing = document.querySelector<HTMLElement>(target)
    if (!existing) throw new Error(`eJibu target not found: ${target}`)
    return existing
  }

  const element = document.createElement('div')
  element.setAttribute('data-ejibu-root', 'true')
  document.body.appendChild(element)
  return element
}

function parseBoolean(value: Nullable<string>, defaultValue = false): boolean {
  if (value == null || value === '') return defaultValue
  return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase())
}

function parseTheme(value: Nullable<string>): EjibuThemeConfig | undefined {
  if (!value) return undefined

  try {
    return JSON.parse(value) as EjibuThemeConfig
  } catch {
    return undefined
  }
}

function parseScriptOptions(script: HTMLScriptElement): EjibuVanillaOptions {
  const dataset = script.dataset
  const apiBaseUrl = dataset.apiBaseUrl || dataset.apiUrl
  const projectKey = dataset.projectKey

  if (!apiBaseUrl) {
    throw new Error('Missing data-api-base-url on eJibu script tag')
  }

  if (!projectKey) {
    throw new Error('Missing data-project-key on eJibu script tag')
  }

  return {
    apiBaseUrl,
    projectKey,
    locale: dataset.locale || document.documentElement.lang || 'en',
    mode: (dataset.mode as EjibuMode | undefined) || 'hybrid',
    defaultOpen: parseBoolean(dataset.defaultOpen),
    persistOpenState: parseBoolean(dataset.persistOpenState, true),
    enableTour: parseBoolean(dataset.enableTour, true),
    enableLocalHistory: parseBoolean(dataset.enableLocalHistory, true),
    enableServerHistorySync: parseBoolean(dataset.enableServerHistorySync, true),
    anonymousId: dataset.anonymousId,
    externalUserId: dataset.externalUserId,
    channel: dataset.channel || 'website',
    audience: dataset.audience || 'visitor',
    productArea: dataset.productArea,
    theme: parseTheme(dataset.theme),
    pageContext: () => ({
      url: window.location.href,
      title: document.title,
      channel: dataset.channel || 'website',
      audience: dataset.audience || 'visitor',
      productArea: dataset.productArea,
    }),
  }
}

function mount(options: EjibuVanillaOptions): EjibuVanillaInstance {
  if (typeof document === 'undefined') {
    throw new Error('eJibu can only be mounted in a browser environment')
  }

  injectStyles()

  const element = resolveTarget(options.target)
  const id = element.id || createId()
  if (!element.id) element.id = id

  const root = createRoot(element)
  const { target: _target, ...props } = options

  root.render(<EjibuWidget {...props} />)

  const instance: EjibuVanillaInstance = {
    id,
    element,
    root,
    destroy: () => {
      root.unmount()
      instances.delete(id)
      if (element.getAttribute('data-ejibu-root') === 'true') {
        element.remove()
      }
    },
  }

  instances.set(id, instance)
  return instance
}

function destroy(id: string) {
  instances.get(id)?.destroy()
}

function destroyAll() {
  for (const instance of Array.from(instances.values())) {
    instance.destroy()
  }
}

const api: EjibuVanillaApi = {
  mount,
  init: mount,
  destroy,
  destroyAll,
}

if (typeof window !== 'undefined') {
  window.Ejibu = api

  const autoMount = () => {
    const script = document.currentScript as HTMLScriptElement | null
    const candidate = script || document.querySelector<HTMLScriptElement>('script[data-ejibu-widget]')
    if (!candidate) return
    if (candidate.dataset.autoInit === 'false') return

    try {
      mount(parseScriptOptions(candidate))
    } catch (error) {
      console.error('[eJibu] Widget initialization failed:', error)
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', autoMount, { once: true })
  } else {
    autoMount()
  }
}

export { mount, destroy, destroyAll }
export default api
