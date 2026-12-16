// `password` is a write-only input: the plugin hashes it, enables protection
// and bumps the version. It is never stored or returned.
await payload.update({
  collection: 'pages',
  id,
  data: { passwordProtection: { password: 'new-pass' } },
})

// Remove protection; bumps the version so old unlock cookies stop working.
await payload.update({
  collection: 'pages',
  id,
  data: { passwordProtection: { password: '' } },
})
// api/fields.md:29
export {}
