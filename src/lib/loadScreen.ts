// Retry only safe module reads, never state-changing or billable requests.
export async function loadScreen<T>(load: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    let timeout: ReturnType<typeof setTimeout> | undefined
    try {
      return await Promise.race([
        load(),
        new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(new Error('Screen loading timed out')), 12000) }),
      ])
    } catch {
      if (!navigator.onLine || attempt >= 2) throw new Error('This screen could not load. Check your connection and reload the app.')
      await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt))
    } finally { clearTimeout(timeout) }
  }
}
