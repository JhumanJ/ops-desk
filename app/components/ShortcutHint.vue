<script setup lang="ts">
const props = withDefaults(defineProps<{ shortcut?: string, text?: string, modifier?: boolean }>(), { shortcut: '' })
const singleKeys = useState('ops-single-key-shortcuts', () => true)
const submit = computed(() => props.shortcut === 'Enter')
const active = computed(() => singleKeys.value || props.modifier || submit.value || props.shortcut.startsWith('Arrow'))
const kbds = computed(() => {
  if (!active.value) return undefined
  if (submit.value) return ['meta', 'enter']
  if (props.modifier) return ['meta', props.shortcut]
  return [props.shortcut.startsWith('Arrow') ? props.shortcut.toLowerCase() : props.shortcut]
})
const ariaShortcut = computed(() => active.value ? submit.value ? 'Control+Enter Meta+Enter' : props.modifier ? `Control+${props.shortcut} Meta+${props.shortcut}` : props.shortcut : undefined)
</script>

<template>
  <slot v-if="!shortcut" />
  <UTooltip v-else :text="text" :kbds="kbds" :ui="{ kbds: 'inline-flex' }"
    :content="shortcut === '/' ? { side: 'top' } : undefined"
    :aria-keyshortcuts="ariaShortcut" :data-ops-shortcut="active && !modifier ? shortcut : undefined">
    <slot />
  </UTooltip>
</template>
