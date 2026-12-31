// The files of the website that no visitor opens: for search engines (robots.txt, sitemap.xml, sitemap.txt) and for
// AI agents (llms.txt says what there is, llms-full.txt has the whole documentation in one file, see llmstxt.org).
// scripts/covers.mjs writes them, and scripts/verify.mjs says when one is out of date.
import { posix } from 'node:path';
import { addressOf, FILES, URL_OF } from './site-pages.mjs';
import { PAGES } from './site-words.mjs';

const REPO = 'https://github.com/CsPS0/BetterMoodle';
const RAW = 'https://raw.githubusercontent.com/CsPS0/BetterMoodle/main';
const DOCS = [
  ['README.md', 'Overview', 'what the extension and the app do, installing, keyboard shortcuts'],
  ['docs/plugins.md', 'Plugins', 'writing a plugin for the extension: its description, the `bm` tools, what it may see'],
  ['docs/themes.md', 'Themes and cover packs', 'the JSON behind themes, course covers and the codes for sharing them'],
  ['docs/architecture.md', 'Architecture', 'surfaces of the extension, runtime flow, messages, styling rules'],
  ['docs/android.md', 'Android app', 'screens, sign-in, handing in, notifications, building and testing'],
  ['docs/webapp.md', 'Web app', 'the installable web app on the Moodle mobile API'],
  ['docs/development.md', 'Development', 'loading, checking, packaging, releases, the website'],
  ['docs/store.md', 'Stores', 'packages, listing texts and answers for publishing the extension in the stores of Chrome and Firefox'],
];

const LLMS = `# BetterMoodle

> A free, open-source (MIT) browser extension and native Android app for the Moodle site of any school. Both list the assignments of all courses in one place with deadlines and submission state. The extension also gives Moodle's pages a new look and saves lecture videos and files.

- It is an independent project, not a product of Moodle.
- The extension works in Chrome, Edge and Brave on a computer; a Firefox build is experimental. It recognises any Moodle site by itself and does nothing on other pages.
- The Android app and the web app sign in through Moodle's mobile API, so the school must allow mobile access. The extension does not need that.
- There is no BetterMoodle server, no account and no tracking. Settings and sign-in stay on the device.
- Languages: Hungarian, English and German.
- The newest version is at ${REPO}/releases/latest. The files there keep their names: BetterMoodle.zip (Chrome, Edge, Brave), BetterMoodle-firefox.zip, BetterMoodle-android.apk, BetterMoodle-webapp.zip.

## Website

${PAGES.map((page) => `- [${page.name}](${addressOf(page, 'index.html')}): features, pictures and how to install`).join('\n')}
- [Privacy](${URL_OF}en/privacy.html): what is stored, where, and what BetterMoodle connects to
- [Web app](${URL_OF}app/): for iPhone, iPad and any other browser; nothing to install

## Documentation

- [Everything in one file](${URL_OF}llms-full.txt): all the documents below
${DOCS.map(([file, name, about]) => `- [${name}](${RAW}/${file}): ${about}`).join('\n')}

## Optional

- [Source code](${REPO}): issues and pull requests are welcome
- [Changelog](${RAW}/CHANGELOG.md): what changed in each version
- [Example plugins, theme and cover pack](${REPO}/tree/main/examples)
`;

/** A document with its links made whole, and without the pictures at its top. */
function whole(file, text) {
  const at = posix.dirname(file);
  return text.replace(/\r\n/g, '\n')
    .replace(/<p align[\s\S]*?<\/p>\n*/g, '')
    .replace(/^\[!\[.*\n/gm, '')
    .replace(/\]\((?!https?:|#|mailto:)([^)\s]+)\)/g, (_, link) => `](${REPO}/blob/main/${posix.normalize(posix.join(at, link))})`)
    .trim();
}

export function siteFiles(read) {
  const addresses = FILES.flatMap((file) => PAGES.map((page) => ({ file, page, at: addressOf(page, file) })));
  const app = `${URL_OF}app/`;
  return {
    'website/robots.txt': `# Everybody may read everything here, search engines and AI agents too. For the latter: ${URL_OF}llms.txt\nUser-agent: *\nAllow: /\n\nSitemap: ${URL_OF}sitemap.xml\n`,
    'website/sitemap.txt': `${[...addresses.map(({ at }) => at), app].join('\n')}\n`,
    'website/sitemap.xml': `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${addresses.map(({ file, at }) => `  <url>
    <loc>${at}</loc>
${PAGES.map((page) => `    <xhtml:link rel="alternate" hreflang="${page.id}" href="${addressOf(page, file)}" />`).join('\n')}
  </url>`).join('\n')}
  <url>
    <loc>${app}</loc>
  </url>
</urlset>
`,
    'website/llms.txt': LLMS,
    'website/llms-full.txt': `${DOCS.map(([file, name]) => [file, name, whole(file, read(file))]).filter(([, , text]) => text).map(([file, name, text]) => `<!-- ${name}: ${REPO}/blob/main/${file} -->\n\n${text}`).join('\n\n\n')}\n`
  };
}
