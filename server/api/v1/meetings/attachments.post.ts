import { uploadFile } from '../../../domain/meeting-files'
import { requireActor } from '../../../utils/auth'
import { failure } from '../../../utils/request'

export default defineEventHandler(async event => {
  const actor = await requireActor(event, 'write')
  const parts = await readMultipartFormData(event)
  const file = parts?.[0]
  if (!file?.filename || file.name !== 'file' || parts?.length !== 1) failure(422, 'Un fichier est requis.')
  const result = await uploadFile(actor, file.filename, file.data)
  setResponseStatus(event, 201)
  return result
})
