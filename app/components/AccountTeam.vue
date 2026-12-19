<script setup lang="ts">
import type { Member } from '#shared/records'
const props = defineProps<{ active: boolean }>()
const emit = defineEmits<{ busy: [value: boolean] }>()
const session = useOpsSession()
const email = ref('')
const invite = ref<{ link: string, email: string }>()
const { busy, error, run } = useOpsMutation({ onBusyChange: value => emit('busy', value) })
const request = useRequestFetch()
const { data, status, error: loadError, refresh } = useOpsQuery(['members'], signal =>
  request<Member[]>('/api/v1/members', { signal }), { enabled: () => props.active })
const draft = computed(() => invite.value && 'mailto:' + encodeURIComponent(invite.value.email)
  + '?subject=' + encodeURIComponent('Invitation à rejoindre notre équipe')
  + '&body=' + encodeURIComponent('Bonjour,\n\nVoici ton lien personnel, valable 48 heures.\n' + invite.value.link))
async function sendInvite() {
  await run(async () => {
    invite.value = await $fetch('/api/account/invite', { method: 'POST', body: { email: email.value } })
    email.value = ''
  }, 'Lien créé')
}
</script>

<template>
  <section class="space-y-4">
    <h3 class="font-semibold text-highlighted">Membres de l’équipe</h3>
    <OpsState :pending="status === 'pending'" :error="loadError" @retry="refresh">
      <OpsListTransition tag="ul" variant="divided">
        <li v-for="member in data" :key="member.id" class="flex items-center gap-3 py-2 wrap-anywhere">
          <UAvatar :alt="member.name" size="sm" />{{ member.name }}
        </li>
      </OpsListTransition>
    </OpsState>
    <form v-if="session?.is_admin" class="space-y-3 border-t border-default pt-4" @submit.prevent="sendInvite">
      <UFormField label="Inviter un membre" name="email" help="Le lien est valable 48 h. Un nouveau lien remplace le précédent.">
        <div class="flex gap-2 flex-wrap">
          <UInput v-model="email" type="email" required placeholder="nom@entreprise.fr" class="flex-1 min-w-40 max-w-full" />
          <ShortcutHint shortcut="Enter" text="Créer le lien">
            <UButton type="submit" :loading="busy" icon="i-lucide-link" label="Créer le lien" />
          </ShortcutHint>
        </div>
      </UFormField>
      <UAlert v-if="error" :title="error" color="error" variant="soft" />
      <SecretResult v-if="invite" :value="invite.link" :label="'À transmettre uniquement à ' + invite.email" @close="invite = undefined">
        <UButton :href="draft" external label="Préparer l’e-mail" color="neutral" variant="outline" size="sm" />
      </SecretResult>
    </form>
  </section>
</template>
