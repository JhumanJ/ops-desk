<script setup lang="ts">
defineProps<{ label: string, hint?: string, stretchActions?: boolean }>()
</script>

<template>
  <section :aria-label="label" class="mb-3 min-w-0 space-y-2 sm:space-y-3" :class="{ 'sm:mb-4': $slots.filters }">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <slot />
      <div v-if="$slots.actions" class="flex min-w-0 items-center gap-2" :class="stretchActions ? 'max-sm:w-full sm:flex-wrap' : 'flex-wrap'">
        <slot name="actions" />
      </div>
    </div>
    <slot name="filters" />
    <p v-if="hint" class="px-1 text-xs text-muted">{{ hint }}</p>
  </section>
</template>
