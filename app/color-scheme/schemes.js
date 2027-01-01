// The color schemes of the site. The default is browser.css, which is part of the
// site's own stylesheets. Each other scheme is one CSS file,
// public/themes/<id>.css. A scheme sets the
// --scheme-* colors for light and dark mode. site.css gives those colors to the
// parts of the site. To add a scheme, add its CSS file and one line here.
// The colors are the same as in https://github.com/philihp/mc2.
export const DEFAULT_SCHEME = 'browser'
export const STORAGE_KEY = 'color-scheme'
export const LINK_ID = 'color-scheme'

export const SCHEMES = [
  { id: DEFAULT_SCHEME, name: 'Browser (1999)' },
  { id: 'indigo', name: 'Indigo' },
  { id: 'selenized', name: 'Selenized' },
  { id: 'gruvbox', name: 'Gruvbox' },
  { id: 'everforest', name: 'Everforest' },
  { id: 'flexoki', name: 'Flexoki' },
  { id: 'rose-pine', name: 'Rosé Pine' },
  { id: 'catppuccin', name: 'Catppuccin' },
  { id: 'tokyo-night', name: 'Tokyo Night' },
  { id: 'nord', name: 'Nord' },
  { id: 'modus', name: 'Modus' },
  { id: 'edencom', name: 'Edencom' }
]

// The modes of next-themes.
export const MODES = [
  { id: 'system', name: 'Auto (system setting)' },
  { id: 'light', name: 'Light' },
  { id: 'dark', name: 'Dark' }
]

// An unknown id (a scheme that a later build removed) gives the default.
export const schemeId = id =>
  SCHEMES.some(scheme => scheme.id === id) ? id : DEFAULT_SCHEME

// The stylesheet of a scheme. The default has no file there.
export const schemeHref = id =>
  schemeId(id) === DEFAULT_SCHEME ? null : `/themes/${id}.css`

// The script that applies the saved scheme before the first paint. It runs while
// the browser reads <head>. A <link> from document.write blocks the paint in all
// browsers, but a <link> from appendChild does not, and the default colors would
// show for a moment. The script also sets the dark class, because the script of
// next-themes is in <body> and waits for this stylesheet. Without the class, the
// light colors would show for a moment.
const HREFS = Object.fromEntries(
  SCHEMES.map(({ id }) => [id, schemeHref(id)]).filter(([, href]) => href)
)

export const BOOT_SCRIPT = `(function(){try{
  var hrefs=${JSON.stringify(HREFS)},id=localStorage.getItem('${STORAGE_KEY}');
  if(!Object.hasOwn(hrefs,id))return;
  var root=document.documentElement,mode=localStorage.getItem('theme');
  root.dataset.scheme=id;
  if(mode==='dark'||(mode!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches))root.classList.add('dark');
  document.write('<link id="${LINK_ID}" rel="stylesheet" href="'+hrefs[id]+'">');
}catch(e){}})();`
