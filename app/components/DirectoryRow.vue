<script setup lang="ts">
import type { Entry } from '#shared/records'
const props = defineProps<{ item: Extract<Entry,{ kind: 'organizations' | 'contacts' }> }>()
const emit = defineEmits<{ edit: [] }>()
const link = computed(() => '/' + props.item.kind + '/' + props.item.id)
const channels = computed(() => [
  { href: 'mailto:', label: props.item.email, more: props.item.secondary_emails },
  { href: 'tel:', label: props.item.phone, more: props.item.secondary_phones },
])
</script>

<template>
  <li class="directory-columns grid items-center px-3 py-3 hover:bg-elevated/50 sm:px-5">
    <div class="flex min-w-0 items-center gap-2.5">
      <UAvatar :alt="item.name" :icon="item.kind === 'organizations' ? 'i-lucide-building' : undefined" />
      <div class="min-w-0">
        <NuxtLink :to="link" :title="item.name" class="block truncate font-medium text-highlighted hover:text-primary">{{ item.name }}</NuxtLink>
        <p v-if="item.kind === 'contacts' && item.role" :title="item.role" class="truncate text-xs text-muted">{{ item.role }}</p>
        <p v-else-if="item.kind === 'organizations'" class="text-xs text-muted">{{ item.contact_count }} personne{{ item.contact_count > 1 ? 's' : '' }}</p>
        <span v-if="item.status === 'archived'" class="text-xs text-muted">Archivé</span>
      </div>
    </div>
    <template v-if="item.kind === 'contacts'">
      <NuxtLink v-if="item.organization_id" class="truncate text-toned hover:text-primary max-md:col-start-1 max-md:ps-11"
        :to="'/organizations/' + item.organization_id">{{ item.organization_name }}</NuxtLink>
      <span v-else class="hidden text-muted md:block">–</span>
    </template>
    <div v-else class="max-md:col-start-1 max-md:ps-11">
      <NuxtLink v-if="item.is_client" :to="'/clients/' + item.id" class="text-primary hover:underline">{{ item.status === 'prospect' ? 'Prospect' : 'Client' }}</NuxtLink>
      <span v-else class="text-muted text-xs">Hors portefeuille</span>
    </div>
    <template v-for="channel in channels" :key="channel.href">
      <div v-if="channel.label" class="flex items-center gap-1.5 min-w-0 max-md:col-start-1 max-md:ps-11 text-sm">
        <a class="truncate text-toned hover:text-primary" :title="channel.label" :href="channel.href + channel.label">{{ channel.label }}</a>
        <NuxtLink v-if="channel.more.length" :to="link" :title="channel.more.join(', ')" class="rounded bg-elevated px-1 text-xs text-muted hover:text-primary">+{{ channel.more.length }}</NuxtLink>
      </div>
      <span v-else class="hidden text-muted md:block">–</span>
    </template>
    <div class="max-md:col-start-2 max-md:row-start-1">
      <OpsRowMenu :label="'Actions pour ' + item.name" :items="[
        { label: 'Ouvrir', icon: 'i-lucide-arrow-up-right', to: link },
        { label: 'Modifier', icon: 'i-lucide-pencil', onSelect: () => emit('edit') },
      ]" />
    </div>
  </li>
</template>
