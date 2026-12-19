export function directoryChanges<T extends object>(data: T, original?: T) {
  if (!original) return data
  return Object.fromEntries(Object.entries(data).filter(([key, value]) => {
    const previous = original[key as keyof T]
    if (!Array.isArray(value) || !Array.isArray(previous)) return value !== previous
    return value.length !== previous.length || value.some((entry, index) =>
      entry !== previous[index],
    )
  }))
}
