<script setup lang="ts">
const emptyStyles = {
  inline: 'text-sm',
  padded: 'p-3 text-sm sm:p-4',
  column: 'rounded-md border border-dashed border-default px-3 py-3 text-center text-xs',
}

defineProps<{
  pending?: boolean
  error?: unknown
  empty?: string
  title?: string
  icon?: string
  emptyVariant?: keyof typeof emptyStyles
}>()
defineEmits<{ retry: [] }>()
</script>

<template>
  <div v-if="pending" class="sheet space-y-2 p-3 sm:space-y-3 sm:p-5">
    <p class="flex items-center gap-2 text-sm font-medium text-muted" role="status">
      <UIcon name="i-lucide-loader-circle" class="size-4 motion-safe:animate-spin" aria-hidden="true" />
      Chargement…
    </p>
    <div class="space-y-2 sm:space-y-3" aria-hidden="true">
      <USkeleton class="h-8 w-full sm:h-12" />
      <USkeleton class="h-8 w-full sm:h-12" />
    </div>
  </div>
  <UAlert v-else-if="error" color="error" variant="subtle" icon="i-lucide-circle-alert" :title="errorText(error)"
    :actions="[{ label: 'Réessayer', variant: 'outline', color: 'error', onClick: () => $emit('retry') }]" />
  <p v-else-if="empty && emptyVariant" class="ops-list-empty text-muted" :class="emptyStyles[emptyVariant]">{{ empty }}</p>
  <div v-else-if="empty" class="ops-list-empty sheet flex items-center gap-3 p-3 sm:min-h-46 sm:flex-col sm:justify-center sm:px-5 sm:py-9 sm:text-center">
    <span class="grid size-8 shrink-0 place-items-center rounded-lg border border-default bg-elevated text-muted sm:size-11">
      <UIcon :name="icon || 'i-lucide-inbox'" class="size-4 sm:size-5" aria-hidden="true" />
    </span>
    <div class="min-w-0 space-y-0.5 sm:max-w-xs sm:space-y-1">
      <p v-if="title" class="font-medium text-highlighted">{{ title }}</p>
      <p class="text-sm text-muted">{{ empty }}</p>
    </div>
  </div>
  <slot v-else />
</template>
