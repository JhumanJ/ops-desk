<script setup lang="ts">
withDefaults(defineProps<{
  label: string
  hasMore?: boolean
  pages?: number
  disabled?: boolean
  variant?: 'inline' | 'standalone' | 'footer'
}>(), { variant: 'inline' })

const page = defineModel<number>('page', { required: true })
</script>

<template>
  <nav v-if="page > 1 || hasMore" :aria-label="label" class="@container flex w-full items-center justify-between gap-2"
    :class="{ 'mt-4': variant === 'standalone', 'border-t border-default p-3 sm:p-4': variant === 'footer' }">
    <UTheme :props="{ button: { color: 'neutral', variant: 'outline', size: variant === 'standalone' ? 'md' : 'sm' } }"
      :ui="{ button: { base: 'max-sm:h-10 @max-[22rem]:size-10 @max-[22rem]:justify-center', label: '@max-[22rem]:sr-only' } }">
      <UButton label="Précédent" icon="i-lucide-arrow-left" :disabled="page <= 1 || disabled" @click="page--" />
      <span class="text-xs tabular-nums text-muted" role="status">Page {{ page }}<template v-if="pages"> sur {{ pages }}</template></span>
      <UButton label="Suivant" trailing-icon="i-lucide-arrow-right" :disabled="!hasMore || disabled" @click="page++" />
    </UTheme>
  </nav>
</template>
