import type { z } from 'zod'
import type { fileSchema } from './meetings'

export type InlineFile = z.infer<typeof fileSchema>
export const maxMeetingFileSize = 100 * 1024 * 1024
export const inlineFileUrl = (id: string) => '/api/v1/inline/attachments/' + id
