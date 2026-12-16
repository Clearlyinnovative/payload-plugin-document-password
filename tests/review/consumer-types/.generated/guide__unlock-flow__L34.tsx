await fetch(`/api/pages/${id}/unlock`, {
  method: 'POST',
  credentials: 'include',
  headers: {
    'Content-Type': 'application/json',
    // Browser sets Origin automatically on same-origin POSTs.
  },
  body: JSON.stringify({ password }),
})
// then reload / refetch the document
// guide/unlock-flow.md:34
export {}
