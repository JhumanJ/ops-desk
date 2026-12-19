<script setup lang="ts">
import { meetingKindLabels, type MeetingSummary } from '#shared/meetings'
import { meetingDuration, meetingIcons } from '~/utils/meeting-display'

defineProps<{ items: MeetingSummary[] }>()
const route = useRoute()
const back = computed(() => route.fullPath === '/meetings' ? undefined : route.fullPath)
const detail = (id: string, modal?: string) => ({ path: `/meetings/${id}`, query: { retour: back.value, modal } })

function context(item: MeetingSummary) {
  const people = [...item.contacts, ...item.participants].map(ref => ref.name)
  return [item.organizations.map(ref => ref.name).join(', '), item.tasks.map(ref => ref.name).join(', '),
    people.join(', ')].filter(Boolean).join(' · ')
}
</script>

<template>
  <OpsListTransition tag="ul" variant="panel" aria-label="Meetings par date">
    <li v-for="item in items" :key="item.id" class="flex items-start gap-2 px-3 py-3 hover:bg-elevated/50 sm:items-center sm:gap-4 sm:px-4">
      <NuxtLink :to="detail(item.id)" class="group grid min-w-0 flex-1 items-start gap-1.5 sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-4">
        <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums text-muted sm:block sm:space-y-1">
          <div class="font-medium text-default">{{ item.occurred_on ? dateLabel(item.occurred_on) : 'Sans date' }}</div>
          <div v-if="item.start_time || item.duration_minutes">{{ [item.start_time, meetingDuration(item.duration_minutes)].filter(Boolean).join(' · ') }}</div>
        </div>
        <div class="min-w-0 space-y-1">
          <div class="flex min-w-0 items-center gap-2">
            <h2 class="truncate text-sm font-semibold text-highlighted group-hover:text-primary" :title="item.title">{{ item.title }}</h2>
            <UBadge color="neutral" size="sm" variant="subtle" class="shrink-0" :icon="meetingIcons[item.kind]" :label="meetingKindLabels[item.kind]" />
            <UIcon v-if="item.has_transcript" name="i-lucide-audio-lines" class="size-4 shrink-0 text-muted" role="img" aria-label="Transcription disponible" />
          </div>
          <p v-if="context(item)" class="truncate text-xs text-toned">{{ context(item) }}</p>
          <p v-if="item.excerpt" class="truncate text-sm text-muted">{{ item.excerpt }}</p>
        </div>
      </NuxtLink>
      <UAvatarGroup v-if="item.participants.length" :max="3" class="max-md:hidden">
        <UAvatar v-for="person in item.participants" :key="person.id" :alt="person.name" size="xs" />
      </UAvatarGroup>
      <OpsRowMenu :label="`Actions pour ${item.title}`" :items="[
        { label: 'Modifier', icon: 'i-lucide-pencil', to: detail(item.id, 'modifier-meeting') },
        { label: 'Supprimer…', icon: 'i-lucide-trash-2', color: 'error', to: detail(item.id, 'supprimer-meeting') },
      ]" />
    </li>
  </OpsListTransition>
</template>
