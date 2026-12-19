<script setup lang="ts">
import type { MeetingSummary } from '#shared/meetings'

const props = defineProps<{
  scope: 'contact_id' | 'organization_id' | 'client_id' | 'participant_id' | 'task_id'
  id: string
  embedded?: boolean
}>()
const request = useRequestFetch()
const filter = computed(() => ({ [props.scope]: props.id }))
const query = computed(() => ({ ...filter.value, limit: 5, offset: 0 }))
const { data, status, error, refresh } = useOpsQuery(
  () => ['meetings', 'list', query.value],
  signal => request<{ items: MeetingSummary[], total: number }>('/api/v1/meetings', { query: query.value, signal }),
)
const titleId = useId()
</script>

<template>
  <section :aria-labelledby="titleId" :class="embedded ? 'border-t border-default pt-4' : 'sheet'">
    <div class="flex flex-wrap items-center justify-between gap-2" :class="embedded ? 'pb-2' : 'border-b border-default p-3 sm:p-4'">
      <h3 :id="titleId" class="font-semibold text-highlighted">
        Meetings<span v-if="data?.total" class="ms-1.5 text-sm font-normal text-muted">{{ data.total }}</span>
      </h3>
      <div class="flex flex-wrap items-center gap-1">
        <UButton v-if="data?.total" :to="{ path: '/meetings', query: filter }" label="Tout voir" aria-label="Voir tous les meetings"
          variant="ghost" color="neutral" size="xs" />
        <UButton :to="{ path: '/meetings', query: { ...filter, modal: 'nouveau-meeting' } }" label="Nouveau meeting"
          icon="i-lucide-plus" size="xs" color="neutral" variant="outline" />
      </div>
    </div>
    <OpsState v-if="status === 'pending' || error" :pending="status === 'pending'" :error="error" @retry="refresh()" />
    <OpsListTransition tag="ul" variant="divided" aria-label="Derniers meetings">
      <li v-for="item in data?.items" :key="item.id">
        <NuxtLink :to="`/meetings/${item.id}`" class="group block min-w-0 space-y-1 py-3 text-sm hover:bg-elevated/50"
          :class="{ 'px-4': !embedded }">
          <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <span class="min-w-0 truncate font-medium text-primary group-hover:underline">{{ item.title }}</span>
            <span class="shrink-0 text-xs tabular-nums text-muted">
              {{ item.occurred_on ? dateLabel(item.occurred_on) : 'Sans date' }}<template v-if="item.start_time"> · {{ item.start_time }}</template>
            </span>
          </div>
          <p v-if="item.excerpt" class="line-clamp-2 wrap-anywhere text-muted">{{ item.excerpt }}</p>
        </NuxtLink>
      </li>
    </OpsListTransition>
    <p v-if="data && !data.items.length" class="ops-list-empty py-3 text-sm text-muted" :class="{ 'px-4': !embedded }">Aucun meeting pour le moment.</p>
  </section>
</template>
