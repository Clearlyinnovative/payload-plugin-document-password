import { describe, expect, it } from 'vitest'
import {
  decryptDocumentFields,
  decryptFieldValue,
  encryptDocumentFields,
  encryptFieldValue,
  isEncryptedFieldValue,
} from '../../src/crypto/fieldCrypto.js'

const SECRET = 'field-crypto-test-secret'

describe('fieldCrypto', () => {
  it('round-trips plaintext', () => {
    const cipher = encryptFieldValue('Top secret copy', SECRET)
    expect(isEncryptedFieldValue(cipher)).toBe(true)
    expect(cipher).not.toContain('Top secret')
    expect(decryptFieldValue(cipher, SECRET)).toBe('Top secret copy')
  })

  it('encryptDocumentFields only touches listed fields', () => {
    const doc = encryptDocumentFields(
      { title: 'Public', body: 'Secret body', id: '1' },
      ['body'],
      SECRET,
    )
    expect(doc['title']).toBe('Public')
    expect(isEncryptedFieldValue(String(doc['body']))).toBe(true)
    const plain = decryptDocumentFields(doc, ['body'], SECRET)
    expect(plain['body']).toBe('Secret body')
  })
})
