const editable = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="combobox"]'
const overlay = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]'
const submitScope = 'form, [data-shortcut-scope]'

export default defineNuxtPlugin((app) => {
  const singleKeys = useState('ops-single-key-shortcuts', () => true)

  onNuxtReady(() => {
    try {
      singleKeys.value = localStorage.getItem('ops-desk-single-key-shortcuts') !== 'off'
      const stop = watch(singleKeys, (enabled) => {
        localStorage.setItem('ops-desk-single-key-shortcuts', enabled ? 'on' : 'off')
      })
      app.vueApp.onUnmount(stop)
    } catch {
      // The switch still works for the current page when browser storage is unavailable.
    }
  })

  function onKeydown(event: Event) {
    // A synthetic keydown can be a plain Event, including during autofill.
    if (!(event instanceof KeyboardEvent) || typeof event.key !== 'string') return
    if (event.defaultPrevented || event.isComposing || event.repeat || !(event.target instanceof HTMLElement)) return
    const origin = event.target
    const submit = event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey
    const modalOpen = () => document.querySelector('[aria-modal="true"], [role="dialog"][data-state="open"]')
    let action: HTMLElement | undefined

    if (submit) {
      if (origin.closest('[role="menu"], [role="listbox"], [aria-expanded="true"][role="combobox"]')) return
      const scope = origin.closest(submitScope)
      if (!scope) return
      action = Array.from(scope.querySelectorAll<HTMLElement>('[data-ops-shortcut="Enter"]'))
        .find(item => item.closest(submitScope) === scope)
    } else {
      if (origin.closest(`${editable}, ${overlay}`) || modalOpen()) return
      if (event.altKey || event.ctrlKey || event.metaKey) return
      if (typeof event.getModifierState === 'function' && event.getModifierState('AltGraph')) return
      const arrow = event.key === 'ArrowLeft' || event.key === 'ArrowRight'
      if (!arrow && (!singleKeys.value || event.key.length !== 1)) return
      const key = arrow ? event.key : event.key.toUpperCase()
      const board = arrow ? origin.closest('[data-shortcut-arrows]')?.id ?? origin.getAttribute('aria-controls') : undefined
      if (arrow && !board) return
      action = Array.from(document.querySelectorAll<HTMLElement>('[data-ops-shortcut]'))
        .find(item => item.dataset.opsShortcut === key && item.getClientRects().length > 0
          && (!arrow || item.getAttribute('aria-controls') === board))
    }

    if (!action || action.matches(':disabled, [aria-disabled="true"]') || action.closest('[inert], [aria-hidden="true"]')) return
    event.preventDefault()
    if (action instanceof HTMLInputElement) action.focus()
    else if (action.dispatchEvent(new Event('ops-shortcut', { cancelable: true }))) action.click()
  }

  window.addEventListener('keydown', onKeydown)
  app.vueApp.onUnmount(() => window.removeEventListener('keydown', onKeydown))
})
