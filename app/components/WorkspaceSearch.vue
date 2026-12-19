<script setup lang="ts">
const open = ref(false)
const term = ref('')
const { data, status, error, refresh } = useWorkspaceSearch(() => open.value ? term.value : undefined)
const route = useRoute()
watch(() => route.path, () => { open.value = false })
watch(open,visible => { if (!visible) term.value = '' })
function shortcut(event: KeyboardEvent) {
  if ((event.ctrlKey || event.metaKey) && event.key?.toLowerCase() === 'k' && !document.querySelector('[role=dialog]')) {
    event.preventDefault()
    open.value = true
  }
}
onMounted(() => window.addEventListener('keydown',shortcut))
onBeforeUnmount(() => window.removeEventListener('keydown',shortcut))
</script>

<template>
  <div class="max-lg:col-start-2 max-lg:row-start-1 max-lg:justify-self-start lg:mx-4">
    <ShortcutHint shortcut="K" modifier text="Recherche globale">
      <UButton color="neutral" variant="outline" aria-label="Recherche globale" icon="i-lucide-search" class="lg:w-full" @click="open = true">
        <span class="max-lg:hidden">Rechercher</span><UKbd value="meta" class="ms-auto max-lg:hidden" /><UKbd value="K" class="max-lg:hidden" />
      </UButton>
    </ShortcutHint>
    <OpsModal v-if="open" v-model:open="open" title="Recherche globale">
      <template #body>
        <UInput v-model="term" autofocus icon="i-lucide-search" aria-label="Rechercher partout" placeholder="Nom, e-mail, tâche, réunion…" class="w-full" maxlength="200"
          @keydown.enter.prevent="data?.[0] && (open = false, navigateTo(hitPath(data[0])))" />
        <OpsState :pending="status === 'pending'" :error="error" @retry="refresh()">
          <OpsListTransition tag="ul" variant="divided" class="mt-3 max-h-[50dvh] overflow-y-auto">
            <li v-for="hit in data" :key="hit.kind + hit.id">
              <NuxtLink :to="hitPath(hit)" class="flex items-center gap-3 p-2 rounded-lg hover:bg-elevated" @click="open = false">
                <div class="min-w-0 flex-1"><p class="truncate font-medium">{{ hit.label }}</p>
                  <p v-if="hit.context" class="text-xs text-muted truncate">{{ hit.context }}</p></div>
                <span class="text-xs text-muted">{{ hitLabels[hit.kind] }}</span>
              </NuxtLink>
            </li>
          </OpsListTransition>
          <OpsState v-if="data && !data.length" empty="Aucun résultat" empty-variant="padded" />
        </OpsState>
      </template>
    </OpsModal>
  </div>
</template>
