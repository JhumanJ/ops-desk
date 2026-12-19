import { z } from 'zod'
import { resources } from './records'

export const liveResources = [...resources, 'members', 'meetings'] as const
const reference = z.strictObject({
  id: z.uuid(), taskId: z.uuid().optional(), memberId: z.uuid().optional(), clientId: z.uuid().optional(), contactId: z.uuid().optional(),
})
export const invalidation = z.strictObject({
  resource: z.enum(liveResources),
  current: reference.optional(),
  previous: reference.optional(),
})
export type LiveInvalidation = z.infer<typeof invalidation>
