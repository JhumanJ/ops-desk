<script setup lang="ts">
// Previously shared links still open the corresponding settings tab.
definePageMeta({ alias: ['/account', '/agents'] })
const path = useRoute().path
await navigateTo({ path: '/tasks', query: path === '/' ? {} : { settings: path.slice(1) } }, { replace: true })
</script>

<template><div /></template>
