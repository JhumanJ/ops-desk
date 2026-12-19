<script setup lang="ts">
const props = defineProps<{ type: 'tel' | 'email' }>()
const values = defineModel<string[]>({ required: true })
const email = props.type === 'email'
const label = email ? 'E-mail' : 'Téléphone'
</script>

<template>
  <div class="space-y-2 min-w-0">
    <UFormField v-for="(_,index) in values" :key="index" :label="index ? label + ' ' + (index + 1) : label">
      <div class="flex items-center gap-1">
        <UInput v-model="values[index]" :type="type" class="min-w-0 flex-1" :maxlength="email ? 254 : 50" />
        <UButton v-if="values.length > 1" color="neutral" size="xs" variant="ghost" icon="i-lucide-x"
          :aria-label="'Retirer ' + label + ' ' + (index + 1)" @click="values.splice(index,1)" />
      </div>
    </UFormField>
    <UButton v-if="values.length < 21" variant="link" size="xs" class="px-0" icon="i-lucide-plus"
      :label="email ? 'Ajouter un e-mail' : 'Ajouter un téléphone'" @click="values.push('')" />
  </div>
</template>
