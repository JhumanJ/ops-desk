<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'

defineProps<{
  title?: string
  description?: string
  icon?: string
  back?: { to: RouteLocationRaw, label: string }
  divided?: boolean
}>()
</script>

<template>
  <header class="mb-2.5 sm:mb-6" :class="{
    'max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:gap-y-1': back,
    'border-b border-default pb-2 sm:pb-6': divided,
  }">
    <div v-if="back" class="flex min-w-0 items-center gap-1 sm:mb-3 sm:gap-2 lg:mb-4">
      <ShortcutHint shortcut="B" :text="back.label">
        <NuxtLink :to="back.to" class="inline-flex min-h-10 min-w-0 items-center gap-1.5 text-xs max-[360px]:min-w-10 max-[360px]:justify-center font-medium text-muted hover:text-primary lg:min-h-0">
          <UIcon name="i-lucide-arrow-left" class="size-4 shrink-0" />
          <span class="truncate max-[360px]:sr-only">{{ back.label }}</span>
        </NuxtLink>
      </ShortcutHint>
    </div>
    <div class="flex items-center justify-between gap-3" :class="{ 'max-sm:contents sm:flex-wrap': back }">
      <div class="col-span-2 row-start-2 flex min-w-0 flex-1 items-center gap-1 sm:gap-2" :class="{ 'sm:basis-72': back }">
        <div class="flex min-w-0 flex-1 items-start" :class="$slots.leading ? 'gap-2.5 sm:gap-4' : 'gap-2 sm:gap-3'">
          <slot name="leading">
            <span v-if="icon" class="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary sm:size-10" aria-hidden="true">
              <UIcon :name="icon" class="size-5" />
            </span>
          </slot>
          <div class="min-w-0 flex-1">
            <div class="wrap-anywhere text-lg leading-tight font-semibold tracking-tight text-highlighted sm:text-2xl md:text-3xl">
              <slot name="title"><h1>{{ title }}</h1></slot>
            </div>
            <div v-if="$slots.meta" class="flex min-w-0 flex-wrap items-center gap-1 sm:gap-2" :class="$slots.leading ? 'mt-0.5 sm:mt-2' : 'mt-1'">
              <slot name="meta" />
            </div>
          </div>
        </div>
      </div>
      <div v-if="$slots.default" class="col-start-2 row-start-1 flex items-center justify-end gap-1 sm:flex-wrap sm:gap-2">
        <slot />
      </div>
    </div>
    <p v-if="description" class="col-span-2 text-xs text-muted sm:mt-1.5 sm:text-sm">{{ description }}</p>
  </header>
</template>
