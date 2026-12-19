<script setup lang="ts">
import type { SearchHit } from '#shared/meetings'

defineOptions({ inheritAttrs: false })
const model = defineModel<string>({ required: true })
const active = ref(0)
const term = ref<string>()
const { data, status, error, refresh } = useWorkspaceSearch(() => term.value)
const matches = computed(() => data.value?.slice(0, 6) ?? [])
let field: HTMLTextAreaElement
let start = 0

function detect(event: Event) {
  field = event.target as HTMLTextAreaElement
  const head = field.value.slice(0, field.selectionStart)
  const match = /(?:^|\s)@([^@\n]{0,60})$/.exec(head)
  term.value = match?.[1]
  start = head.lastIndexOf('@')
  active.value = 0
}

function insert(hit: SearchHit) {
  const label = hit.label.replace(/[\\[\]*_`]/g, '\\$&')
  const before = field.value.slice(0,start) + '[@' + label + '](' + hitPath(hit) + ') '
  const value = before + field.value.slice(field.selectionEnd)
  if (field.maxLength >= 0 && value.length > field.maxLength) return
  model.value = value
  term.value = undefined
  nextTick(() => {
    field.focus()
    field.setSelectionRange(before.length,before.length)
  })
}

function choose(event: KeyboardEvent) {
  if (term.value === undefined || event.isComposing || event.ctrlKey || event.metaKey) return
  const count = matches.value.length
  if (event.key === 'Escape') term.value = undefined
  else if (count && event.key === 'Enter') insert(matches.value[active.value] ?? matches.value[0]!)
  else if (count && ['ArrowDown','ArrowUp'].includes(event.key)) {
    active.value = (active.value + (event.key === 'ArrowDown' ? 1 : -1) + count) % count
  } else return
  event.preventDefault()
  event.stopPropagation()
}
</script>

<template>
  <div class="relative">
    <UTextarea v-model="model" v-bind="$attrs" class="w-full" @keydown="choose" @input="detect" @click="detect"
      @blur="term = undefined" @keyup.left="detect" @keyup.right="detect" />
    <div v-if="term !== undefined" class="rounded-md shadow-sm ring ring-default mt-1 p-1 bg-default">
      <OpsState v-if="error" :error="error" @retry="refresh()" />
      <p v-else-if="!matches.length" class="text-muted px-2 py-1 text-xs">{{ status === 'success' ? 'Aucun résultat' : 'Recherche…' }}</p>
      <button v-for="(hit,index) in matches" :key="hit.kind + hit.id" type="button" class="flex items-center rounded gap-3 p-2 text-sm w-full"
        :class="index === active ? 'bg-elevated' : ''" @pointerdown.prevent @pointermove="active = index" @click="insert(hit)">
        <span class="truncate flex-1 text-start">{{ hit.label }}</span>
        <span class="text-xs text-muted">{{ hitLabels[hit.kind] }}</span>
      </button>
    </div>
  </div>
</template>
