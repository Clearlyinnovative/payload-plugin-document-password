/**
 * Helper exports for document password protection (Local API / Next.js).
 */
export {
  getPasswordGatedDoc,
  type GetPasswordGatedDocArgs,
} from './getPasswordGatedDoc.js'
export {
  findPasswordGated,
  findPasswordGatedByID,
  type FindPasswordGatedBaseArgs,
  type PasswordGatedPayload,
} from './findPasswordGated.js'
