<script setup lang="ts">
import type { TabsItem } from '@nuxt/ui'

withDefaults(defineProps<{
  label: string
  items: TabsItem[]
  size?: 'sm' | 'md'
  mobileIcons?: boolean
  navigation?: boolean
}>(), { size: 'sm' })
const view = defineModel<string>({ required: true })
</script>

<template>
  <UTabs v-model="view" :aria-label="label" :items="items" :content="false" :size="navigation ? 'md' : size"
    class="min-w-0 max-w-full" :class="{ 'mb-3 sm:mb-5': navigation }"
    :ui="{
      list: 'max-w-full overflow-x-auto',
      label: mobileIcons ? 'max-sm:sr-only' : undefined,
      trigger: mobileIcons ? 'max-sm:size-8 max-sm:justify-center max-sm:p-0' : [
        'shrink-0 whitespace-nowrap',
        !navigation && size === 'sm' && items.length >= 4 && 'max-[360px]:px-1 min-[360px]:max-sm:px-2',
      ],
      trailingBadge: 'tabular-nums',
    }" />
</template>

<style scoped>
/* After hydration, the active background moves from the pseudo-element to the indicator. */
:deep([data-slot="indicator"]),
:deep([data-slot="trigger"]),
:deep([data-slot="trigger"]::before) {
  border-radius: calc(var(--ui-radius) - var(--spacing));
}
</style>
