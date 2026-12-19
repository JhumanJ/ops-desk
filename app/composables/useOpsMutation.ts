interface MutationOptions {
  showPendingToast?: boolean
  onBusyChange?: (busy: boolean) => void
}

export function useOpsMutation({ showPendingToast = true, onBusyChange }: MutationOptions = {}) {
  const busy = ref(false)
  const error = ref('')
  const toast = useToast()
  if (onBusyChange) {
    watch(busy, onBusyChange, { flush: 'sync' })
    onScopeDispose(() => { if (busy.value) onBusyChange(false) })
  }

  async function run<T>(operation: () => Promise<T>, title?: string) {
    if (busy.value) return undefined
    busy.value = true
    error.value = ''
    let pendingToastId: string | number | undefined
    const timer = showPendingToast ? setTimeout(() => {
      pendingToastId = toast.add({
        title: 'Traitement en cours…', icon: 'i-lucide-loader-circle', color: 'neutral',
        duration: 0, progress: false, close: false, ui: { icon: 'motion-safe:animate-spin' }
      }).id
    }, 350) : undefined
    try {
      const result = await operation()
      if (title) toast.add({ title, color: 'success', icon: 'i-lucide-check' })
      return result
    } catch (reason) {
      error.value = errorText(reason)
      return undefined
    } finally {
      clearTimeout(timer)
      if (pendingToastId !== undefined) toast.remove(pendingToastId)
      busy.value = false
    }
  }

  return { busy, error, run }
}
