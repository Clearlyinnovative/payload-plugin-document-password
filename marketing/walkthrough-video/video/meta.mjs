export const meta = {
  title: 'Password-protect a single page in Payload CMS 3 (full walkthrough)',
  description: `Lock one document in Payload CMS 3 without locking the whole collection. This walkthrough shows the admin panel, the visitor's lock screen, unlock cookies, editor access, share links, field encryption, public fields, drafts and versions, rate limiting, Next.js gated loaders and the security doctor.

Why we built this: Payload's access control is per-user login, with no built-in way to put one shared password on a single document for visitors without an account. An older password plugin was built for Payload 0.x, not Payload 3. Site-wide gates (basic auth, whole-deployment or static-file protection) don't lock one CMS document, and a front-end-only lock leaves the content readable through REST and GraphQL. This plugin enforces the lock in Payload itself: REST, GraphQL, the Local API, versions, relationships and populated joins, with a 400 on filtering by hidden fields.

Install: npm install @clearlyinnovative/payload-plugin-document-password
(or: pnpm add @clearlyinnovative/payload-plugin-document-password)
npm: https://www.npmjs.com/package/@clearlyinnovative/payload-plugin-document-password

Requires Node.js 20+ and Payload 3. Media and file URLs are not protected.`,
  cta: 'Questions or a demo: info@clearlyinnovative.com',
  tags: ['Payload CMS', 'PayloadCMS 3', 'password protect page', 'headless CMS', 'Next.js', 'document password', 'Payload plugin', 'access control', 'content embargo', 'share links', 'TypeScript'],
}
