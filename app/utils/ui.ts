import type { Entry } from '#shared/records'

export const sections = {
  tasks: { title: 'Tâches', newLabel: 'Nouvelle tâche', icon: 'i-lucide-list-checks', empty: 'Créez une tâche pour préparer la prochaine action.' },
  clients: { title: 'Clients', newLabel: 'Nouveau client', icon: 'i-lucide-building-2', empty: 'Ajoutez un client pour regrouper ses contacts et ses tâches.' },
  organizations: { title: 'Organisations', newLabel: 'Nouvelle organisation', icon: 'i-lucide-building', empty: 'Ajoutez une organisation, même en dehors de votre portefeuille.' },
  contacts: { title: 'Contacts', newLabel: 'Nouveau contact', icon: 'i-lucide-contact-round', empty: 'Ajoutez un contact pour retrouver ses coordonnées.' },
}
export const labels = {
  prospect: 'Prospect', active: 'Actif', archived: 'Archivé',
  open: 'À faire', in_progress: 'En cours', done: 'Terminée',
}
export function entryName(entry: Entry) {
  return entry.kind === 'tasks' ? entry.title : entry.name
}
export function errorText(error: unknown) {
  const err = error as { data?: { data?: { message?: string }, message?: string }, message?: string }
  return err?.data?.data?.message || err?.data?.message || err?.message || 'Échec de la requête.'
}
export function dateLabel(iso: string) {
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(iso))
}
