// Only these top-level items appear in the navbar. Every year folder
// (2004, 2005, …) is intentionally left out so it stays out of the nav. So is
// /lightning, which is still a page.
export default {
  index: {
    type: 'page',
    title: 'Blog',
    href: '/'
  },
  about: {
    type: 'page',
    title: 'About'
  },
  pgp: {
    type: 'page',
    title: 'PGP'
  },
  projects: {
    type: 'page',
    title: 'Projects',
    href: '/projects'
  },
  toys: {
    type: 'menu',
    title: 'Apps',
    items: {
      overview: { title: 'Overview', href: '/apps' },
      sun: { title: 'Sun', href: '/apps/sun' },
      moon: { title: 'Moon', href: '/apps/moon' },
      trees: { title: 'Trees', href: '/apps/trees' }
    }
  }
}
