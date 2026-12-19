<script setup lang="ts">
defineProps<{ compact?: boolean }>()
const name = useRuntimeConfig().public.appName
</script>

<template>
  <div class="flex min-w-0 items-center gap-2.5 tracking-tight text-highlighted"
    :class="compact ? 'text-[0.94rem] font-semibold' : 'text-xl font-bold'">
    <img src="/icon.svg" width="34" height="34" alt="" class="shrink-0" :class="{ 'size-8': compact }">
    <span class="truncate">{{ name }}</span>
  </div>
</template>
