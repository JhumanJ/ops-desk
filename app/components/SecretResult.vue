<script setup lang="ts">
const props = defineProps<{ label: string, value: string }>()
defineEmits<{ close: [] }>()
const { busy, error, run } = useOpsMutation()
function copy() {
  return run(() => navigator.clipboard.writeText(props.value), 'Copied')
}
</script>

<template>
  <div class="p-4 space-y-3 rounded-lg bg-primary/5 border border-primary/25" role="status">
    <p class="font-medium text-highlighted">{{ label }}</p>
    <UInput :model-value="value" :aria-label="label" readonly class="w-full" @focus="($event.target as HTMLInputElement).select()" />
    <div class="flex gap-2 flex-wrap">
      <UButton label="Copy" icon="i-lucide-copy" size="sm" :loading="busy" @click="copy" />
      <slot />
      <UButton label="Close" color="neutral" variant="ghost" size="sm" @click="$emit('close')" />
    </div>
    <p v-if="error" role="alert" class="text-error">Could not copy. Select the text in the field and copy it manually.</p>
  </div>
</template>
