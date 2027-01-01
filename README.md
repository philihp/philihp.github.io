https://www.philihp.com

Personal site, built with [Next.js](https://nextjs.org) and the
[Nextra](https://nextra.site) blog theme, deployed on
[Vercel](https://vercel.com).

## Develop

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # production build (also generates the Pagefind search index)
npm test         # unit tests (Node built-in test runner)
```

## Street tree data and the nightly deploy

The Nearby Trees app (`/apps/trees`) uses a copy of the San Francisco street tree
list. Each build gets a new copy (`scripts/build-trees.mjs`). To keep the copy new,
a Vercel cron job (`/api/cron/redeploy`, in `vercel.json`) starts a production
deploy each night at 10:16 UTC (02:16 or 03:16 in San Francisco).

The job needs two environment variables in the Vercel project, for Production:

- `CRON_SECRET`: a random text of 16 characters or more. Vercel sends it to the job.
- `DEPLOY_HOOK_URL`: the address of a deploy hook for the `main` branch. Make the
  hook in Vercel: Project Settings, Git, Deploy Hooks.

If a variable is missing, the job starts no deploy and writes the cause to the
function logs.

## Look

The site looks as a browser shows an HTML 4.01 page that has no stylesheet: default
margins, headings and tables, in Computer Modern. `app/html4.css` does this on top of
the Nextra theme. Use the components of `app/data-table.jsx` for a table. The fonts are
in `public/assets/fonts`.

## Color schemes

The Settings link in the footer opens a dialog that sets the color scheme. The
browser keeps the selection in `localStorage`.

- The default scheme is Browser (1999), `app/color-scheme/browser.css`. It is part of
  the site's own stylesheets.
- Each other scheme is one CSS file, `public/themes/<id>.css`.
- `app/color-scheme/schemes.js` has the list of the schemes.
- `app/color-scheme/site.css` gives the colors of a scheme to the parts of the site.
  If you add a part with its own colors, add its colors to this file too.

To add a scheme, add its CSS file and one line in the list.

## Write a post

Posts live in the `content/` directory and use Nextra's
[content-directory](https://nextra.site/docs/file-conventions/content-directory)
convention. The filename maps directly to the URL, and the trailing `.md`
is stripped:

```
content/2026/my-new-post.html.md   ->   /2026/my-new-post.html
```

- Create a branch.
- Add `content/<year>/<slug>.html.md` with front matter:

  ```yaml
  ---
  title: "My New Post"
  date: 2026-06-06
  tags:
    - example
  author: Philihp Busby
  ---
  ```

- Write the body in Markdown. Raw HTML is allowed (`.md` files are compiled
  as CommonMark with `rehype-raw`). For an interactive post that needs
  JavaScript, use an `.mdx` file and import/render a React client component
  instead of an inline `<script>` (see `components/pointille.jsx` and
  `content/2026/announcing-pointille.html.mdx`).
- Open a PR — Vercel will create a preview deployment.

## Publish to standard.site

Posts are mirrored to AT Protocol as [standard.site](https://standard.site)
`site.standard.document` records, so clients can discover them from the
network side. After adding or editing a post:

```bash
npm run sync-documents -- --dry-run    # show what would change
BSKY_APP_PASSWORD=xxxx-xxxx-xxxx-xxxx npm run sync-documents
```

Records are keyed by post route, so the script only writes the posts whose
metadata actually changed. Each post's `<head>` carries a matching
`<link rel="site.standard.document">` tag, which is what ties the rendered
page to its record. The publication record is separate and written by hand;
`/.well-known/site.standard.publication` points at it.

## Create a redirect

Redirects are generated into `redirects.json` and wired up by
`next.config.mjs` (`async redirects()`). To add one, edit `redirects.json`:

```json
{ "source": "/old-path", "destination": "/2026/my-new-post.html", "permanent": true }
```

`scripts/convert-posts.mjs` is the one-time script that migrated the original
Jekyll `_posts/` into `content/` and harvested every `redirect_from` entry into
`redirects.json`.
