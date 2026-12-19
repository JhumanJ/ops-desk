<script setup lang="ts">
import type { Entry } from '#shared/records'
const props = defineProps<{ item: Extract<Entry, { kind: 'clients' | 'tasks' }> }>()
const emit = defineEmits<{ edit: [], changed: [] }>()
const { busy, error, run } = useOpsMutation()
const link = computed(() => '/' + props.item.kind + '/' + props.item.id)
const today = useState('today', () => new Date().toISOString().slice(0, 10))
const summary = computed(() => {
  const row = props.item
  if (row.kind === 'tasks') return [row.client_name, row.contact_name].filter(Boolean).join(' · ')
  return row.website?.replace(/^https?:\/\//, '') ?? ''
})
async function toggle() {
  const item = props.item
  if (item.kind !== 'tasks') return
  const done = item.status === 'done'
  await run(async () => {
    await $fetch('/api/v1' + link.value, {
      method: 'PATCH', body: { status: done ? 'open' : 'done', version: item.version },
    })
    emit('changed')
  }, done ? 'Tâche rouverte' : 'Tâche terminée')
}
</script>

<template>
  <li class="hover:bg-muted/40 py-3.5 px-3 sm:px-5">
    <div class="flex items-center gap-2.5 sm:gap-4">
      <UButton v-if="item.kind === 'tasks'" variant="ghost" :color="item.status === 'done' ? 'primary' : 'neutral'"
        :icon="item.status === 'done' ? 'i-lucide-circle-check' : 'i-lucide-circle'"
        :aria-label="(item.status === 'done' ? 'Rouvrir ' : 'Terminer ') + item.title" :loading="busy" @click="toggle" />
      <UAvatar v-else :alt="item.name" :icon="item.kind === 'clients' ? 'i-lucide-building-2' : undefined"
        :class="item.kind === 'clients' && 'rounded-lg bg-primary/10 text-primary'" />
      <div class="flex-1 min-w-0 space-y-0.5">
        <NuxtLink :to="link" class="block truncate text-highlighted font-medium hover:text-primary"
          :class="item.status === 'done' && 'line-through text-muted'">{{ entryName(item) }}</NuxtLink>
        <p v-if="summary" class="text-xs truncate text-muted">{{ summary }}</p>
        <p v-if="item.kind === 'tasks' && (item.due_on || item.assignee_name)" class="text-muted text-xs md:hidden truncate">
          {{ [item.due_on && dateLabel(item.due_on), item.assignee_name].filter(Boolean).join(' · ') }}
        </p>
      </div>
      <div class="hidden md:flex md:items-center md:gap-5 text-muted text-sm max-w-[42%]">
        <template v-if="item.kind === 'clients'">
          <NuxtLink :to="'/contacts?client_id=' + item.id" class="hover:text-primary">{{ item.contact_count }} contact{{ item.contact_count > 1 ? 's' : '' }}</NuxtLink>
          <NuxtLink :to="'/tasks?client_id=' + item.id" class="hover:text-primary">{{ item.open_tasks }} à traiter</NuxtLink>
        </template>
        <template v-else-if="item.kind === 'tasks'">
          <span v-if="item.assignee_name" class="truncate">{{ item.assignee_name }}</span>
          <span v-if="item.due_on" class="inline-flex items-center gap-1.5 whitespace-nowrap text-xs"
            :class="item.due_on < today && item.status !== 'done' && 'text-error'">
            <UIcon name="i-lucide-calendar-days" class="size-4" />{{ dateLabel(item.due_on) }}
          </span>
        </template>
      </div>
      <div class="sm:w-24 text-right"><RecordStatus :status="item.status" /></div>
      <OpsRowMenu :label="'Actions pour ' + entryName(item)" :disabled="busy" :items="[
        { label: 'Ouvrir', icon: 'i-lucide-arrow-up-right', to: link },
        { label: 'Modifier', icon: 'i-lucide-pencil', onSelect: () => emit('edit') },
      ]" />
    </div>
    <p v-if="error" role="alert" class="text-error mt-2">{{ error }}</p>
  </li>
</template>
