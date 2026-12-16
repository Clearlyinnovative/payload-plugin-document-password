---
layout: home
hero:
  name: Document Password
  text: Lock one page. Leave the rest open.
  tagline: A Payload CMS plugin that lets editors put a password on a single document — embargo pages, client previews, or anything that should stay private until you say so.
  actions:
    - theme: brand
      text: Get started
      link: /guide/introduction
    - theme: alt
      text: API reference
      link: /api/
    - theme: alt
      text: Security model
      link: /security/
features:
  - title: Lock only what needs it
    details: Turn the plugin on for a collection once. Editors pick which documents get a password. Everything else stays public as usual.
  - title: Locked until unlocked
    details: Visitors see a locked stub until they enter the right password. Changing the password ends old access. Per-document rate limits and an Origin allow-list protect the unlock endpoint.
  - title: Fits your Next.js site
    details: Drop-in unlock form, helpers for App Router pages, and a doctor tool that catches public routes that forgot to check the lock.
  - title: Extras when you need them
    details: Temporary share links for reviewers, optional field encryption, Redis-friendly rate limiting, and a password panel already in the admin UI.
---

<div class="doc-stat-grid">
  <div class="doc-stat"><strong>Payload 3</strong><span>Built for</span></div>
  <div class="doc-stat"><strong>4</strong><span>Package entry points</span></div>
  <div class="doc-stat"><strong>scrypt + HMAC</strong><span>Hashed passwords, signed cookies</span></div>
  <div class="doc-stat"><strong>MIT</strong><span>License</span></div>
</div>

## How it works

```mermaid
flowchart LR
  subgraph Admin
    E[Editor sets a password on one document]
  end
  subgraph Plugin
    H[Store a secure hash]
    G[Block public reads]
    U[Check password on unlock]
  end
  subgraph Visitor
    R[Sees locked page]
    C[Enters password]
    F[Sees full content]
  end
  E --> H
  R --> G
  C --> U
  U -->|Remember unlock| C
  C --> F
  F --> G
```

## Where to go next

| Goal | Page |
| --- | --- |
| Install and set up | [Guide → Install](/guide/install) |
| How unlock works for visitors | [Guide → Unlock flow](/guide/unlock-flow) |
| Wire a Next.js public page | [Guide → Next.js](/guide/nextjs) |
| Multi-instance rate limiting | [Recipe → Redis](/recipes/redis) |
| Check your app before ship | [Guide → Doctor](/guide/doctor) |
| Full API list | [API reference](/api/) |
