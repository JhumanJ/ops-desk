<script setup lang="ts">
import type { ModalProps } from '@nuxt/ui'

const widths = {
  default: '',
  wide: 'sm:max-w-2xl',
  editor: 'sm:max-w-3xl',
  detail: 'sm:max-w-5xl',
}

const props = withDefaults(defineProps<{
  title: string
  description?: string
  variant?: keyof typeof widths
  busy?: boolean
  hideClose?: boolean
  closeLabel?: string
  hideDescription?: boolean
  content?: ModalProps['content']
}>(), { variant: 'default', closeLabel: 'Fermer' })

const open = defineModel<boolean>('open', { required: true })
const close = computed(() => props.hideClose ? false : { 'aria-label': props.closeLabel, disabled: props.busy })

// Apply the same dismissal lock to browser Back as to Escape during a save.
if (import.meta.client) {
  const router = useRouter()
  watch(() => open.value && props.busy, (locked, _, onCleanup) => {
    if (locked) onCleanup(router.beforeEach(() => false))
  }, { immediate: true, flush: 'sync' })
}
</script>

<template>
  <UModal v-model:open="open" :title="title" :description="description" :content="content"
    :dismissible="!busy" :close="close" :ui="{
      content: widths[variant],
      header: 'max-sm:min-h-12 max-sm:px-3 max-sm:py-2',
      wrapper: hideClose ? 'min-w-0' : 'min-w-0 pe-9',
      title: 'wrap-anywhere',
      close: 'max-sm:top-1 max-sm:end-1 max-sm:size-10 max-sm:justify-center',
      description: hideDescription ? 'sr-only' : 'max-sm:text-xs',
      body: variant === 'editor' ? 'p-0 sm:p-0' : 'max-sm:p-3',
      footer: 'flex-wrap justify-end max-sm:p-3',
    }">
    <template v-if="$slots.default" #default="props"><slot v-bind="props" /></template>
    <template v-if="$slots.title" #title><slot name="title" /></template>
    <template v-if="$slots.content" #content="props"><slot name="content" v-bind="props" /></template>
    <template v-if="$slots.body" #body="props"><slot name="body" v-bind="props" /></template>
    <template v-if="$slots.footer" #footer="props"><slot name="footer" v-bind="props" /></template>
  </UModal>
</template>
