<script setup lang="ts">
import type { MeetingSummary } from '#shared/meetings'
import { meetingMonthRange } from '~/utils/meeting-display'

const props = defineProps<{ month: string, items: MeetingSummary[] }>()
const emit = defineEmits<{ add: [date: string] }>()
const route = useRoute()
const current = today()
const weekday = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const selected = ref('')
const days = computed(() => {
  const { from, to } = meetingMonthRange(props.month)
  const start = (new Date(from).getUTCDay() + 6) % 7
  const last = Number(to.slice(-2))
  const byDay = new Map<string, MeetingSummary[]>()
  for (const item of props.items) {
    if (!item.occurred_on) continue
    const entries = byDay.get(item.occurred_on) ?? []
    entries.push(item)
    byDay.set(item.occurred_on, entries)
  }
  return Array.from({ length: Math.ceil((last + start) / 7) * 7 }, (_, index) => {
    const number = index + 1 - start
    const date = number < 1 || number > last ? '' : props.month + '-' + String(number).padStart(2, '0')
    const meetings = (byDay.get(date) ?? []).sort((a, b) => (a.start_time || '24').localeCompare(b.start_time || '24'))
    return { number, date, meetings }
  })
})
const activeDay = computed(() => days.value.find(day => day.date && day.date === selected.value))
const dayPanel = useTemplateRef<HTMLElement>('dayPanel')

async function selectDay(date: string) {
  selected.value = selected.value === date ? '' : date
  if (!selected.value) return
  await nextTick()
  dayPanel.value?.focus({ preventScroll: true })
  dayPanel.value?.scrollIntoView({ block: 'nearest' })
}
</script>

<template>
  <section class="space-y-3" :aria-label="`Calendar for ${monthLabel(month + '-01')}`">
    <div class="sheet grid grid-cols-7 gap-px overflow-hidden bg-default ring-0">
      <div v-for="label in weekday" :key="label" class="bg-elevated px-1 py-2 text-center text-xs font-medium text-muted">{{ label }}</div>
      <div v-for="day in days" :key="day.number" class="relative min-h-14 min-w-0 border-t border-default p-1 sm:min-h-26 sm:p-1.5"
        :class="!day.date ? 'bg-elevated/50' : day.date === selected ? 'bg-primary/10' : 'bg-default'">
        <template v-if="day.date">
          <button type="button" class="flex w-full flex-col items-center justify-between gap-0.5 rounded px-1 py-0.5 text-xs hover:bg-elevated sm:flex-row"
            :aria-pressed="selected === day.date" :aria-label="`${dateLabel(day.date)}, ${day.meetings.length} ${day.meetings.length === 1 ? 'meeting' : 'meetings'}`" @click="selectDay(day.date)">
            <span class="grid size-6 place-items-center rounded-full font-medium tabular-nums" :class="{ 'bg-primary text-inverted': day.date === current }">{{ day.number }}</span>
            <span v-if="day.meetings.length" class="text-xs font-medium text-primary sm:hidden">{{ day.meetings.length }}</span>
          </button>
          <OpsListTransition tag="ul" class="mt-1 hidden space-y-1 sm:block">
            <li v-for="item in day.meetings.slice(0, 3)" :key="item.id">
              <NuxtLink :to="{ path: '/meetings/' + item.id, query: { returnTo: route.fullPath } }" :title="item.title"
                class="block truncate rounded bg-primary/10 px-1.5 py-1 text-xs font-medium text-primary hover:bg-primary/20">
                <span v-if="item.start_time" class="me-1 tabular-nums">{{ item.start_time }}</span>{{ item.title }}
              </NuxtLink>
            </li>
          </OpsListTransition>
          <button v-if="day.meetings.length > 3" type="button" class="mt-1 hidden w-full truncate px-1 text-left text-xs text-muted hover:text-primary sm:block"
            @click="selectDay(day.date)">+ {{ day.meetings.length - 3 }} more</button>
        </template>
      </div>
    </div>
    <div v-if="activeDay" ref="dayPanel" tabindex="-1" class="space-y-2 outline-none">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-sm font-semibold text-highlighted">{{ dateLabel(activeDay.date) }}</h2>
        <UButton label="Add meeting" icon="i-lucide-plus" size="sm" color="neutral" variant="outline" @click="emit('add', activeDay.date)" />
      </div>
      <MeetingList :items="activeDay.meetings" />
      <OpsState v-if="!activeDay.meetings.length" empty="No meetings on this day." empty-variant="column" />
    </div>
    <template v-else>
      <OpsState v-if="!items.length" empty="No meetings this month." empty-variant="column" />
      <MeetingList :items="items" class="sm:hidden" />
    </template>
  </section>
</template>
