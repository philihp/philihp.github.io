import { Layout, Navbar, ThemeSwitch } from 'nextra-theme-blog'
import { Head, Search } from 'nextra/components'
import { getPageMap } from 'nextra/page-map'
import Script from 'next/script'
import 'nextra-theme-blog/style.css'
import './html4.css'
import './globals.css'
import './color-scheme/browser.css'
import './color-scheme/settings.css'
import './color-scheme/site.css'
import { BOOT_SCRIPT, DEFAULT_SCHEME } from './color-scheme/schemes.js'
import { Settings } from './color-scheme/settings.jsx'
import { PUBLICATION_URI } from './standard-site.js'

const SITE_URL = 'https://www.philihp.com'

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'Philihp Busby',
    template: '%s – Philihp Busby'
  },
  description: 'Via the mind and mechanism of Philihp Busby.',
  alternates: {
    types: {
      'application/rss+xml': `${SITE_URL}/feed.xml`
    }
  }
}

const SOCIAL = [
  ['GitHub', 'https://github.com/philihp'],
  ['Bluesky', 'https://bsky.app/profile/philihp.com'],
  ['LinkedIn', 'https://linkedin.com/in/philihp'],
  ['Instagram', 'https://instagram.com/philihp'],
  ['Keybase', 'https://keybase.io/philihp']
]

export default async function RootLayout({ children }) {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA

  return (
    <html lang="en" data-scheme={DEFAULT_SCHEME} suppressHydrationWarning>
      <Head>
        <link rel="site.standard.publication" href={PUBLICATION_URI} />
        <link
          rel="preload"
          href="/assets/fonts/cmunrm.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link rel="stylesheet" href="/assets/fonts/fonts.css" precedence="default" />
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
      </Head>
      <Script id="theme-cookie-sync" strategy="beforeInteractive">{`(function(){
  var KEY='theme',COOKIE='x-theme',MAX=3600;
  function read(){var m=document.cookie.match(/(?:^|;\\s*)x-theme=([^;]*)/);return m?decodeURIComponent(m[1]):null;}
  function write(v){document.cookie=COOKIE+'='+encodeURIComponent(v)+'; path=/; max-age='+MAX+'; samesite=lax';}
  var saved=read();
  if(saved){try{localStorage.setItem(KEY,saved);}catch(e){}write(saved);}
  var _set=Storage.prototype.setItem;
  Storage.prototype.setItem=function(k,v){_set.call(this,k,v);if(this===localStorage&&k===KEY)write(v);};
})();`}</Script>
      <Script id="in-app-browser-redirect" strategy="beforeInteractive">
        {`(function () {
  // Redirect visitors arriving from the Instagram or Facebook in-app
  // browsers (which break many web features) over to Bluesky.
  var ua = navigator.userAgent || "";
  if (/Instagram|FBAN|FBAV|FB_IAB/.test(ua)) {
    window.location.replace("https://bsky.app/profile/philihp.com");
  }
})();`}
      </Script>
      <body>
        <Layout>
          <Navbar pageMap={await getPageMap()}>
            <Search placeholder="Search" />
            <ThemeSwitch />
          </Navbar>

          {children}

          <footer data-pagefind-ignore="all">
            <hr />
            {/* A <div>, because a <p> cannot contain the <dialog> of Settings. */}
            <div>
              {SOCIAL.map(([name, href]) => (
                <span key={href}>
                  <a href={href} rel="me">
                    {name}
                  </a>
                  {' | '}
                </span>
              ))}
              <a href="/feed.xml">RSS</a>
              {' | '}
              <Settings />
            </div>
            <address>
              {sha ? (
                <>
                  Built from{' '}
                  <a
                    href={`https://github.com/philihp/philihp.github.io/tree/${sha}`}
                  >
                    {sha.slice(0, 8)}
                  </a>{' '}
                </>
              ) : null}
              <a href="https://creativecommons.org/licenses/by/4.0/">
                CC BY 4.0
              </a>{' '}
              — with love from San Francisco.
            </address>
          </footer>
        </Layout>
      </body>
    </html>
  )
}
