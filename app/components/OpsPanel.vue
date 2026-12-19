<script setup lang="ts">
withDefaults(defineProps<{
  title?: string
  level?: 2 | 3 | 4
  description?: string
  variant?: 'default' | 'flush' | 'chart'
}>(), { level: 2, variant: 'default' })
const headingId = useId()
</script>

<template>
  <section class="sheet" :aria-labelledby="title && !$attrs['aria-label'] ? headingId : undefined"
    :class="{ 'space-y-2 p-3 sm:space-y-3 sm:p-4': variant === 'chart' }">
    <div v-if="title || $slots.header" :class="{ 'border-b border-default p-3 sm:p-4': variant !== 'chart' }">
      <slot name="header">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="min-w-0">
            <component :is="'h' + level" :id="headingId" class="font-semibold text-highlighted">{{ title }}</component>
            <p v-if="description || $slots.description" class="mt-1 text-xs text-muted">
              <slot name="description">{{ description }}</slot>
            </p>
          </div>
          <div v-if="$slots.actions" class="flex min-w-0 flex-wrap items-center gap-2">
            <slot name="actions" />
          </div>
        </div>
      </slot>
    </div>
    <div v-if="variant === 'default'" class="p-3 sm:p-4"><slot /></div>
    <slot v-else />
  </section>
</template>
