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
  }, 'Jeton créé')
}
async function revoke(token: Token) {
  if (!window.confirm('Révoquer le jeton « ' + token.name + ' » ?')) return
  revoking.value = token.id
  await run(async () => {
    await $fetch('/api/account/tokens/' + token.id, { method: 'DELETE', body: {} })
    created.value = ''
    await refresh()
  }, 'Jeton révoqué')
  revoking.value = ''
}
</script>

<template>
  <div class="space-y-5">
    <AccountAgentSkill />
    <section class="border-t border-default pt-5 space-y-3">
      <h3 class="font-semibold text-highlighted">Mes jetons</h3>
      <p class="text-muted">Créez un jeton par agent. Il donne accès aux données de toute l’équipe pendant 90 jours.</p>
      <form v-if="!created" class="flex items-center gap-3 flex-wrap" @submit.prevent="create">
        <UFormField label="Nom de l’agent" name="name" class="w-full">
          <UInput v-model="name" placeholder="Assistant commercial" class="w-full" required maxlength="80" />
        </UFormField>
        <UCheckbox v-model="write" class="self-center me-auto" label="Autoriser l’écriture" :disabled="busy" />
        <ShortcutHint shortcut="Enter" text="Créer le jeton">
          <UButton type="submit" icon="i-lucide-key-round" label="Créer le jeton" :loading="busy && !revoking" :disabled="busy" />
        </ShortcutHint>
      </form>
      <SecretResult v-else :value="created" label="Enregistrez ce jeton dans OPS_DESK_TOKEN. Il ne sera plus affiché." @close="created = ''" />
      <UAlert v-if="error" :title="error" color="error" variant="soft" />
      <OpsState :error="loadError" :pending="status === 'pending'" @retry="refresh">
        <OpsListTransition tag="ul" variant="divided">
          <li v-for="token of data" :key="token.id" class="flex gap-3 items-center py-3">
            <div class="flex-1 min-w-0">
              <p class="font-medium truncate">{{ token.name }}</p>
              <p class="text-xs text-muted">{{ token.can_write ? 'Lecture et écriture' : 'Lecture seule' }} · Expire le {{ dateLabel(token.expires_at) }}</p>
            </div>
            <OpsRowMenu :label="'Actions pour ' + token.name" :loading="revoking === token.id" :disabled="busy"
              :items="[{ label: 'Révoquer', icon: 'i-lucide-trash-2', color: 'error', onSelect: () => revoke(token) }]" />
          </li>
        </OpsListTransition>
        <OpsState v-if="!data?.length" empty="Aucun jeton actif." empty-variant="inline" />
      </OpsState>
    </section>
    <UButton to="/api/v1/openapi.json" external target="_blank" variant="link" class="px-0" label="Ouvrir le contrat OpenAPI" trailing-icon="i-lucide-arrow-up-right" />
  </div>
</template>
