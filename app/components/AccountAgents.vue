<script setup lang="ts">
import { defaultAgentWrite } from '#shared/records'

const props = defineProps<{ active: boolean }>()
const emit = defineEmits<{ busy: [value: boolean] }>()
interface Token { id: string, name: string, can_write: boolean, expires_at: string }
const name = ref('')
const write = ref(defaultAgentWrite)
const created = ref('')
const revoking = ref('')
const request = useRequestFetch()
const { data, error: loadError, status, refresh } = useOpsQuery(['tokens'], signal =>
  request<Token[]>('/api/account/tokens', { signal }), { enabled: () => props.active })
const { busy, error, run } = useOpsMutation({ onBusyChange: value => emit('busy', value) })
async function create() {
  await run(async () => {
    created.value = (await $fetch<{ token: string }>('/api/account/tokens', {
      method: 'POST', body: { name: name.value, can_write: write.value },
    })).token
    name.value = ''
    write.value = defaultAgentWrite
    await refresh()
  }, 'Token created')
}
async function revoke(token: Token) {
  if (!window.confirm('Revoke token “' + token.name + '”?')) return
  revoking.value = token.id
  await run(async () => {
    await $fetch('/api/account/tokens/' + token.id, { method: 'DELETE', body: {} })
    created.value = ''
    await refresh()
  }, 'Token revoked')
  revoking.value = ''
}
</script>

<template>
  <div class="space-y-5">
    <AccountAgentSkill />
    <section class="border-t border-default pt-5 space-y-3">
      <h3 class="font-semibold text-highlighted">My tokens</h3>
      <p class="text-muted">Create a separate token for each agent. Each token gives access to all team data for 90 days.</p>
      <form v-if="!created" class="flex items-center gap-3 flex-wrap" @submit.prevent="create">
        <UFormField label="Agent name" name="name" class="w-full">
          <UInput v-model="name" placeholder="Sales assistant" class="w-full" required maxlength="80" />
        </UFormField>
        <UCheckbox v-model="write" class="self-center me-auto" label="Allow write access" :disabled="busy" />
        <ShortcutHint shortcut="Enter" text="Create token">
          <UButton type="submit" icon="i-lucide-key-round" label="Create token" :loading="busy && !revoking" :disabled="busy" />
        </ShortcutHint>
      </form>
      <SecretResult v-else :value="created" label="Save this token as OPS_DESK_TOKEN. You won’t see it again." @close="created = ''" />
      <UAlert v-if="error" :title="error" color="error" variant="soft" />
      <OpsState :error="loadError" :pending="status === 'pending'" @retry="refresh">
        <OpsListTransition tag="ul" variant="divided">
          <li v-for="token of data" :key="token.id" class="flex gap-3 items-center py-3">
            <div class="flex-1 min-w-0">
              <p class="font-medium truncate">{{ token.name }}</p>
              <p class="text-xs text-muted">{{ token.can_write ? 'Read and write' : 'Read only' }} · Expires {{ dateLabel(token.expires_at) }}</p>
            </div>
            <OpsRowMenu :label="'Actions for ' + token.name" :loading="revoking === token.id" :disabled="busy"
              :items="[{ label: 'Revoke', icon: 'i-lucide-trash-2', color: 'error', onSelect: () => revoke(token) }]" />
          </li>
        </OpsListTransition>
        <OpsState v-if="!data?.length" empty="No active tokens." empty-variant="inline" />
      </OpsState>
    </section>
    <UButton to="/api/v1/openapi.json" external target="_blank" variant="link" class="px-0" label="View OpenAPI specification" trailing-icon="i-lucide-arrow-up-right" />
  </div>
</template>
