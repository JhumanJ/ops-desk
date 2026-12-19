import { createError, readBody, type H3Event } from 'h3'
import type { ZodType, output } from 'zod'

export function failure(statusCode: number, message: string): never {
  throw createError({ statusCode, message, data: { message } })
}

export function parse<T extends ZodType>(schema: T, input: unknown): output<T> {
  const value = schema.safeParse(input)
  if (value.success) return value.data
  const issue = value.error.issues[0]
  failure(422, 'Valeur invalide pour ' + (issue?.path.join('.') || 'la requête') + '.')
}

export async function body<T extends ZodType>(event: H3Event, schema: T): Promise<output<T>> {
  return parse(schema, await readBody(event))
}
