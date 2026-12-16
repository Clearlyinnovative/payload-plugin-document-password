/**
 * Derives which top-level fields a locked-document stub must still carry so
 * GraphQL non-null types resolve, using the smallest honest empty value.
 * Optional fields, numbers, dates, selects and timestamps are never faked:
 * they are omitted from the stub (null in GraphQL).
 */
import type { StubField } from './resolvedOptions.js'

type FieldLike = {
  type?: string
  name?: string
  required?: boolean
  hasMany?: boolean
  fields?: FieldLike[]
  tabs?: Array<{ name?: string; fields?: FieldLike[] }>
}

/** String-valued field types that GraphQL exposes as `String!` when required. */
const STRING_TYPES = new Set(['text', 'textarea', 'email', 'code'])

/**
 * Lists required top-level string / array fields of a collection.
 *
 * @param fields - Collection field configs.
 * @param publicFields - Fields that are copied through unredacted instead.
 * @returns Fields the stub must carry, with their empty value.
 */
export function collectRequiredStubFields(
  fields: unknown,
  publicFields: readonly string[] = [],
): StubField[] {
  const out: StubField[] = []
  const skip = new Set(publicFields)
  const visit = (list: FieldLike[] | undefined): void => {
    for (const f of list ?? []) {
      if (f === null || typeof f !== 'object') continue
      if (f.type === 'tabs') {
        for (const tab of f.tabs ?? []) {
          // Named tabs are groups (nullable object); only unnamed tabs flatten.
          if (typeof tab.name !== 'string' || tab.name.length === 0) visit(tab.fields)
        }
        continue
      }
      if (typeof f.name !== 'string' || f.name.length === 0) {
        if (Array.isArray(f.fields)) visit(f.fields)
        continue
      }
      if (f.required !== true || skip.has(f.name)) continue
      if (f.type !== undefined && STRING_TYPES.has(f.type) && f.hasMany !== true) {
        out.push({ name: f.name, empty: '' })
      } else if (f.type === 'array' || f.type === 'blocks' || (f.type !== undefined && STRING_TYPES.has(f.type))) {
        out.push({ name: f.name, empty: [] })
      }
    }
  }
  visit(Array.isArray(fields) ? (fields as FieldLike[]) : undefined)
  return out
}

/**
 * Lists the top-level field names addressable on a document, flattening
 * unnamed layout containers (row, collapsible, unnamed tabs).
 *
 * @param fields - Collection field configs.
 */
export function collectTopLevelFieldNames(fields: unknown): Set<string> {
  const out = new Set<string>()
  const visit = (list: FieldLike[] | undefined): void => {
    for (const f of list ?? []) {
      if (f === null || typeof f !== 'object') continue
      if (f.type === 'tabs') {
        for (const tab of f.tabs ?? []) {
          if (typeof tab.name === 'string' && tab.name.length > 0) out.add(tab.name)
          else visit(tab.fields)
        }
      } else if (typeof f.name === 'string' && f.name.length > 0) {
        out.add(f.name)
      } else if (Array.isArray(f.fields)) {
        visit(f.fields)
      }
    }
  }
  visit(Array.isArray(fields) ? (fields as FieldLike[]) : undefined)
  return out
}
