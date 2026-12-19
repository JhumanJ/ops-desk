<script setup lang="ts">
definePageMeta({ layout: 'auth' })
useHead({ title: 'Connexion' })
const email = useState('login-email', () => '')
const password = ref('')
const route = useRoute()
const ready = ref(false)
onMounted(() => { ready.value = true })
const { busy, error, run } = useOpsMutation({ showPendingToast: false })
async function login() {
  await run(async () => {
    await $fetch('/api/auth/login', { method: 'POST', body: { email: email.value, password: password.value } })
    const next = String(route.query.next || '')
    const safe = /^\/(clients|tasks|contacts|organizations|meetings|members|account|agents)(\/[a-f0-9-]+)?(\?.*)?$/.test(next)
    window.location.replace(safe ? next : '/tasks')
  })
}
</script>

<template>
  <div>
    <h1 class="text-2xl">Connexion</h1>
    <p class="text-sm text-muted mt-1.5">Accédez à l’espace de votre équipe.</p>
  </div>
  <form method="post" class="space-y-4" @submit.prevent="login">
    <UFormField label="Adresse e-mail" name="email">
      <UInput :disabled="!ready || busy" v-model="email" type="email" autocomplete="username" required size="lg" class="w-full" />
    </UFormField>
    <UFormField label="Mot de passe" name="password">
      <UInput :disabled="!ready || busy" v-model="password" type="password" autocomplete="current-password" required size="lg" class="w-full" />
    </UFormField>
    <UAlert v-if="error" :title="error" role="alert" color="error" variant="soft" />
    <ShortcutHint shortcut="Enter" text="Se connecter">
      <UButton label="Se connecter" block size="lg" type="submit" :loading="busy" :disabled="!ready" />
    </ShortcutHint>
  </form>
  <p class="text-xs leading-relaxed text-muted">Pour rejoindre l’équipe ou réinitialiser votre mot de passe, demandez un lien à votre administrateur.</p>
</template>
