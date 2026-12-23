import { defineConfig } from 'vitepress'
import { withMermaid } from 'vitepress-plugin-mermaid'

/**
 * GitHub Pages project sites live at /<repo>/.
 * Override with DOCS_BASE=/ for a custom domain or user site root.
 */
const base = process.env.DOCS_BASE ?? '/payload-plugin-document-password/'

/**
 * Google Analytics 4, inlined on every page. Nothing loads or is sent on localhost. The first page
 * view comes from gtag's `config`; `window.gaPageView`, called by the theme after each client-side
 * route change, sends one more whenever the path changed. History-based page views must therefore
 * stay off in the GA4 property, or route changes count twice.
 */
const analytics = `(function(){
var id='G-ZYTT7CRTH8',h=location.hostname;
if(!h||h==='localhost'||h==='127.0.0.1'||h==='[::1]')return;
window.dataLayer=window.dataLayer||[];
function gtag(){window.dataLayer.push(arguments)}
var last=location.pathname;
window.gaPageView=function(){
if(location.pathname===last)return;
last=location.pathname;
gtag('event','page_view',{page_location:location.href,page_title:document.title});
};
gtag('js',new Date());
gtag('config',id);
var s=document.createElement('script');
s.async=true;
s.src='https://www.googletagmanager.com/gtag/js?id='+id;
document.head.appendChild(s);
})();`

export default withMermaid(
  defineConfig({
    title: 'Document Password',
    description:
      'Payload CMS 3 per-document password protection — hashed secrets, signed unlock cookies, gated Local API.',
    base,
    cleanUrls: true,
    lastUpdated: true,
    // Allow localhost URLs in the local-dev guide (sandbox, not published pages).
    ignoreDeadLinks: [/^https?:\/\/localhost/],
    head: [
      ['script', {}, analytics],
      ['meta', { name: 'theme-color', content: '#0f2744' }],
      ['meta', { property: 'og:type', content: 'website' }],
      ['meta', { property: 'og:title', content: 'Payload Document Password Plugin' }],
      ['meta', { property: 'og:description', content: 'Payload CMS 3 per-document password protection. Lock just one page.' }],
      ['meta', { property: 'og:url', content: 'https://clearlyinnovative.github.io/payload-plugin-document-password/' }],
      ['meta', { property: 'og:image', content: 'https://clearlyinnovative.github.io/payload-plugin-document-password/og-image.png' }],
      ['meta', { property: 'og:image:width', content: '1200' }],
      ['meta', { property: 'og:image:height', content: '630' }],
      ['meta', { property: 'og:image:alt', content: 'Lock just one page: per-document passwords for Payload CMS 3' }],
      ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
      ['meta', { name: 'twitter:title', content: 'Payload Document Password Plugin' }],
      ['meta', { name: 'twitter:description', content: 'Payload CMS 3 per-document password protection. Lock just one page.' }],
      ['meta', { name: 'twitter:image', content: 'https://clearlyinnovative.github.io/payload-plugin-document-password/og-image.png' }],
    ],
    themeConfig: {
      logo: undefined,
      siteTitle: 'Document Password',
      nav: [
        { text: 'Guide', link: '/guide/introduction' },
        { text: 'Recipes', link: '/recipes/redis' },
        { text: 'Security', link: '/security/' },
        { text: 'API', link: '/api/' },
        {
          text: '0.1.2',
          items: [
            { text: 'Changelog', link: '/changelog' },
            { text: 'Migration', link: '/migration' },
          ],
        },
      ],
      sidebar: {
        '/guide/': [
          {
            text: 'Guide',
            items: [
              { text: 'Introduction', link: '/guide/introduction' },
              { text: 'Install', link: '/guide/install' },
              { text: 'Configuration', link: '/guide/configuration' },
              { text: 'Unlock flow', link: '/guide/unlock-flow' },
              { text: 'Next.js & Local API', link: '/guide/nextjs' },
              { text: 'Security doctor', link: '/guide/doctor' },
              { text: 'Local development', link: '/guide/development' },
            ],
          },
        ],
        '/recipes/': [
          {
            text: 'Recipes',
            items: [
              { text: 'Redis rate limiting', link: '/recipes/redis' },
              { text: 'Field encryption', link: '/recipes/encrypt-fields' },
              { text: 'Share links', link: '/recipes/share-links' },
              { text: 'Admin UI', link: '/recipes/admin' },
            ],
          },
        ],
        '/security/': [
          {
            text: 'Security',
            items: [
              { text: 'Threat model & controls', link: '/security/' },
              { text: 'Comparison matrix', link: '/security/comparison' },
            ],
          },
        ],
        '/api/': [
          {
            text: 'API reference',
            items: [
              { text: 'Overview', link: '/api/' },
              { text: 'Plugin', link: '/api/plugin' },
              { text: 'Helpers & gate', link: '/api/helpers' },
              { text: 'Endpoints', link: '/api/endpoints' },
              { text: 'Crypto & cookies', link: '/api/crypto' },
              { text: 'Rate limit', link: '/api/rate-limit' },
              { text: 'Share links', link: '/api/share' },
              { text: 'Fields', link: '/api/fields' },
              { text: 'Client', link: '/api/client' },
              { text: 'Next.js', link: '/api/next' },
              { text: 'Admin', link: '/api/admin' },
              { text: 'Types', link: '/api/types' },
            ],
          },
        ],
      },
      socialLinks: [
        {
          icon: 'github',
          link: 'https://github.com/clearlyinnovative/payload-plugin-document-password',
        },
      ],
      search: {
        provider: 'local',
      },
      footer: {
        message: 'MIT Licensed',
        copyright:
          'Per-document password protection for Payload CMS 3 — Clearly Innovative',
      },
      outline: [2, 3],
    },
    markdown: {
      theme: {
        light: 'github-light',
        dark: 'github-dark',
      },
    },
    mermaid: {
      theme: 'neutral',
    },
  }),
)
