<script setup lang="ts">
import type { Entry } from '#shared/records'
defineProps<{ status: Entry['status'] }>()
const colors = {
  prospect: 'info', active: 'success', archived: 'neutral', open: 'neutral', in_progress: 'info', done: 'success',
} as const
</script>

<template>
  <UBadge :label="labels[status]" :color="colors[status]" variant="subtle" class="rounded-full font-medium" />
</template>
