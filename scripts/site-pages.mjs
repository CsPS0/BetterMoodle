// Makes the English and the German pages of the website from the Hungarian ones (website/*.html), and the few
// words that its script needs. The translations are in scripts/site-words.mjs; those of the plugins, themes and
// covers are the extension's own. scripts/covers.mjs writes the result.
import { PAGES, PICTURES_NOTE, SAME, SITE } from './site-words.mjs';

/** The pages of the website, each in every language. The first is the one that opens at the address of a folder. */
export const FILES = ['index.html', 'privacy.html'];

export const URL_OF = 'https://csps0.github.io/BetterMoodle/';
const inFolder = (file) => (file === 'index.html' ? '' : file);
export const addressOf = (page, file) => `${URL_OF}${page.at}${inFolder(file)}`;
const LETTERS = /\p{L}{2}/u;

const alternates = (file) => [
  ...PAGES.map((page) => `  <link rel="alternate" hreflang="${page.id}" href="${addressOf(page, file)}" />`),
  `  <link rel="alternate" hreflang="x-default" href="${URL_OF}en/${inFolder(file)}" />`
].join('\n');
const switcher = (here, file) => PAGES.map(({ id, name, short, at }) => {
  const up = here.at ? '../' : './';
  return `            <a href="${id === here.id ? './' : up + at}${inFolder(file)}" lang="${id}" hreflang="${id}" title="${name}" aria-label="${name}"${id === here.id ? ' aria-current="page"' : ''}>${short}</a>`;
}).join('\n');
const fill = (html, name, text) => {
  const block = new RegExp(`( *<!-- ${name}: [^\\n]*-->\\n)[\\s\\S]*?( *<!-- end of ${name} -->)`);
  if (!block.test(html)) throw new Error(`website/index.html: no place for "${name}"`);
  return html.replace(block, (_, start, end) => `${start}${text}\n${end}`);
};


/** What the page is about, for search engines and AI agents, in the words that a visitor sees too. */
function structured(html, page) {
  const plain = (text) => text.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  const meta = (name) => new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)"`).exec(html)[1];
  const url = `${URL_OF}${page.at}`;
  const author = { '@type': 'Person', name: 'CsPS0', url: 'https://github.com/CsPS0' };
  const facts = /<section class="section" aria-labelledby="know-heading">([\s\S]*?)<\/section>/.exec(html)[1];
  const free = { '@type': 'Offer', price: '0', priceCurrency: 'EUR' };
  const program = { '@type': 'SoftwareApplication', applicationCategory: 'EducationalApplication', description: meta('description'), inLanguage: PAGES.map(({ id }) => id), isAccessibleForFree: true, offers: free, author, license: 'https://opensource.org/license/mit', image: meta('og:image') };
  const latest = 'https://github.com/CsPS0/BetterMoodle/releases/latest';
  const graph = [
    { '@type': 'WebSite', '@id': `${URL_OF}#website`, name: 'BetterMoodle', url, description: meta('description'), inLanguage: page.id, author },
    { ...program, name: 'BetterMoodle', operatingSystem: 'Android', url: `${url}#alkalmazas`, installUrl: `${url}#android`, downloadUrl: latest },
    { ...program, name: 'BetterMoodle', operatingSystem: 'Windows, macOS, Linux, ChromeOS', applicationSubCategory: 'BrowserExtension', url: `${url}#bovitmeny`, installUrl: `${url}#bongeszo`, downloadUrl: latest },
    { '@type': 'FAQPage', inLanguage: page.id, mainEntity: [...facts.matchAll(/<dt>([\s\S]*?)<\/dt>\s*<dd>([\s\S]*?)<\/dd>/g)].map(([, ask, answer]) => ({ '@type': 'Question', name: plain(ask), acceptedAnswer: { '@type': 'Answer', text: plain(answer) } })) }
  ];
  return `  <script type="application/ld+json">\n${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 1).replace(/</g, '\\u003c')}\n  </script>`;
}
const describe = (html, page, file) => (file === 'index.html' ? fill(html, 'structured data', structured(html, page)) : html);

/** The Hungarian page with what belongs on every page. */
export const original = (html, file) => describe(fill(fill(html, 'other languages', alternates(file)), 'languages', switcher(PAGES[0], file)), PAGES[0], file);

/** @param {string} html the Hungarian page  @param {Map} words Hungarian -> [English, German] of the extension  @param {string} file its name, one of FILES */
export function translate(html, page, words, file) {
  const at = PAGES.indexOf(page) - 1;
  const used = new Set();
  const missing = new Set();
  const find = (text) => {
    if (Object.hasOwn(SITE, text)) { used.add(text); return SITE[text][at]; }
    return words.get(text)?.[at];
  };
  const kept = []; // what is translated already, so that no other text is found in it
  const keep = (text) => `\uE000${kept.push(text) - 1}\uE001`;

  html = fill(html, 'languages', switcher(page, file));
  // Scripts, styles and comments have nothing to translate.
  html = html.replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>|<svg\b[\s\S]*?<\/svg>/g, (whole) => keep(whole));
  html = html.replace(/(\s(title|aria-label|alt|content)=")([^"]*)"/g, (whole, start, name, text) => {
    const found = find(text);
    if (found === undefined && name !== 'content' && LETTERS.test(text) && !SAME.includes(text)) missing.add(text);
    return found === undefined ? whole : keep(`${start}${found}"`);
  });
  // Sentences with tags in them first.
  for (const text of Object.keys(SITE).filter((key) => key.includes('<')).sort((a, b) => b.length - a.length)) {
    if (html.includes(`>${text}<`)) html = html.replaceAll(`>${text}<`, () => `>${keep(find(text))}<`);
  }
  html = html.replace(/>([^<>]+)</g, (whole, text) => {
    const key = text.replace(/\uE000\d+\uE001/g, '').trim();
    if (!LETTERS.test(key) || SAME.includes(key)) return whole;
    const found = find(key);
    if (found === undefined) { missing.add(key); return whole; }
    return `>${text.replace(key, () => keep(found))}<`;
  });
  while (/\uE000\d+\uE001/.test(html)) html = html.replace(/\uE000(\d+)\uE001/g, (_, n) => kept[n]);
  if (missing.size) throw new Error(`scripts/site-words.mjs has no translation for:\n  ${[...missing].join('\n  ')}`);

  const hungarian = addressOf(PAGES[0], file);
  html = html
    .replace('<html lang="hu">', `<html lang="${page.id}">`)
    .replace('content="hu_HU"', `content="${page.locale}"`)
    .replace(`rel="canonical" href="${hungarian}"`, `rel="canonical" href="${addressOf(page, file)}"`)
    .replace(`property="og:url" content="${hungarian}"`, `property="og:url" content="${addressOf(page, file)}"`)
    .replaceAll('assets/link-hu.png', `assets/link-${page.id}.png`)
    .replace(/((?:src|srcset|href)=")(assets\/|app\/|styles\.css|script\.js|favicon\.ico|sitemap\.xml|llms\.txt)/g, '$1../$2')
    .replace('<!DOCTYPE html>', `<!DOCTYPE html>\n<!-- Written by scripts/covers.mjs from website/${file} and scripts/site-words.mjs. Do not edit by hand. -->`);
  if (file !== 'index.html') return html;

  const PAIR = /(<div class="pair">[\s\S]*?)(\n      <\/section>)/;
  if (!PAIR.test(html)) throw new Error('website/index.html: no place for the note about the pictures');
  return describe(html.replace(PAIR, (_, pair, end) => `${pair}\n        <p class="fine pair-note">${PICTURES_NOTE[at]}</p>${end}`), page, file);
}

/** The words that look.js shows: names of themes and covers, and what it says after copying. */
export function siteWords(names, words) {
  const own = ['A kód a vágólapodon van. ', 'A kinézet kódja', 'Másold ki innen: '];
  const lines = [...own.map((text) => [text, SITE[text]]), ...names.filter((name) => words.has(name)).map((name) => [name, words.get(name)])];
  return `// Written by scripts/covers.mjs from scripts/site-words.mjs and the words of the extension. Do not edit by hand.
'use strict';

BetterMoodleI18n.add({
${lines.map(([text, translations]) => `  ${JSON.stringify(text)}: ${JSON.stringify(translations)}`).join(',\n')}
});
`;
}
