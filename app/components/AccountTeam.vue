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
  + '?subject=' + encodeURIComponent('Join our team')
  + '&body=' + encodeURIComponent('Hi,\n\nUse this personal link to join our team. It expires in 48 hours.\n' + invite.value.link))
async function sendInvite() {
  await run(async () => {
    invite.value = await $fetch('/api/account/invite', { method: 'POST', body: { email: email.value } })
    email.value = ''
  }, 'Link created')
}
</script>

<template>
  <section class="space-y-4">
    <h3 class="font-semibold text-highlighted">Team members</h3>
    <OpsState :pending="status === 'pending'" :error="loadError" @retry="refresh">
      <OpsListTransition tag="ul" variant="divided">
        <li v-for="member in data" :key="member.id" class="flex items-center gap-3 py-2 wrap-anywhere">
          <UAvatar :alt="member.name" size="sm" />{{ member.name }}
        </li>
      </OpsListTransition>
    </OpsState>
    <form v-if="session?.is_admin" class="space-y-3 border-t border-default pt-4" @submit.prevent="sendInvite">
      <UFormField label="Invite a member" name="email" help="The link expires in 48 hours. Creating a new link replaces the previous one.">
        <div class="flex gap-2 flex-wrap">
          <UInput v-model="email" type="email" required placeholder="name@example.org" class="flex-1 min-w-40 max-w-full" />
          <ShortcutHint shortcut="Enter" text="Create link">
            <UButton type="submit" :loading="busy" icon="i-lucide-link" label="Create link" />
          </ShortcutHint>
        </div>
      </UFormField>
      <UAlert v-if="error" :title="error" color="error" variant="soft" />
      <SecretResult v-if="invite" :value="invite.link" :label="'Share only with ' + invite.email" @close="invite = undefined">
        <UButton :href="draft" external label="Draft email" color="neutral" variant="outline" size="sm" />
      </SecretResult>
    </form>
  </section>
</template>
