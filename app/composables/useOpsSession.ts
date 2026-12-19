interface Session {
  id: string
  name: string
  email: string
  is_admin: boolean
  session_id: string
}

export function useOpsSession() {
  return useState<Session | null>('ops-session', () => null)
}
