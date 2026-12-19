import type { Entry } from '#shared/records'

export const sections = {
  tasks: { title: 'Tasks', newLabel: 'New task', icon: 'i-lucide-list-checks', empty: 'Create a task to plan your next step.' },
  clients: { title: 'Clients', newLabel: 'New client', icon: 'i-lucide-building-2', empty: 'Add a client to keep their contacts and tasks together.' },
  organizations: { title: 'Organizations', newLabel: 'New organization', icon: 'i-lucide-building', empty: 'Add an organization, even if it isn’t a client.' },
  contacts: { title: 'Contacts', newLabel: 'New contact', icon: 'i-lucide-contact-round', empty: 'Add a contact to keep their details handy.' },
}
export const labels = {
  prospect: 'Prospect', active: 'Active', archived: 'Archived',
  open: 'To do', in_progress: 'In progress', done: 'Completed',
}
export function entryName(entry: Entry) {
  return entry.kind === 'tasks' ? entry.title : entry.name
}
export function errorText(error: unknown) {
  const err = error as { data?: { data?: { message?: string }, message?: string }, message?: string }
  return err?.data?.data?.message || err?.data?.message || err?.message || 'Request failed.'
}
export function dateLabel(iso: string) {
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(iso))
}
