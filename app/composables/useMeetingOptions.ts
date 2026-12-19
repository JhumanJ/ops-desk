import type { MeetingOptions } from '#shared/meetings'

export function useMeetingOptions() {
  const request = useRequestFetch()
  return useOpsQuery(
    ['meetings', 'options'],
    signal => request<MeetingOptions>('/api/v1/meetings/options', { signal }),
  )
}
