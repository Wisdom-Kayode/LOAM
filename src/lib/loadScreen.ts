import { createElement, lazy, type ComponentType } from 'react'

// React caches a rejected import on its lazy type. Replace just that type
// after the boundary commits, so both retry and later navigation can recover.
const resets = new WeakMap<Error, () => void>()
export function resetFailedImport(error: Error) {
  resets.get(error)?.()
  resets.delete(error)
}

export function retryableLazy<P extends object>(load: () => Promise<{ default: ComponentType<P> }>) {
  const create = (): ComponentType<P> => lazy(async () => {
    try { return await load() }
    catch (error) {
      if (error instanceof Error) resets.set(error, () => { Screen = create() })
      throw error
    }
  }) as ComponentType<P>
  let Screen = create()
  return function RetryableScreen(props: P) {
    return createElement(Screen, props)
  }
}

// Retry only safe module reads, never state-changing or billable requests.
export async function loadScreen<T>(load: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    let timeout: ReturnType<typeof setTimeout> | undefined
    try {
      return await Promise.race([
        load(),
        new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(new Error('Screen loading timed out')), 12000) }),
      ])
    } catch (cause) {
      if (!navigator.onLine || attempt >= 2 || (cause instanceof Error && cause.message === 'Screen loading timed out')) throw Object.assign(new Error('This screen could not load. Check your connection and reload the app.'), { cause })
      await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt))
    } finally { clearTimeout(timeout) }
  }
}
