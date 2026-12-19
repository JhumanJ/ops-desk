<script setup lang="ts">
const session = useOpsSession()
const shortcuts = useState('ops-single-key-shortcuts', () => true)
const route = useRoute()
const router = useRouter()
const saving = ref(false)
const { busy: signingOut, error, run } = useOpsMutation()
const busy = computed(() => saving.value || signingOut.value)
const tabs = [
  { label: 'Compte', value: 'account', slot: 'account', icon: 'i-lucide-user-round' },
  { label: 'Équipe', value: 'team', slot: 'team', icon: 'i-lucide-users' },
  { label: 'Agents', value: 'agents', slot: 'agents', icon: 'i-lucide-bot' },
] as const
const items = computed(() => tabs.map(tab => ({ ...tab, disabled: busy.value })))
const current = computed(() => tabs.find(tab => tab.value === route.query.settings)?.value)
const open = computed({
  get: () => !!current.value,
  set: (value: boolean) => {
    if (busy.value || value === !!current.value) return
    error.value = ''
    if (value) void router.push(target('account'))
    else {
      const parent = target()
      // A direct link has no underlying entry to return to in this tab.
      if (router.options.history.state.back === router.resolve(parent).fullPath) router.back()
      else void router.replace(parent)
    }
  },
})

function target(settings?: string) {
  return { path: route.path, hash: route.hash, query: { ...route.query, settings } }
}
function selectTab(value: string | number) {
  if (open.value && !busy.value) void router.replace(target(String(value)))
}
async function logout() {
  await run(async () => {
    await $fetch('/api/auth/logout', { method: 'POST', body: {} })
    window.location.replace('/connexion')
  })
}
</script>

<template>
  <OpsModal v-model:open="open" title="Réglages du compte" :busy="busy" close-label="Fermer les réglages du compte">
    <button type="button" class="flex w-full min-w-0 items-center gap-2 rounded-md p-2 text-sm font-medium hover:bg-elevated hover:text-highlighted focus-visible:outline-primary"
      :aria-label="session?.name + ' · Réglages du compte'" title="Réglages du compte">
      <UAvatar :alt="session?.name" aria-hidden="true" size="sm" />
      <span class="truncate">{{ session?.name }}</span>
    </button>
    <template #body>
      <UTabs :model-value="current" :items="items" :unmount-on-hide="false" :inert="signingOut" aria-label="Réglages du compte"
        :ui="{ root: 'gap-5', list: 'rounded-[calc(var(--ui-radius)+var(--spacing))]',
          trigger: 'flex-1 px-1 rounded-sm', indicator: 'rounded-sm', leadingIcon: 'size-4 max-[440px]:hidden' }"
        @update:model-value="selectTab">
        <template #account>
          <div class="divide-y divide-default">
            <div class="flex items-center gap-3 pb-5">
              <UAvatar :alt="session?.name" size="xl" aria-hidden="true" />
              <div class="min-w-0 space-y-0.5">
                <p class="font-semibold text-highlighted wrap-anywhere">{{ session?.name }}</p>
                <p class="text-muted wrap-anywhere">{{ session?.email }}</p>
                <UBadge color="neutral" size="sm" variant="subtle" class="mt-1">{{ session?.is_admin ? 'Administrateur' : 'Membre' }}</UBadge>
              </div>
            </div>
            <div class="flex items-center justify-between gap-3 py-4">
              <span class="font-medium text-highlighted">Apparence</span>
              <UColorModeSelect class="w-36" aria-label="Apparence" />
            </div>
            <USwitch v-model="shortcuts" class="pt-4" label="Raccourcis à une touche"
              description="Utiliser / pour rechercher et N pour créer." :ui="{ root: 'flex-row-reverse justify-between', wrapper: 'ms-0 me-3' }" />
          </div>
        </template>
        <template #team>
          <AccountTeam :active="current === 'team'" @busy="saving = $event" />
        </template>
        <template #agents>
          <AccountAgents :active="current === 'agents'" @busy="saving = $event" />
        </template>
      </UTabs>
      <UAlert v-if="error" :title="error" color="error" variant="soft" class="mt-3" />
    </template>
    <template #footer>
      <UButton label="Se déconnecter" icon="i-lucide-log-out" color="neutral" variant="outline"
        :loading="signingOut" :disabled="saving" @click="logout" />
    </template>
  </OpsModal>
</template>
