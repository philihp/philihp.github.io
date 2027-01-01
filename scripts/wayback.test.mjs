import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  addBaseHref,
  addCompat,
  COMPAT,
  modernizeCss,
  modernizeHtmlCss,
  eraDate,
  headers,
  indexDir,
  indexDirs,
  normPath,
  plan,
  prefixLinks,
  readManifest,
  relPath,
  rewriteLinks,
  rewrites,
  transformText
} from './wayback.mjs'

test('normPath removes the query and the trailing slash', () => {
  assert.equal(normPath('/drama/'), '/drama')
  assert.equal(normPath('/rants/news.cgi?page=2'), '/rants/news.cgi')
  assert.equal(normPath('/'), '/')
})

test('relPath maps folders to index.html', () => {
  assert.equal(relPath('/'), 'index.html')
  assert.equal(relPath('/drama/'), 'drama/index.html')
  assert.equal(relPath('/grfx/clear.gif'), 'grfx/clear.gif')
  assert.equal(relPath('/aphil/link2us/index.shtml'), 'aphil/link2us/index.shtml')
})

test('indexDir gives the folder of an index.html, or null', () => {
  assert.equal(indexDir('index.html'), '/')
  assert.equal(indexDir('drama/index.html'), '/drama')
  assert.equal(indexDir('insane/1hate.htm'), null)
})

test('eraDate formats a Wayback timestamp', () => {
  assert.equal(eraDate('20011130173150'), '2001-11-30')
})

test('rewriteLinks makes links to the old domain root-relative', () => {
  assert.equal(rewriteLinks('<a href="http://www.philihp.com:80/philes/">'), '<a href="/philes/">')
  assert.equal(rewriteLinks('<a href="http://philihp.com">'), '<a href="/">')
  assert.equal(rewriteLinks('<a href=http://philihp.com>'), '<a href=/>')
  assert.equal(
    rewriteLinks('<img src="http://philihp.phora.net/x.gif">'),
    '<img src="http://philihp.phora.net/x.gif">'
  )
  assert.equal(
    rewriteLinks('<a href="http://com.philihp.d2g.com/">'),
    '<a href="http://com.philihp.d2g.com/">'
  )
})

test('prefixLinks puts the prefix in front of root-relative URLs', () => {
  const p = prefixLinks('/wayback')
  assert.equal(p('<A HREF="/philes/">'), '<A HREF="/wayback/philes/">')
  assert.equal(p("<IMG SRC='/grfx/a.gif'>"), "<IMG SRC='/wayback/grfx/a.gif'>")
  assert.equal(p('<A HREF=/drama/>'), '<A HREF=/wayback/drama/>')
  assert.equal(p('<A HREF="/">'), '<A HREF="/wayback/">')
  assert.equal(p('<BODY BACKGROUND="/grfx/bg.gif">'), '<BODY BACKGROUND="/wayback/grfx/bg.gif">')
  assert.equal(p("location='/insane/35stars.html'"), "location='/wayback/insane/35stars.html'")
  assert.equal(p("window.open('/webcam.html',null)"), "window.open('/wayback/webcam.html',null)")
  assert.equal(p('background: url(/grfx/x.gif)'), 'background: url(/wayback/grfx/x.gif)')
})

test('prefixLinks does not change other URLs or JavaScript', () => {
  const p = prefixLinks('/wayback')
  assert.equal(p('<A HREF="drama/">'), '<A HREF="drama/">')
  assert.equal(p('<A HREF="//example.com/">'), '<A HREF="//example.com/">')
  assert.equal(p('<A HREF="http://phora.net/">'), '<A HREF="http://phora.net/">')
  assert.equal(p('s = s.replace(/a/g, "")'), 's = s.replace(/a/g, "")')
  assert.equal(p('x = y / 2'), 'x = y / 2')
})

test('addBaseHref puts the base tag inside head', () => {
  assert.match(addBaseHref('/wayback/')('<HTML><HEAD><TITLE>x</TITLE>'), /<HEAD>\n<base href="\/wayback\/">/)
  assert.match(addBaseHref('/wayback/')('<applet>'), /^<base href="\/wayback\/">/)
})

test('transformText adds a base tag to folder index pages only', () => {
  assert.match(transformText('drama/index.html')('<HEAD>'), /<base href="\/wayback\/drama\/">/)
  assert.doesNotMatch(transformText('insane/1hate.htm')('<HEAD>'), /<base/)
  assert.doesNotMatch(transformText('style.css')('a{}'), /<base/)
})

const sample = [
  { timestamp: '20010302032019', path: '/', status: 200, sha1: 'a' },
  { timestamp: '20040525023808', path: '/', status: 200, sha1: 'moire' },
  { timestamp: '20040601000000', path: '/drama/', status: 200, sha1: 'moire' },
  { timestamp: '20011204000000', path: '/drama/', status: 200, sha1: 'b' },
  { timestamp: '20010101000000', path: '/drama', status: 200, sha1: 'c' },
  { timestamp: '20080101000000', path: '/late.html', status: 200, sha1: 'd' },
  { timestamp: '20010101000000', path: '/gone.html', status: 404, sha1: 'e' },
  { timestamp: '20010101000000', path: '/robots.txt', status: 200, sha1: 'f' },
  { timestamp: '20010101000000', path: '/x.cgi?a=1', status: 200, sha1: 'g' }
]

test('plan selects the eras and the newest usable copy of each page', () => {
  const { eras, pages } = plan(sample)
  assert.deepEqual(eras.map(c => c.timestamp), ['20010302032019', '20040525023808'])
  assert.deepEqual(pages.map(c => c.sha1), ['b'])
})

test('indexDirs lists the root, the eras and the page folders', () => {
  assert.deepEqual(indexDirs(plan(sample)), [
    '/',
    '/drama',
    '/eras/2001-03-02',
    '/eras/2004-05-25'
  ])
})

test('rewrites map folders to index.html and send other paths to 404.html', () => {
  assert.deepEqual(rewrites(['/', '/drama']), [
    { source: '/wayback', destination: '/wayback/index.html' },
    { source: '/wayback/drama', destination: '/wayback/drama/index.html' },
    { source: '/wayback/:path*', destination: '/wayback/404.html' }
  ])
})

test('headers mark all of /wayback as noindex', () => {
  const all = headers()
  assert.deepEqual(all.map(h => h.source), ['/wayback', '/wayback/:path*'])
  all.forEach(h => assert.deepEqual(h.headers, [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }]))
})

test('the real manifest gives eight eras', () => {
  const { eras, pages } = plan(readManifest())
  assert.equal(eras.length, 8)
  assert.ok(pages.length > 100)
})

test('modernizeCss makes IE-era CSS valid', () => {
  assert.equal(modernizeCss("top: '18px';"), 'top: 18px;')
  assert.equal(modernizeCss("color: 'CCCCCC';"), 'color: #CCCCCC;')
  assert.equal(modernizeCss('background-color: 000000;'), 'background-color: #000000;')
  assert.equal(modernizeCss("border-color: '1262B1';"), 'border-color: #1262B1;')
  assert.equal(modernizeCss('color: #FFFFFF;'), 'color: #FFFFFF;')
  assert.equal(modernizeCss('color: red;'), 'color: red;')
  assert.equal(modernizeCss("cursor: 'hand';"), 'cursor: pointer;')
  assert.equal(
    modernizeCss('filter: alpha(opacity=75);'),
    'filter: alpha(opacity=75); opacity: 0.75;'
  )
  assert.equal(modernizeCss('filter: alpha(opacity=0)'), 'filter: alpha(opacity=0); opacity: 0;')
})

test('modernizeHtmlCss changes only STYLE elements and attributes', () => {
  assert.equal(
    modernizeHtmlCss("<STYLE>A { color: 'FFFFFF'; }</STYLE>"),
    '<STYLE>A { color: #FFFFFF; }</STYLE>'
  )
  assert.equal(modernizeHtmlCss(`<DIV STYLE="left: '1px';">`), '<DIV STYLE="left: 1px;">')
  const js = `<SCRIPT>x = a ? 'b' : 'c'</SCRIPT><A onClick="y = a ? 'b' : 'c'">`
  assert.equal(modernizeHtmlCss(js), js)
})

test('addCompat loads the shim at the start of head', () => {
  assert.equal(
    addCompat('<HTML><HEAD><TITLE>x</TITLE>'),
    `<HTML><HEAD>\n<script src="${COMPAT}"></script><TITLE>x</TITLE>`
  )
  assert.equal(addCompat('<BODY>'), `<script src="${COMPAT}"></script>\n<BODY>`)
})

test('transformText puts the base tag before the shim', () => {
  const out = transformText('drama/index.html')('<HEAD>')
  assert.ok(out.indexOf('<base') < out.indexOf('<script'))
})
