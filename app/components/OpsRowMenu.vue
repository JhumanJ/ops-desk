<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'

withDefaults(defineProps<{
  label: string
  items: DropdownMenuItem[]
  disabled?: boolean
  loading?: boolean
  size?: 'xs' | 'sm' | 'md'
  align?: 'start' | 'end'
  placement?: 'inline' | 'overlay' | 'corner'
  alwaysVisible?: boolean
}>(), { size: 'xs', align: 'end', placement: 'inline' })
</script>

<template>
  <UDropdownMenu :items="items" :modal="false" :content="{ align }" :disabled="disabled || loading">
    <UButton type="button" icon="i-lucide-ellipsis" color="neutral" variant="ghost" :size="size"
      :aria-label="label" :disabled="disabled" :loading="loading" :aria-busy="loading || undefined"
      class="shrink-0" :class="{
        'ops-row-menu': !alwaysVisible,
        'size-10 justify-center': size === 'md',
        'relative z-10': placement === 'overlay',
        'absolute -top-0.5 end-0': placement === 'corner',
      }" />
  </UDropdownMenu>
</template>

<style scoped>
@media (hover: hover) and (pointer: fine) {
  :where(li, tr, article, header):not(:hover, :focus-within) .ops-row-menu:not([aria-expanded='true'], [aria-busy='true']) {
    opacity: 0;
  }
}
</style>
