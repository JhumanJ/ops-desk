import { meetingKindLabels, meetingKinds, type MeetingKind, type MeetingOptions, type MeetingRef } from '#shared/meetings'

export const meetingIcons: Record<MeetingKind, string> = {
  meeting: 'i-lucide-calendar-days',
  call: 'i-lucide-phone',
  update: 'i-lucide-list-checks',
  other: 'i-lucide-messages-square',
}

export const meetingKindOptions = meetingKinds.map(value => ({
  value, label: meetingKindLabels[value], icon: meetingIcons[value],
}))

export const meetingRelations = [
  { key: 'organizations', input: 'organization_ids', filter: 'organization_id', label: 'Organizations', singular: 'Organization or client', icon: 'i-lucide-building' },
  { key: 'contacts', input: 'contact_ids', filter: 'contact_id', label: 'People', singular: 'Person', icon: 'i-lucide-contact-round' },
  { key: 'participants', input: 'participant_ids', filter: 'participant_id', label: 'Team', singular: 'Team member', icon: 'i-lucide-users' },
  { key: 'tasks', input: 'task_ids', filter: 'task_id', label: 'Tasks', singular: 'Task', icon: 'i-lucide-list-checks' },
] as const

export function meetingResourceLink(kind: keyof MeetingOptions, item: MeetingRef) {
  return '/' + (kind === 'participants' ? 'members' : kind) + '/' + item.id
}

export function today() {
  // Keep the API date in ISO order regardless of the browser’s regional settings.
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date())
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)!.value).join('-')
}

export function monthLabel(date: string) {
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(date))
}

export function meetingDuration(minutes?: number | null) {
  if (!minutes) return ''
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return [hours && hours + ' h', rest && rest + ' min'].filter(Boolean).join(' ')
}

export function shiftMeetingMonth(month: string, delta: number) {
  const date = new Date(month + '-01')
  date.setUTCMonth(date.getUTCMonth() + delta)
  return date.toISOString().slice(0, 7)
}

export function meetingMonthRange(month: string) {
  const from = month + '-01'
  const end = new Date(from)
  end.setUTCMonth(end.getUTCMonth() + 1, 0)
  return { from, to: end.toISOString().slice(0, 10) }
}
