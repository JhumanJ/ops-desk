<script setup lang="ts">
import type { Member } from '#shared/records'

definePageMeta({ key: route => route.path })
const route = useRoute()
const id = String(route.params.id)
const request = useRequestFetch()
const { data, status, error, refresh } = useOpsQuery(['members'], signal => request<Member[]>('/api/v1/members', { signal }))
const member = computed(() => data.value?.find(person => person.id === id))
useHead({ title: () => member.value?.name ?? 'Équipe' })
</script>

<template>
  <div class="space-y-6 max-w-4xl">
    <OpsState :pending="status === 'pending'" :error="error" :empty="data && !member ? 'Membre introuvable.' : undefined" @retry="refresh()">
      <template v-if="member">
        <div class="flex items-center gap-3">
          <UAvatar :alt="member.name" size="xl" />
          <div class="min-w-0">
            <p class="text-sm text-muted">Membre de l’équipe</p>
            <h1 class="wrap-anywhere">{{ member.name }}</h1>
          </div>
        </div>
        <RelatedMeetings scope="participant_id" :id="member.id" />
      </template>
    </OpsState>
  </div>
</template>
