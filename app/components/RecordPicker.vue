<script setup lang="ts">
const props = defineProps<{ kind: 'clients' | 'contacts' | 'organizations', label: string, prospects?: boolean }>()
const value = defineModel<string>({ required: true })
const { search, query } = useFilterText()
const { data, isFetching, error, refresh } = useRecords(props.kind, () => ({ q: query.value, limit: 30, is_client: props.prospects ? 'false' : undefined }))
const selected = useRecord(props.kind, () => value.value && !data.value?.items.some(item => item.id === value.value) ? value.value : undefined)
const choices = computed(() => {
  const items = (data.value?.items ?? []).map(item => ({
    label: entryName(item), value: item.id,
    description: item.kind === 'contacts' ? item.email ?? item.organization_name ?? undefined : item.kind === 'organizations' && item.is_client ? 'Client' : undefined,
  }))
  const current = selected.data.value
  if (current && !items.some(item => item.value === current.id)) {
    items.unshift({ value: current.id, label: entryName(current), description: undefined })
  }
  return items
})
</script>

<template>
  <div class="flex items-center gap-1">
    <USelectMenu v-model="value" v-model:search-term="search" :aria-label="label"
      :items="choices" :loading="isFetching" :search-input="{ placeholder: 'Rechercher…', maxlength: 200 }"
      value-key="value" :placeholder="label" ignore-filter class="min-w-0 flex-1">
      <template #empty>Aucun résultat</template>
    </USelectMenu>
    <UButton v-if="value" icon="i-lucide-x" color="neutral" variant="ghost" :aria-label="'Effacer ' + label" @click="value = ''" />
  </div>
  <OpsState v-if="error" :error="error" @retry="refresh" />
</template>
