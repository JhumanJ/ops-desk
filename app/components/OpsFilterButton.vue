<script setup lang="ts">
const props = withDefaults(defineProps<{
  count: number
  label?: string
  ariaLabel?: string
  open?: boolean
}>(), { label: 'Filtres' })

const accessibleLabel = computed(() => {
  const label = props.ariaLabel ?? props.label
  return props.count ? `${label} (${props.count} actif${props.count > 1 ? 's' : ''})` : label
})
</script>

<template>
  <UButton type="button" color="neutral" icon="i-lucide-list-filter" :variant="open || count ? 'soft' : 'outline'"
    class="min-w-10 justify-center max-sm:h-10 max-[380px]:px-2" :aria-label="accessibleLabel">
    <span class="max-[380px]:sr-only">{{ label }}</span>
    <UBadge v-if="count" :label="String(count)" size="xs" variant="subtle" aria-hidden="true" />
  </UButton>
</template>
