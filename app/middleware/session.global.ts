export default defineNuxtRouteMiddleware(async to => {
  if (['/login', '/activation'].includes(to.path)) return
  const session = useOpsSession()
  if (!session.value) {
    try {
      session.value = await useRequestFetch()('/api/auth/session')
    } catch (error) {
      if ((error as { statusCode?: number }).statusCode !== 401) throw error
      return navigateTo({ path: '/login', query: { next: to.fullPath } })
    }
  }
})
