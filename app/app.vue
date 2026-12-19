<script setup lang="ts">
import { fr } from '@nuxt/ui/locale'
const name = useRuntimeConfig().public.appName
useHead({ titleTemplate: title => title && title !== 'Ops Desk' ? title + ' · ' + name : name })
</script>

<template>
  <UApp :locale="fr">
    <NuxtLoadingIndicator color="var(--ui-primary)" />
    <NuxtLayout><NuxtPage /></NuxtLayout>
  </UApp>
</template>
