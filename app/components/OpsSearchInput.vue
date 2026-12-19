<script setup lang="ts">
const widths = {
  compact: 'grow sm:min-w-36 sm:max-w-64',
  default: 'grow sm:min-w-36 sm:max-w-xs',
  wide: 'grow sm:min-w-36 sm:max-w-sm',
  standalone: 'w-full sm:w-80',
  toolbar: 'max-sm:order-first max-sm:flex-1 sm:w-44 xl:w-56',
  inline: 'w-44 sm:w-50',
}

withDefaults(defineProps<{
  label: string
  placeholder?: string
  maxlength?: number
  clearable?: boolean
  width?: keyof typeof widths
}>(), { width: 'default' })
const search = defineModel<string>({ required: true })
</script>

<template>
  <ShortcutHint shortcut="/" :text="label">
    <UInput v-model="search" icon="i-lucide-search" :aria-label="label" :placeholder="placeholder ?? `${label}…`"
      :maxlength="maxlength" class="min-w-0" :class="widths[width]"
      :ui="{ base: width === 'toolbar' ? 'h-10 sm:h-9 font-medium placeholder:text-sm placeholder:text-muted' : 'max-sm:h-10' }">
      <template v-if="clearable && search" #trailing>
        <UButton size="xs" color="neutral" variant="link" icon="i-lucide-x" aria-label="Effacer la recherche" @click="search = ''" />
      </template>
    </UInput>
  </ShortcutHint>
</template>
