<script setup lang="ts">
import type { MeetingQuery } from '#shared/meetings'
import { meetingKindOptions, meetingRelations } from '~/utils/meeting-display'

defineProps<{ filters: Partial<MeetingQuery>, calendar: boolean }>()
defineEmits<{ change: [values: Partial<MeetingQuery>], reset: [] }>()
const { data, status, error, refresh } = useMeetingOptions()
const all = '__all'
const options = computed(() => meetingRelations.map(field => ({
  ...field,
  items: [{ value: all, label: 'Tous' }, ...(data.value?.[field.key] ?? []).map(item => ({
    value: item.id, label: item.name, description: item.description ?? undefined,
  }))],
})))
</script>

<template>
  <div class="sheet space-y-3 p-3">
    <OpsState :pending="status === 'pending'" :error="error" @retry="refresh()">
      <div class="grid min-w-0 items-end gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <UFormField v-for="field in options" :key="field.key" :label="field.singular" class="min-w-0">
          <USelectMenu :model-value="filters[field.filter] ?? all" :items="field.items" value-key="value"
            :filter-fields="['label', 'description']" :search-input="{ placeholder: 'Rechercher…' }"
            :icon="field.icon" class="w-full min-w-0" :ui="{ content: 'min-w-[min(18rem,calc(100vw-2rem))]' }"
            @update:model-value="$emit('change', { [field.filter]: $event === all ? undefined : $event })">
            <template #empty>Aucun résultat</template>
          </USelectMenu>
        </UFormField>
        <UFormField label="Type" class="min-w-0">
          <USelect :model-value="filters.kind ?? all" :items="[{ value: all, label: 'Tous les types' }, ...meetingKindOptions]"
            class="w-full" @update:model-value="$emit('change', { kind: $event === all ? undefined : $event })" />
        </UFormField>
        <OpsDateRangeFields v-if="!calendar" :from="filters.from" :to="filters.to"
          @update:from="$emit('change', { from: $event || undefined })" @update:to="$emit('change', { to: $event || undefined })" />
      </div>
    </OpsState>
    <div class="flex justify-end">
      <UButton label="Effacer les filtres" icon="i-lucide-x" size="sm" color="neutral" variant="ghost" @click="$emit('reset')" />
    </div>
  </div>
</template>
