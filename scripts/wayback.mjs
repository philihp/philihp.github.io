// Builds the archive of philihp.com from 1999 to 2006 from the raw Wayback
// Machine captures. The `prebuild` and `predev` steps run it:
//
//   node scripts/wayback.mjs
//
// Input:  archive/philihp.com/manifest.json and archive/philihp.com/captures/
// Output: public/wayback/  (served at /wayback, see next.config.mjs)
//
// The /wayback pages are dark launched: no navigation, sitemap, feed or
// search index links to them, and each response has the header
// `X-Robots-Tag: noindex, nofollow`.

import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import {
  concat,
  endsWith,
  filter,
  forEach,
  join,
  map,
  pipe,
  prop,
  propEq,
  reduceBy,
  replace,
  sortBy,
  test,
  toLower,
  values
} from 'ramda'

export const PREFIX = '/wayback'

const ROOT = path.resolve(import.meta.dirname, '..')
const ARCHIVE = path.join(ROOT, 'archive', 'philihp.com')
const OUTPUT = path.join(ROOT, 'public', 'wayback')

// Captures from this time on are not the 1999–2006 site.
const CUTOFF = '20070101000000'

// From mid-2004 the server sent this moiré front page for all paths.
const MOIRE = '20040525023808'

const ERA_NOTES = {
  20010302032019:
    'Philihpdotcom: white news page with updates, f-block, philes, resume, tutorials',
  20010331115702:
    'Black dHTML site with the fading nav bar (Internet Explorer only)',
  20010516021725: 'Black dHTML site, May 2001 update',
  20011130173150:
    'Navy menu site: Speek, Tutorials, Philes, Resume, Subsite, Aphiliates',
  20030606034542: 'Resume of Philip James Busby, NC State',
  20040525023808: 'Polar-space moiré from sin() and cos() round-off error',
  20051016191527: 'Web host placeholder (Ensim)',
  20061016072310: '"Almost There..." Z-machine applet (Zplet + hgg.z3)'
}

const ROBOTS = '<META NAME="robots" CONTENT="noindex, nofollow">'

// ---------- paths ----------

export const normPath = pipe(
  replace(/\?.*$/, ''),
  replace(/\/+$/, ''),
  p => p || '/'
)

// The file that holds a path. A folder path gets index.html.
export const relPath = p => {
  const segs = normPath(p).split('/').filter(Boolean)
  const last = segs.at(-1) ?? ''
  return [...segs, ...(last.includes('.') ? [] : ['index.html'])].join('/')
}

// The URL path (without the prefix) of the folder that holds index.html,
// or null when the file is not a folder index.
export const indexDir = rel =>
  rel === 'index.html'
    ? '/'
    : endsWith('/index.html', rel)
      ? `/${rel.slice(0, -'/index.html'.length)}`
      : null

// The URL path (without the prefix) that links to a file.
export const urlPath = rel => `/${rel.replace(/index\.html$/, '')}`

export const eraDate = ts =>
  `${ts.slice(0, 4)}-${ts.slice(4, 6)}-${ts.slice(6, 8)}`

const isText = test(/^text\/(html|css|plain)|javascript/)
const isHtml = test(/\.s?html?$/i)
const isCss = test(/\.css$/i)

// ---------- text changes ----------

// Make links to the old domain root-relative, so that they stay on this
// host. Links to other hosts (philihp.d2g.com, phora.net) do not change.
export const rewriteLinks = replace(
  /https?:\/\/(?:www\.)?philihp\.com(?::80)?(?:\/|(?=["'\s>)]|$))/gi,
  '/'
)

// Put the prefix in front of root-relative URLs:
//   1. unquoted URL attributes:      HREF=/philes/
//   2. quoted strings after = ( or , HREF="/philes/"  location='/insane/'
//   3. unquoted CSS url():           url(/grfx/bg.gif)
// Unquoted values after = or ( are not changed in general, because in
// JavaScript they can be regular expressions.
export const prefixLinks = prefix =>
  pipe(
    replace(
      /(\b(?:href|src|background|action|codebase|archive|lowsrc)\s*=\s*)\/(?!\/)/gi,
      `$1${prefix}/`
    ),
    replace(/([=(,]\s*)(["'])\/(?![/*])/g, `$1$2${prefix}/`),
    replace(/(url\(\s*)\/(?![/"'])/gi, `$1${prefix}/`)
  )

// A <base> tag keeps relative links correct when the URL has no trailing
// slash. Next.js removes the trailing slash from /wayback/drama/.
export const addBaseHref = href => html =>
  /<head[^>]*>/i.test(html)
    ? html.replace(/<head[^>]*>/i, m => `${m}\n<base href="${href}">`)
    : `<base href="${href}">\n${html}`

const baseFor = rel =>
  indexDir(rel) === '/' ? `${PREFIX}/` : `${PREFIX}${indexDir(rel)}/`

// Read and write as latin1, so that the original windows-1252 bytes do not
// change.
const latin1 = fn => buf => Buffer.from(fn(buf.toString('latin1')), 'latin1')

// ---------- modern browser support ----------

// The compatibility shim, scripts/wayback-compat.js, is served here.
export const COMPAT = `${PREFIX}/_compat.js`

const COLOR_PROPS =
  'color|background-color|border-color|border-(?:top|right|bottom|left)-color'

// Make the IE-era CSS valid for a modern browser:
//   1. quoted values:          top: '18px'        -> top: 18px
//   2. hex colors with no "#": color: 'FFFFFF'    -> color: #FFFFFF
//   3. the IE cursor name:     cursor: hand       -> cursor: pointer
//   4. IE transparency:        filter: alpha(opacity=75) -> also opacity: 0.75
// Use this only on CSS text. In JavaScript, rule 1 would change strings.
export const modernizeCss = pipe(
  replace(/(:\s*)'([^';{}\n]*)'/g, '$1$2'),
  replace(
    new RegExp(
      `(\\b(?:${COLOR_PROPS})\\s*:\\s*)([0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-z#])`,
      'gi'
    ),
    '$1#$2'
  ),
  replace(/(\bcursor\s*:\s*)hand\b/gi, '$1pointer'),
  replace(
    /\bfilter\s*:\s*alpha\(\s*opacity\s*=\s*(\d+)\s*\)\s*;?/gi,
    (m, n) => `${m.replace(/;$/, '')}; opacity: ${Number(n) / 100};`
  )
)

// Apply modernizeCss to the CSS in an HTML page: the <STYLE> elements and
// the double-quoted STYLE attributes.
export const modernizeHtmlCss = pipe(
  replace(
    /(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi,
    (_, open, css, close) => `${open}${modernizeCss(css)}${close}`
  ),
  replace(
    /(\bstyle\s*=\s*")([^"]*)(")/gi,
    (_, open, css, close) => `${open}${modernizeCss(css)}${close}`
  )
)

// Load the shim before the first inline script of the page.
export const addCompat = html =>
  /<head[^>]*>/i.test(html)
    ? html.replace(/<head[^>]*>/i, m => `${m}\n<script src="${COMPAT}"></script>`)
    : `<script src="${COMPAT}"></script>\n${html}`

const id = s => s

export const transformText = rel =>
  pipe(
    rewriteLinks,
    prefixLinks(PREFIX),
    isCss(rel) ? modernizeCss : id,
    isHtml(rel) ? pipe(modernizeHtmlCss, addCompat) : id,
    isHtml(rel) && indexDir(rel) ? addBaseHref(baseFor(rel)) : id
  )

// ---------- which captures to use ----------

const latestBy = key =>
  pipe(
    reduceBy(
      (best, c) => (!best || best.timestamp < c.timestamp ? c : best),
      null,
      key
    ),
    values
  )

// Select the front page of each era, and the newest copy of each other path.
export const plan = manifest => {
  const usable = manifest
    .filter(propEq(200, 'status'))
    .filter(c => c.timestamp < CUTOFF)
    // This capture is the robots.txt of archive.org, not of this site.
    .filter(c => c.path !== '/robots.txt')
    .filter(c => !c.path.includes('?'))

  const eras = pipe(
    filter(c => normPath(c.path) === '/'),
    sortBy(prop('timestamp'))
  )(usable)

  const moire = eras.find(propEq(MOIRE, 'timestamp'))

  const pages = pipe(
    filter(c => normPath(c.path) !== '/'),
    // The moiré page is real only at "/". Copies at other paths are removed.
    filter(c => !moire || c.sha1 !== moire.sha1),
    latestBy(c => toLower(normPath(c.path))),
    sortBy(prop('path'))
  )(usable)

  return { eras, pages }
}

export const eraRel = c => `eras/${eraDate(c.timestamp)}/index.html`

// The folder paths (without the prefix) that have an index.html.
export const indexDirs = ({ eras, pages }) =>
  pipe(
    map(pipe(prop('path'), relPath)),
    concat(map(eraRel, eras)),
    concat(['index.html']),
    map(indexDir),
    filter(Boolean),
    list => [...new Set(list)].sort()
  )(pages)

// ---------- Next.js routes ----------

// path-to-regexp gives these characters a special meaning.
const escapeSource = replace(/[:()*+?{}]/g, '\\$&')

// Next.js does not serve index.html for a folder in public/, so each folder
// gets a rewrite. All other paths below the prefix that are not files get
// the archive's not-found page. These are `afterFiles` rewrites: Next.js
// tries them after the files in public/ and before the [...mdxPath] route.
export const rewrites = dirs => [
  ...dirs.map(dir =>
    dir === '/'
      ? { source: PREFIX, destination: `${PREFIX}/index.html` }
      : {
          source: escapeSource(`${PREFIX}${dir}`),
          destination: escapeSource(`${PREFIX}${dir}/index.html`)
        }
  ),
  { source: `${PREFIX}/:path*`, destination: `${PREFIX}/404.html` }
]

export const headers = () =>
  [PREFIX, `${PREFIX}/:path*`].map(source => ({
    source,
    headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }]
  }))

export const readManifest = () =>
  JSON.parse(readFileSync(path.join(ARCHIVE, 'manifest.json'), 'utf8'))

export const waybackRewrites = () => rewrites(indexDirs(plan(readManifest())))

// ---------- pages that the build makes ----------

const escapeHtml = replace(
  /[&<>"]/g,
  ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]
)

const eraRow = c => ` <TR>
  <TD VALIGN="top"><A HREF="${PREFIX}/eras/${eraDate(c.timestamp)}/">${eraDate(c.timestamp)}</A></TD>
  <TD VALIGN="top">${escapeHtml(ERA_NOTES[c.timestamp] ?? '')}</TD>
 </TR>`

export const eraIndex = eras => `<HTML>
<HEAD>
<TITLE>PhilihpDotCom 1999-2006</TITLE>
${ROBOTS}
<META NAME="AUTHOR" CONTENT="Phil Busby">
</HEAD>
<BODY BGCOLOR="#FFFFFF">
<FONT SIZE="+3"><I>Philihpdotcom</I></FONT><BR>
<FONT SIZE="-1">philihp.com as the Wayback Machine saw it, 1999&ndash;2006</FONT>
<BR><BR>
<TABLE CELLPADDING="4" CELLSPACING="0" BORDER="0">
${join('\n', map(eraRow, eras))}
</TABLE>
<BR>
<FONT SIZE="-1">
Each date shows the front page from that capture. Links go to the newest copy of each page
that the archive kept from before 2007. When a page was not archived, you get a note with a
link to the Wayback Machine.<BR><BR>
<A HREF="${PREFIX}/archived.html">every archived page</A> &nbsp;|&nbsp; <A HREF="/">philihp.com today</A>
</FONT>
</BODY>
</HTML>
`

const pageRow = c =>
  `<A HREF="${PREFIX}${urlPath(relPath(c.path))}">${escapeHtml(normPath(c.path))}</A> &nbsp; <FONT COLOR="#999999">${eraDate(c.timestamp)} ${escapeHtml(c.mime)}</FONT><BR>`

export const archivedList = pages => `<HTML>
<HEAD><TITLE>PhilihpDotCom - archived pages</TITLE>
${ROBOTS}
</HEAD>
<BODY BGCOLOR="#FFFFFF">
<FONT SIZE="+2"><I>archived pages</I></FONT> &nbsp; <A HREF="${PREFIX}/">[ eras ]</A><BR><BR>
<FONT SIZE="-1">
${join('\n', map(pageRow, pages))}
</FONT>
</BODY>
</HTML>
`

export const notFound = paths => `<HTML>
<HEAD><TITLE>PhilihpDotCom - not archived</TITLE>
${ROBOTS}
</HEAD>
<BODY BGCOLOR="#FFFFFF">
<FONT SIZE="+2"><I>not archived</I></FONT><BR><BR>
<FONT SIZE="-1">
The Wayback Machine did not keep a copy of <B ID="p"></B> from 1999&ndash;2006.<BR><BR>
<A ID="wb" HREF="#">look in the Wayback Machine</A> &nbsp;|&nbsp; <A HREF="${PREFIX}/">eras</A> &nbsp;|&nbsp; <A HREF="${PREFIX}/archived.html">every archived page</A>
<BR><BR>
<DIV ID="near"></DIV>
</FONT>
<SCRIPT>
var prefix = ${JSON.stringify(PREFIX)};
var paths = ${JSON.stringify(paths)};
var p = location.pathname.slice(prefix.length) || '/';
document.getElementById('p').textContent = p;
document.getElementById('wb').href = 'https://web.archive.org/web/2006*/philihp.com' + p + '*';
var dir = p.replace(/[^/]*$/, '');
var near = paths.filter(function (x) { return x.indexOf(dir) === 0 && x !== p && x !== p + '/'; });
if (near.length) document.getElementById('near').innerHTML =
  'Archived pages in ' + dir + ':<BR>' +
  near.map(function (x) { return '<A HREF="' + prefix + x + '">' + x + '</A>'; }).join('<BR>');
</SCRIPT>
</BODY>
</HTML>
`

// ---------- build ----------

const writeOut = (rel, buf) => {
  const out = path.join(OUTPUT, rel)
  mkdirSync(path.dirname(out), { recursive: true })
  writeFileSync(out, buf)
}

const readCapture = c => readFileSync(path.join(ARCHIVE, c.file))

const pageBytes = c =>
  isText(c.mime)
    ? latin1(transformText(relPath(c.path)))(readCapture(c))
    : readCapture(c)

const eraBytes = c =>
  latin1(
    pipe(
      rewriteLinks,
      prefixLinks(PREFIX),
      modernizeHtmlCss,
      addCompat,
      addBaseHref(`${PREFIX}/`)
    )
  )(readCapture(c))

export const build = () => {
  const { eras, pages } = plan(readManifest())

  rmSync(OUTPUT, { recursive: true, force: true })

  forEach(c => writeOut(relPath(c.path), pageBytes(c)), pages)
  forEach(c => writeOut(eraRel(c), eraBytes(c)), eras)

  writeOut('_compat.js', readFileSync(path.join(import.meta.dirname, 'wayback-compat.js')))
  writeOut('index.html', Buffer.from(eraIndex(eras), 'utf8'))
  writeOut('archived.html', Buffer.from(archivedList(pages), 'utf8'))
  writeOut(
    '404.html',
    Buffer.from(notFound(map(pipe(prop('path'), relPath, urlPath), pages)), 'utf8')
  )

  console.log(
    `${path.relative(ROOT, OUTPUT)}: ${eras.length} eras, ${pages.length} pages and files`
  )
}

if (import.meta.main) build()
