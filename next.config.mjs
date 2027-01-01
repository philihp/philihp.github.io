import fs from 'node:fs'
import nextra from 'nextra'
import {
  headers as waybackHeaders,
  waybackRewrites
} from './scripts/wayback.mjs'

const redirects = JSON.parse(
  fs.readFileSync(new URL('./redirects.json', import.meta.url), 'utf8')
)

const withNextra = nextra({
  defaultShowCopyCode: true,
  readingTime: true,
  search: {
    codeblocks: false
  }
})

export default withNextra({
  reactStrictMode: true,
  cleanDistDir: true,
  async redirects() {
    return redirects
  },
  async rewrites() {
    return {
      // The archive of philihp.com from 1999 to 2006 at /wayback.
      afterFiles: waybackRewrites()
    }
  },
  async headers() {
    return [
      {
        // The font files never change.
        source: '/assets/fonts/:file(.*\\.(?:woff2|otf))',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }
        ]
      },
      {
        // Legacy short links under /i are plain-text payloads.
        source: '/i/:path*',
        headers: [{ key: 'Content-Type', value: 'text/plain; charset=utf-8' }]
      },
      {
        // NIP-05 identifier file needs to be readable cross-origin.
        source: '/.well-known/nostr.json',
        headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }]
      },
      // The /wayback archive is dark launched: keep it out of search engines.
      ...waybackHeaders()
    ]
  }
})
