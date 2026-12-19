<script setup lang="ts">
import type { ButtonProps } from '@nuxt/ui'

defineOptions({ inheritAttrs: false })

const mobileStyles = {
  icon: { base: 'max-sm:size-10 max-sm:justify-center', label: 'max-sm:sr-only' },
  auto: { base: 'max-sm:h-10 max-[360px]:w-10 max-[360px]:justify-center', label: 'max-[360px]:sr-only' },
  label: { base: 'max-sm:h-10' },
}

withDefaults(defineProps<{
  icon: string
  label: string
  shortLabel?: string
  mobile?: keyof typeof mobileStyles
  shortcut?: string
  color?: ButtonProps['color']
  variant?: ButtonProps['variant']
  size?: ButtonProps['size']
}>(), { mobile: 'icon' })
</script>

<template>
  <ShortcutHint :shortcut="shortcut" :text="String($attrs['aria-label'] || label)">
    <UButton :icon="icon" :label="label" :aria-label="label" :variant="variant" :color="color" :size="size"
      :ui="mobileStyles[shortLabel ? 'label' : mobile]" v-bind="$attrs">
      <template v-if="shortLabel" #default>
        <span class="sm:hidden">{{ shortLabel }}</span>
        <span class="hidden sm:inline">{{ label }}</span>
      </template>
      <template v-else-if="$slots.default" #default>
        <slot />
      </template>
    </UButton>
  </ShortcutHint>
</template>
