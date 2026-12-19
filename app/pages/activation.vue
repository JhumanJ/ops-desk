<script setup lang="ts">
// The URL fragment is a private code, never a scroll target.
definePageMeta({ layout: 'auth', scrollToTop: false })
useHead({ title: 'Activation' })
const code = ref('')
const name = ref('')
const password = ref('')
const confirm = ref('')
const email = useState('login-email', () => '')
const reset = useRoute().query.reset === '1'
const { busy, error, run } = useOpsMutation({ showPendingToast: false })
onMounted(() => {
  code.value = window.location.hash.slice(1)
  if (code.value) history.replaceState(history.state, '', window.location.pathname + window.location.search)
  else error.value = 'Rouvrez votre lien personnel pour continuer.'
})
async function activate() {
  await run(async () => {
    if (password.value !== confirm.value) throw new Error('Les mots de passe ne correspondent pas.')
    const result = await $fetch<{ email: string }>('/api/auth/activate', {
      method: 'POST', body: { code: code.value, name: reset ? undefined : name.value, password: password.value },
    })
    email.value = result.email
    await navigateTo('/connexion', { replace: true })
  }, 'Mot de passe enregistré. Vous pouvez vous connecter.')
}
</script>

<template>
  <h1 class="text-2xl">{{ reset ? 'Nouveau mot de passe' : 'Rejoindre l’équipe' }}</h1>
  <form method="post" class="space-y-4" @submit.prevent="activate">
    <UFormField v-if="!reset" label="Votre nom" name="name">
      <UInput :disabled="!code || busy" v-model="name" autocomplete="name" required maxlength="100" class="w-full" />
    </UFormField>
    <UFormField label="Mot de passe" name="password" help="15 caractères minimum">
      <UInput :disabled="!code || busy" v-model="password" autocomplete="new-password" type="password" minlength="15" maxlength="256" required class="w-full" />
    </UFormField>
    <UFormField label="Confirmer le mot de passe" name="confirm">
      <UInput :disabled="!code || busy" v-model="confirm" autocomplete="new-password" type="password" required class="w-full" />
    </UFormField>
    <UAlert v-if="error" :title="error" color="error" variant="soft" role="alert" />
    <ShortcutHint shortcut="Enter" text="Valider">
      <UButton :label="reset ? 'Enregistrer' : 'Activer mon compte'" block type="submit" :loading="busy" :disabled="!code" />
    </ShortcutHint>
  </form>
</template>
