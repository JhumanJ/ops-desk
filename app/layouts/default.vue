<script setup lang="ts">
useOpsLive()
const navigation = {
  tasks: sections.tasks, clients: sections.clients, contacts: sections.contacts,
  meetings: { title: 'Meetings', icon: 'i-lucide-calendar-days' },
}
</script>

<template>
  <div class="min-h-dvh lg:grid lg:grid-cols-[200px_minmax(0,1fr)]">
    <aside class="grid grid-cols-[auto_auto_minmax(0,1fr)] items-center border-b border-default bg-muted/45 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:items-stretch lg:border-r lg:border-b-0">
      <NuxtLink to="/tasks" class="flex min-h-14 min-w-0 items-center px-4 lg:min-h-16 lg:px-5">
        <AppLogo compact />
      </NuxtLink>
      <WorkspaceSearch />
      <nav aria-label="Navigation principale"
        class="col-span-3 grid grid-cols-4 gap-0.5 px-3 pb-2 lg:block lg:flex-1 lg:space-y-0.5 lg:overflow-y-auto lg:px-4 lg:py-4">
        <NuxtLink v-for="(item, key) in navigation" :key="key" :to="'/' + key"
          class="flex max-sm:flex-col items-center justify-center gap-1.5 max-sm:text-xs rounded-md px-1 py-2.5 font-medium text-sm hover:bg-elevated lg:justify-start lg:px-2.5"
          :class="$route.path.split('/')[1] === key || (key === 'contacts' && $route.params.collection === 'organizations') ? 'bg-elevated text-primary' : 'text-default hover:text-highlighted'">
          <UIcon :name="item.icon" class="size-5 shrink-0" aria-hidden="true" />
          {{ item.title }}
        </NuxtLink>
      </nav>
      <div class="col-start-3 row-start-1 min-w-0 justify-self-end max-lg:max-w-full px-3 lg:border-t lg:border-default lg:py-2">
        <AccountSettings />
      </div>
    </aside>
    <main class="min-w-0 w-full max-w-[90rem] mx-auto p-4 sm:p-[clamp(1rem,3vw,2.25rem)]">
      <slot />
    </main>
  </div>
</template>
