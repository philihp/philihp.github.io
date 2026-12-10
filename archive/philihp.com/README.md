# philihp.com, 1999–2006

This folder holds the Wayback Machine captures of philihp.com from 1999 to 2006. The site shows them at `/wayback`.

## Contents

| Path | Contents |
| --- | --- |
| `captures/<timestamp>/` | The raw captures, byte for byte, as the Wayback Machine returned them (`id_` mode, with no toolbar). |
| `manifest.json` | One entry for each capture: timestamp, path, HTTP status, MIME type, size, SHA-1, and the Wayback URL. |
| `cdx-index.txt` | The Wayback CDX index for philihp.com from 1999 to 2006. |

Do not edit the captures. To change the pages, change `scripts/wayback.mjs`.

## How the pages are made

`scripts/wayback.mjs` makes `public/wayback/` from this folder. The `prebuild` and `predev` steps run it. Git does not keep `public/wayback/`.

- `/wayback` lists the eight front-page eras. Each era is at `/wayback/eras/<date>/`.
- For all other paths, the build uses the newest capture from before 2007 that has HTTP status 200.
- Links to `http://www.philihp.com/...` and `http://philihp.com/...` become root-relative. Then all root-relative links get the `/wayback` prefix. Links to other hosts (for example, `philihp.d2g.com` and `phora.net`) do not change.
- Each folder index page gets a `<base href>` tag. Next.js removes the trailing slash from `/wayback/drama/`, and the tag keeps the relative links of the page correct.
- From mid-2004, the server sent the moiré front page for all paths. The build removes these copies from all paths except `/`.
- The build does not use the `robots.txt` capture. It is the robots.txt of archive.org, not of this site.
- `/wayback/404.html` shows when a page is not in the archive. It gives a link to the Wayback Machine and a list of archived pages in the same folder.
- The build keeps the original bytes (windows-1252) of the captures.

## Modern browser support

The pages were written for Internet Explorer 5 and 6. The build makes two changes so that they work in a modern browser:

- It makes the CSS in `<STYLE>` elements, `STYLE` attributes and `.css` files valid. It removes quotes from values (`top: '18px'`), adds `#` to hex colors, changes `cursor: hand` to `cursor: pointer`, and adds `opacity` next to `filter: alpha(opacity=N)`.
- It loads `/wayback/_compat.js` (from `scripts/wayback-compat.js`) at the start of each page. The shim makes `document.all` truthy, adds `window.navigate()`, and changes `style.filter = 'alpha(opacity=N)'` to `style.opacity`.

Thus the black dHTML sites (2001) show their fading menus in a modern browser.

## Dark launch

No navigation, sitemap, feed or search index links to `/wayback`. All responses below `/wayback` have the header `X-Robots-Tag: noindex, nofollow` (see `next.config.mjs`).

## Known gaps

The Wayback Machine did not keep these files:

- The menu images `/grfx/header/menu*.gif`, `/grfx/header1.gif`, `/grfx/headerep.gif`, and `/makemenu.js`.
- The news icons in `/grfx/newsicon/` (except `storm.gif`), and `/grfx/outlook.gif`.
- The step photos in `/drama/`.
- `/f-block`, `/philes` (the index), `/resume/`, the CSS tutorial index, most PhilSTAT pages, most PhilCRT pages, the samples, `/ubb/` forum pages, `/webcam.html`, and the CGI pages (`news.cgi`, `vote.cgi`).
- `/insanity/`, `/gerbilcam/`, `/philes/aimsort/`, and `/philes/dslmaps/` have only the 2004 moiré page.

Some features do not work in a modern browser:

- The 2006 front page uses a Java applet (`zplet.jar` with `hgg.z3`). Modern browsers do not run Java applets.
- Pages that use `progid:DXImageTransform` effects (fades, pixelate) show without the effects.
