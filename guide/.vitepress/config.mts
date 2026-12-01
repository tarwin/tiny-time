// The Tiny Time user guide. Built and published to the microsite at
// apps.tarwin.art/tiny-time/docs/ by scripts/publish-docs.sh; preview with
// `npm run dev` in guide/.
import { defineConfig } from 'vitepress';
import markdownExtras from './markdown';

export default defineConfig({
  title: 'Tiny Time Guide',
  description: 'How to use Tiny Time, a time tracker for the menu bar or system tray on macOS, Windows and Linux.',
  base: '/tiny-time/docs/',
  lang: 'en',
  cleanUrls: true,
  // ::: tabs / pagelink / download / carousel / embed, image captions + zoom
  markdown: { config: markdownExtras },
  lastUpdated: false,
  head: [
    ['link', { rel: 'icon', href: '/tiny-time/docs/icon.png', type: 'image/png' }],
    ['link', { rel: 'preconnect', href: 'https://fonts.googleapis.com' }],
    ['link', { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' }],
    [
      'link',
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700&family=JetBrains+Mono:wght@400;600&display=swap',
      },
    ],
  ],
  themeConfig: {
    logo: '/icon.png',
    // The logo and title lead back to the app's page on the main site.
    logoLink: { link: 'https://apps.tarwin.art/tiny-time/', target: '_self' },
    siteTitle: 'Tiny Time',
    nav: [{ text: 'Download', link: 'https://apps.tarwin.art/tiny-time/' }],
    sidebar: [
      {
        text: 'Start here',
        items: [
          { text: 'Getting started', link: '/' },
          { text: 'The menu bar and popover', link: '/popover' },
        ],
      },
      {
        text: 'Tracking',
        items: [
          { text: 'Tracking time', link: '/tracking' },
          { text: 'The timesheet', link: '/timesheet' },
          { text: 'Clients, projects and tasks', link: '/clients-projects-tasks' },
        ],
      },
      {
        text: 'Billing',
        items: [
          { text: 'Reports', link: '/reports' },
          { text: 'Invoices', link: '/invoices' },
          { text: 'Billing from India', link: '/india' },
        ],
      },
      {
        text: 'More',
        items: [
          { text: 'Harvest import and export', link: '/harvest' },
          { text: 'Settings', link: '/settings' },
          { text: 'Keyboard shortcuts', link: '/shortcuts' },
        ],
      },
    ],
    search: { provider: 'local' },
    socialLinks: [{ icon: 'github', link: 'https://github.com/tarwin/tiny-time' }],
    outline: { level: [2, 3], label: 'On this page' },
    docFooter: { prev: 'Previous', next: 'Next' },
    footer: { message: 'Tiny Time is free, by Tarwin Stroh-Spijer.' },
  },
});
