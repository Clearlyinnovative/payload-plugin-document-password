/**
 * Intentionally unsafe public loader.
 */

/**
 * @param {{ findByID: (args: Record<string, unknown>) => Promise<Record<string, unknown>> }} payload
 * @param {string} id
 */
export async function loadPublicPage(payload, id) {
  const doc = await payload.findByID({
    collection: 'pages',
    id,
  })
  return doc
}
