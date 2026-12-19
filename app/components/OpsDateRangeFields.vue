<script setup lang="ts">
defineProps<{ min?: string, max?: string, size?: 'sm' | 'md' }>()
const from = defineModel<string>('from')
const to = defineModel<string>('to')
</script>

<template>
  <UTheme :ui="{ input: { root: 'w-full min-w-0', base: 'min-w-0 max-sm:h-10 max-sm:px-1.5' }, formField: { root: 'min-w-0' } }">
    <UFormField label="From" :size="size">
      <UInput v-model="from" type="date" :min="min" :max="max" />
    </UFormField>
    <UFormField label="To" :size="size">
      <UInput v-model="to" type="date" :min="min" :max="max" />
    </UFormField>
  </UTheme>
</template>
