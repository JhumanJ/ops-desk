<script setup lang="ts">
import { states, type Resource, type Entry, type Member } from '#shared/records'

const props = defineProps<{
  kind: Resource
  record?: Entry
  clientId?: string
  contactId?: string
  organizationId?: string
}>()
const emit = defineEmits<{ close: [], saved: [record: Entry] }>()
const opened = ref(true)
const { busy, error, run } = useOpsMutation()
const { kind, record } = props
const section = sections[kind]
const choices = states[kind].map(value => ({ value, label: labels[value] }))
const request = useRequestFetch()
const team = useOpsQuery(['members'], signal => request<Member[]>('/api/v1/members', { signal }), { enabled: kind === 'tasks' })
const people = computed(() => [
  { value: 'none', label: 'Unassigned' },
  ...(team.data.value ?? []).map(member => ({ label: member.name, value: member.id })),
])
// Snapshot only once. Live refreshes must never replace a draft or its base version.
const contact = record?.kind === 'contacts' ? record : null
const task = record?.kind === 'tasks' ? record : null
const directory = record && record.kind !== 'tasks' ? record : null
const addressList = (primary?: string | null, extra?: string[]) => [primary ?? '', ...(extra ?? [])]
const existing = ref('')
const fromDirectory = ref(false)
const source = useRecord('organizations', () => existing.value || undefined)
const draft = reactive({
  name: record ? entryName(record) : '',
  status: record?.status ?? states[kind][0],
  text: record ? (record.kind === 'tasks' ? record.description : record.notes) : '',
  client: task?.client_id ?? contact?.client_id ?? props.clientId ?? '',
  website: directory && directory.kind !== 'contacts' ? directory.website ?? '' : '',
  organization: contact?.organization_id ?? props.organizationId ?? props.clientId ?? '',
  emails: addressList(directory?.email,directory?.secondary_emails),
  phones: addressList(directory?.phone,directory?.secondary_phones), role: contact?.role ?? '',
  due: task?.due_on ?? '', person: task?.contact_id ?? props.contactId ?? '', assignee: task?.assignee_id ?? 'none',
})

function payload(): Record<string, unknown> {
  const common = { status: draft.status }
  if (kind === 'tasks') return {
    ...common, title: draft.name.trim(), description: draft.text,
    due_on: draft.due || null, assignee_id: draft.assignee === 'none' ? null : draft.assignee,
    contact_id: draft.person || null, client_id: draft.client || null,
  }
  const [email, ...secondary_emails] = draft.emails.map(value => value.trim()).filter(Boolean)
  const [phone, ...secondary_phones] = draft.phones.map(value => value.trim()).filter(Boolean)
  const base = { ...common, name: draft.name.trim(), notes: draft.text,
    email: email || null, secondary_emails, phone: phone || null, secondary_phones }
  return kind !== 'contacts' ? { ...base, website: draft.website.trim() || null } : {
    ...base, role: draft.role.trim() || null, organization_id: draft.organization || null,
  }
}
const initial = payload()
async function save() {
  if (fromDirectory.value) {
    const item = source.data.value
    if (!item || item.kind !== 'organizations') return
    if (item.is_client) {
      error.value = 'This organization is already a client.'
      return
    }
    await run(async () => {
      const result = await $fetch<Entry>('/api/v1/organizations/' + item.id + '/client', {
        method: 'POST', body: { version: item.version },
      })
      emit('saved', result)
    }, 'Organization added to clients')
    return
  }
  const data = payload()
  if (record && Object.keys(data).every(field => JSON.stringify(data[field]) === JSON.stringify(initial[field]))) {
    emit('close')
    return
  }
  await run(async () => {
    if (record) {
      for (const field of Object.keys(data)) if (JSON.stringify(data[field]) === JSON.stringify(initial[field])) delete data[field]
      data.version = record.version
    }
    const result = await $fetch<Entry>('/api/v1/' + kind + (record ? '/' + record.id : ''), {
      method: record ? 'PATCH' : 'POST', body: data,
    })
    emit('saved', result)
  }, record ? 'Changes saved' : 'Record created')
}
</script>

<template>
  <OpsModal v-model:open="opened" :busy="busy" :title="record ? 'Edit record' : section.newLabel"
    @update:open="!$event && emit('close')">
    <template #body>
      <form class="space-y-4" @submit.prevent="save">
        <UFieldGroup v-if="kind === 'clients' && !record">
          <UButton v-for="tab in [false,true]" :key="String(tab)" color="neutral" :disabled="busy"
            :label="tab ? 'From directory' : 'New organization'" :aria-pressed="fromDirectory === tab"
            :variant="fromDirectory === tab ? 'soft' : 'outline'" @click="fromDirectory = tab" />
        </UFieldGroup>
        <UFormField v-if="fromDirectory" label="Organization" help="People, meetings and activity history will be preserved.">
          <RecordPicker v-model="existing" kind="organizations" label="Select an organization" prospects />
        </UFormField>
        <OpsState v-if="fromDirectory && source.error.value" :error="source.error.value" @retry="source.refresh()" />
        <fieldset v-if="!fromDirectory" :disabled="busy" class="min-w-0 space-y-4">
          <UFormField :label="kind === 'tasks' ? 'Title' : 'Name'" name="name" required>
            <UInput v-model="draft.name" autofocus class="w-full" maxlength="200" required />
          </UFormField>
          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField label="Status" name="status">
              <USelect v-model="draft.status" :items="choices" class="w-full" />
            </UFormField>
            <UFormField v-if="kind === 'clients' || kind === 'organizations'" label="Website" name="website">
              <UInput v-model="draft.website" type="url" class="w-full" placeholder="https://" maxlength="1024" />
            </UFormField>
            <UFormField v-if="kind === 'tasks'" label="Due date" name="due_on">
              <UInput v-model="draft.due" type="date" class="w-full" />
            </UFormField>
            <UFormField v-if="kind === 'contacts'" label="Job title" name="role">
              <UInput v-model="draft.role" class="w-full" maxlength="200" />
            </UFormField>
            <template v-if="kind !== 'tasks'">
              <DirectoryValues v-model="draft.emails" type="email" />
              <DirectoryValues v-model="draft.phones" type="tel" />
              <UFormField v-if="kind === 'contacts'" label="Organization" name="organization" class="sm:col-span-2">
                <RecordPicker v-model="draft.organization" kind="organizations" label="Select an organization" />
              </UFormField>
            </template>
            <UFormField v-else label="Client" name="client" class="sm:col-span-2">
              <RecordPicker v-model="draft.client" kind="clients" label="Select a client" />
            </UFormField>
            <template v-if="kind === 'tasks'">
              <UFormField label="Contact" name="contact">
                <RecordPicker v-model="draft.person" kind="contacts" label="Select a contact" />
              </UFormField>
              <UFormField label="Assignee" name="assignee">
                <USelect v-model="draft.assignee" :items="people" :loading="team.isFetching.value" class="w-full" />
                <OpsState v-if="team.error.value" :error="team.error.value" @retry="team.refresh()" />
              </UFormField>
            </template>
          </div>
          <UFormField :label="kind === 'tasks' ? 'Description' : 'Notes'" name="notes">
            <MentionComposer v-model="draft.text" :rows="4" :maxlength="12000"
              :aria-label="kind === 'tasks' ? 'Description' : 'Notes'" placeholder="Markdown · Type @ to mention a record" />
          </UFormField>
        </fieldset>
        <UAlert v-if="error" role="alert" :title="error" color="error" variant="soft" />
        <div class="flex justify-end gap-2">
          <UButton label="Cancel" color="neutral" variant="outline" :disabled="busy" @click="emit('close')" />
          <ShortcutHint shortcut="Enter" text="Save">
            <UButton type="submit" :label="record ? 'Save' : fromDirectory ? 'Add to clients' : 'Create'" :loading="busy || source.isFetching.value" :disabled="fromDirectory ? !source.data.value : !draft.name.trim()" />
          </ShortcutHint>
        </div>
      </form>
    </template>
  </OpsModal>
</template>
