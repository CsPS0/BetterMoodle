#!/usr/bin/env node
// BetterMoodle verification suite (zero dependencies).
// Usage: node scripts/verify.mjs
//
// Checks:
//   1. JavaScript syntax (`node --check`) for the extension, website and scripts
//   2. manifest.json validity and that every file it references exists
//   3. No school/branding leaks and no raw emoji in extension + website sources
//   4. Every selector in content.css is scoped under html[data-mp-active="true"], and in eredeti.css to the original look too
//   5. The website has one download, pointing at the latest GitHub release asset, and every picture it uses exists
//   6. No hardcoded "vX.Y.Z" version strings (the version lives only in manifest.json)
//   7. The web app (webapp/) gets the same syntax, leak and emoji checks, plus PWA shell checks
//   8. The Android app (android/app/src) gets the same leak and emoji checks
//   9. Every copy of the colour palette is the one in the app's Theme.kt, and in Original.kt for the original look, and the course covers are those in covers-art.mjs

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, extname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { outdated } from './covers.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const EXT = join(ROOT, 'extension');
const SITE = join(ROOT, 'website');
const WEBAPP = join(ROOT, 'webapp');
const webappFiles = existsSync(WEBAPP) ? walk(WEBAPP) : [];
const ANDROID_SRC = join(ROOT, 'android', 'app', 'src');
const failures = [];
const rel = (p) => relative(ROOT, p).replace(/\\/g, '/');
const fail = (msg) => failures.push(msg);

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const androidFiles = existsSync(ANDROID_SRC) ? walk(ANDROID_SRC) : [];

// 1. Syntax ---------------------------------------------------------------
const jsFiles = [
  ...walk(EXT).filter((p) => extname(p) === '.js'),
  ...walk(SITE).filter((p) => extname(p) === '.js'),
  ...webappFiles.filter((p) => extname(p) === '.js'),
  ...walk(join(ROOT, 'scripts')).filter((p) => ['.js', '.mjs'].includes(extname(p)))
];
for (const file of jsFiles) {
  try {
    const source = readFileSync(file, 'utf8');
    // A .js file does not say whether it is a module, so say it for those that are.
    if (extname(file) === '.js' && /^(import|export)\s/m.test(source)) {
      execFileSync(process.execPath, ['--input-type=module', '--check', '-'], { stdio: 'pipe', input: source });
    } else execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (err) {
    fail(`Syntax error in ${rel(file)}:\n${String(err.stderr || err.message).trim()}`);
  }
}

// 2. Manifest -------------------------------------------------------------
let manifest = null;
try {
  manifest = JSON.parse(readFileSync(join(EXT, 'manifest.json'), 'utf8'));
} catch (err) {
  fail(`extension/manifest.json is not valid JSON: ${err.message}`);
}
if (manifest) {
  if (manifest.manifest_version !== 3) fail('manifest_version must be 3');
  if (manifest.name !== 'BetterMoodle') fail('manifest name must be BetterMoodle');
  if (!/^\d+\.\d+\.\d+$/.test(manifest.version || '')) fail('manifest version must be x.y.z');
  const referenced = [
    manifest.background?.service_worker,
    manifest.action?.default_popup,
    manifest.side_panel?.default_path,
    manifest.options_ui?.page,
    ...Object.values(manifest.icons || {}),
    ...Object.values(manifest.action?.default_icon || {}),
    ...(manifest.content_scripts || []).flatMap((cs) => [...(cs.js || []), ...(cs.css || [])])
  ].filter(Boolean);
  for (const ref of referenced) {
    if (!existsSync(join(EXT, ref))) fail(`manifest references missing file: extension/${ref}`);
  }
}

// 3. Leaks & emoji --------------------------------------------------------
const TEXT_EXT = new Set(['.js', '.mjs', '.json', '.html', '.css', '.svg', '.md', '.webmanifest', '.kt', '.xml', '.kts']);
const forbidden = new RegExp(['neu' + 'mann', 'njsz' + 'ki'].join('|'), 'i');
const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const textFiles = [...walk(EXT), ...walk(SITE), ...webappFiles, ...androidFiles].filter((p) => TEXT_EXT.has(extname(p)));
for (const file of textFiles) {
  const text = readFileSync(file, 'utf8');
  if (forbidden.test(text)) fail(`Branding leak in ${rel(file)}`);
  if (emoji.test(text)) fail(`Raw emoji in ${rel(file)}`);
}

// 4. content.css scoping --------------------------------------------------
function unscopedSelectors(css, scope) {
  const bad = [];
  const stack = [];
  let prelude = '';
  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    if (ch === '/' && css[i + 1] === '*') {
      i = css.indexOf('*/', i + 2) + 1;
      continue;
    }
    const top = stack.at(-1);
    if (top === 'rule' || top === 'frame') {
      if (ch === '{') stack.push('rule');
      if (ch === '}') stack.pop();
      continue;
    }
    if (ch === '{') {
      const p = prelude.trim();
      if (p.startsWith('@')) stack.push(/^@(-webkit-)?keyframes/.test(p) ? 'keyframes' : 'block');
      else if (top === 'keyframes') stack.push('frame');
      else {
        let depth = 0;
        let cur = '';
        const parts = [];
        for (const c of p) {
          if (c === '(' || c === '[') depth++;
          if (c === ')' || c === ']') depth--;
          if (c === ',' && depth === 0) { parts.push(cur); cur = ''; } else cur += c;
        }
        parts.push(cur);
        for (const sel of parts.map((s) => s.trim())) {
          if (!scope.test(sel)) bad.push(sel);
        }
        stack.push('rule');
      }
      prelude = '';
      continue;
    }
    if (ch === '}') { stack.pop(); prelude = ''; continue; }
    prelude += ch;
  }
  return bad;
}
for (const [name, scope] of [
  ['content.css', /^(:where\()?html\[data-mp-active="true"\]/],
  ['eredeti.css', /^(html\[data-mp-active="true"\]:where\(\[data-mp-look="eredeti"\]\)|:where\(html\[data-mp-active="true"\]\[data-mp-look="eredeti"\]\))/]
]) {
  const bad = unscopedSelectors(readFileSync(join(EXT, 'content', name), 'utf8'), scope);
  if (bad.length) fail(`${bad.length} unscoped selector(s) in extension/content/${name}, e.g.:\n  ${bad.slice(0, 5).join('\n  ')}`);
}

// 5. Website download ---------------------------------------------------
const LATEST_ZIP = 'https://github.com/CsPS0/BetterMoodle/releases/latest/download/BetterMoodle.zip';
const siteHtml = readFileSync(join(SITE, 'index.html'), 'utf8');
const downloadLinks = siteHtml.split(LATEST_ZIP).length - 1;
if (downloadLinks !== 1) fail(`website/index.html must link the latest release ZIP exactly once (found ${downloadLinks})`);
for (const [, asset] of siteHtml.matchAll(/(?:src|srcset|href)="(assets\/[^"?]+)/g)) {
  if (!existsSync(join(SITE, asset))) fail(`website/index.html uses ${asset}, which does not exist`);
}
if (/href="[^"]*downloads\//.test(siteHtml) || existsSync(join(SITE, 'downloads'))) {
  fail('website must not host extension builds (releases are built by CI)');
}

// 6. Hardcoded versions ---------------------------------------------------
const versionString = /\bv\d+\.\d+\.\d+\b/;
for (const file of textFiles) {
  if (file.endsWith('manifest.json')) continue;
  const m = readFileSync(file, 'utf8').match(versionString);
  if (m) fail(`Hardcoded version "${m[0]}" in ${rel(file)} (read it from the manifest instead)`);
}

// 7. Web app (PWA) shell -------------------------------------------------
if (existsSync(WEBAPP)) {
  const inWebapp = (ref) => join(WEBAPP, ref.replace(/^\.\//, '').split('?')[0] || 'index.html');
  let pwa = null;
  try {
    pwa = JSON.parse(readFileSync(join(WEBAPP, 'manifest.webmanifest'), 'utf8'));
  } catch (err) {
    fail(`webapp/manifest.webmanifest is missing or not valid JSON: ${err.message}`);
  }
  if (pwa) {
    const icons = pwa.icons || [];
    for (const icon of icons) {
      if (!existsSync(inWebapp(icon.src))) fail(`webapp manifest references missing icon: ${icon.src}`);
    }
    for (const size of ['192x192', '512x512']) {
      if (!icons.some((i) => i.sizes === size && i.type === 'image/png')) fail(`webapp manifest needs a ${size} PNG icon to be installable`);
    }
    if (!icons.some((i) => String(i.purpose || '').includes('maskable'))) fail('webapp manifest needs a maskable icon');
    if (pwa.display !== 'standalone') fail('webapp manifest display must be "standalone"');
    if (!pwa.start_url || !pwa.scope || /^\/|^https?:/.test(pwa.start_url + pwa.scope)) fail('webapp manifest start_url and scope must be relative');
  }
  // Every file the service worker precaches must exist, or its install fails.
  const sw = existsSync(join(WEBAPP, 'sw.js')) ? readFileSync(join(WEBAPP, 'sw.js'), 'utf8') : '';
  const shell = /const SHELL = \[([\s\S]*?)\];/.exec(sw);
  if (!shell) fail('webapp/sw.js must define its precache list as const SHELL = [...]');
  else {
    for (const [, ref] of shell[1].matchAll(/'([^']+)'/g)) {
      if (!existsSync(inWebapp(ref))) fail(`webapp/sw.js precaches a missing file: ${ref}`);
    }
  }
  const page = existsSync(join(WEBAPP, 'index.html')) ? readFileSync(join(WEBAPP, 'index.html'), 'utf8') : '';
  if (!/http-equiv="Content-Security-Policy"[^>]*script-src 'self'/.test(page)) fail("webapp/index.html must carry a CSP meta tag with script-src 'self'");
  if (/<script(?![^>]*\ssrc=)[^>]*>/i.test(page)) fail('webapp/index.html must not contain inline scripts');
  // Moodle text is teacher-authored HTML and the token lives on this origin: never inject HTML.
  for (const file of webappFiles.filter((p) => extname(p) === '.js')) {
    if (/\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML|document\.write/.test(readFileSync(file, 'utf8'))) {
      fail(`${rel(file)} injects HTML (use DOM nodes and textContent instead)`);
    }
  }
}

// 9. Colours --------------------------------------------------------------
// Moodle pages, the panels on them, popup, side panel, options, download page and website each carry a copy.
const themeFile = androidFiles.find((p) => p.endsWith('Theme.kt'));
if (!themeFile) fail('Theme.kt is missing, so the colours cannot be compared');
else {
  const kotlin = readFileSync(themeFile, 'utf8');
  const TOKENS = ['--bg-canvas', '--bg-surface', '--bg-elevated', '--bg-hover', '--text-primary', '--text-secondary', '--text-muted',
    '--border-subtle', '--border-strong', '--accent', '--accent-fill', '--accent-fg', '--success', '--warning', '--danger', '--bg-shell', '--text-shell'];
  // #rrggbb or rgba() -> aarrggbb, as Kotlin writes it
  const argb = (css) => {
    const hex = /^#([0-9a-f]{6})$/i.exec(css);
    if (hex) return `FF${hex[1].toUpperCase()}`;
    const rgba = /^rgba\((\d+), (\d+), (\d+), ([\d.]+)\)$/.exec(css);
    return rgba ? [rgba[4] * 255, rgba[1], rgba[2], rgba[3]].map((n) => Math.round(n).toString(16).padStart(2, '0')).join('').toUpperCase() : css;
  };
  const palettesIn = (source) => [...source.matchAll(/^\s+(?:true|false), Color[\s\S]*?\n\)/gm)].map(([block]) =>
    [...block.matchAll(/Color\(0x([0-9A-F]{8})\)|Color\.(Black|White)/g)].map((m) => m[1] || (m[2] === 'Black' ? 'FF000000' : 'FFFFFFFF')));
  const palettes = palettesIn(kotlin);
  const [midnight, oled, catppuccin, light] = palettes;
  const originals = palettesIn(readFileSync(themeFile.replace(/Theme\.kt$/, 'Original.kt'), 'utf8'));
  const original = { midnight: originals[0], oled: originals[1], catppuccin: originals[2], light: originals[3] };
  if ([palettes, originals].some((four) => four.length !== 4 || four.some((p) => p.length !== TOKENS.length))) fail('Theme.kt or Original.kt: the four palettes could not be read');
  else {
    const compare = (where, text, palette, base = '') => {
      TOKENS.forEach((token, i) => {
        const names = token === '--accent-fill' ? '(?:--mp-accent-fill|--accent-fill)' : token;
        const read = (source) => new RegExp(`(?:^|[\\s'])${names}'?: '?([^;'\\n]+)`).exec(source)?.[1];
        let value = read(text) ?? read(base);
        // The original look has no band of its own: the shell has the page's colours.
        if (/^var\(--(bg-canvas|text-primary)\)$/.test(value)) value = new RegExp(`--${value.slice(6, -1)}: ([^;]+);`).exec(text)?.[1];
        if (value === 'var(--mp-accent)') value = read(text.replaceAll('--accent:', '--mp-accent-fill:').replace('--mp-accent-fill: var(--mp-accent)', ''));
        if (!value) fail(`${where}: ${token} is missing`);
        else if (argb(value) !== palette[i]) fail(`${where}: ${token} is ${value}, but the app has ${palette[i]}`);
      });
    };
    const rule = (css, selector) => {
      const start = css.indexOf(selector);
      return start < 0 ? '' : css.slice(start, css.indexOf('}', start));
    };
    const page = readFileSync(join(EXT, 'content', 'content.css'), 'utf8');
    const base = rule(page, 'html[data-mp-active="true"][data-mp-theme="midnight"] {');
    compare('content.css (midnight)', base, midnight);
    for (const [name, palette] of Object.entries({ oled, catppuccin, light })) {
      compare(`content.css (${name})`, rule(page, `html[data-mp-active="true"][data-mp-theme="${name}"] {`), palette, base);
    }
    const pageOriginal = readFileSync(join(EXT, 'content', 'eredeti.css'), 'utf8');
    const themed = (name) => rule(pageOriginal, `html[data-mp-active="true"]:where([data-mp-look="eredeti"])[data-mp-theme="${name}"] {`);
    for (const [name, palette] of Object.entries(original)) compare(`content/eredeti.css (${name})`, themed(name), palette, themed('midnight'));
    const ownPages = readFileSync(join(EXT, 'eredeti.css'), 'utf8');
    compare('eredeti.css (dark)', rule(ownPages, ':root[data-look="eredeti"] {'), original.midnight);
    compare('eredeti.css (light, system)', rule(ownPages, ':root[data-look="eredeti"]:not([data-ui-scheme="dark"]) {'), original.light);
    compare('eredeti.css (light, chosen)', rule(ownPages, ':root[data-look="eredeti"][data-ui-scheme="light"] {'), original.light);
    const sheets = ['popup', 'sidepanel', 'options', 'download'].map((name) => [name, join(EXT, name, `${name}.css`)]);
    for (const [name, file] of [...sheets, ['website/styles', join(SITE, 'styles.css')]]) {
      const css = readFileSync(file, 'utf8');
      compare(`${name}.css (dark)`, rule(css, ':root {'), midnight);
      compare(`${name}.css (light, system)`, rule(css, ':root:not([data-ui-scheme="dark"]) {'), light);
      compare(`${name}.css (light, chosen)`, rule(css, ':root[data-ui-scheme="light"] {'), light);
    }
    if (existsSync(WEBAPP)) {
      const css = readFileSync(join(WEBAPP, 'app.css'), 'utf8');
      for (const [name, palette] of Object.entries({ midnight, oled, catppuccin, light })) compare(`app.css (${name})`, rule(css, `:root[data-theme="${name}"] {`), palette);
      compare('app.css (light, system)', rule(css, ':root:not([data-theme]) {'), light);
      for (const [name, palette] of Object.entries(original)) compare(`app.css (original, ${name})`, rule(css, `:root[data-look="eredeti"][data-theme="${name}"] {`), palette);
      compare('app.css (original, light, system)', rule(css, ':root[data-look="eredeti"]:not([data-theme]) {'), original.light);
    }
    const script = readFileSync(join(EXT, 'content', 'content.js'), 'utf8');
    const shadow = script.slice(script.indexOf('const SHADOW_PALETTES'));
    const accents = rule(shadow, 'const SHADOW_ACCENT_TOKENS');
    compare('content.js SHADOW_PALETTES.dark', rule(shadow, 'dark: {'), midnight, accents);
    // The accents there are only a fallback for midnight, so the light copy is read without them.
    const lightAccents = "'--accent': '#0e4a44', '--mp-accent-fill': '#0e4a44', '--accent-fg': '#ffffff'";
    compare('content.js SHADOW_PALETTES.light', rule(shadow, 'light: {'), light, lightAccents);

    const shadowOriginal = shadow.slice(shadow.indexOf('eredeti: {'));
    compare('content.js SHADOW_PALETTES.eredeti.dark', rule(shadowOriginal, 'dark: {'), original.midnight, "'--accent': '#6ca8ff', '--mp-accent-fill': '#2563eb', '--accent-fg': '#ffffff'");
    compare('content.js SHADOW_PALETTES.eredeti.light', rule(shadowOriginal, 'light: {'), original.light, "'--accent': '#2563eb', '--mp-accent-fill': '#2563eb', '--accent-fg': '#ffffff'");

    // The course covers: scripts/covers-art.mjs is the original, node scripts/covers.mjs writes the copies.
    for (const file of outdated()) fail(`${file}: the course covers differ from scripts/covers-art.mjs, run node scripts/covers.mjs`);

    // What the colour pickers show while nothing is chosen
    const pickers = (file, constant, named, fields) => {
      const source = readFileSync(join(EXT, ...file.split('/')), 'utf8');
      const start = source.indexOf(`const ${constant} = {`);
      const block = source.slice(start, source.indexOf('};', start));
      for (const [name, palette] of Object.entries(named)) {
        for (const [field, token] of Object.entries(fields)) {
          const value = new RegExp(`${name}: \\{[^}]*${field}: '(#[0-9a-f]{6})'`).exec(block)?.[1];
          const want = palette[TOKENS.indexOf(token)];
          if (start < 0 || !value || argb(value) !== want) fail(`${file} ${constant}.${name}.${field} is ${value}, but the app has ${want}`);
        }
      }
    };
    const shown = { accent: '--accent', bg: '--bg-canvas', surface: '--bg-surface' };
    pickers('options/options.js', 'THEME_COLOURS', { midnight, oled, catppuccin, light }, shown);
    pickers('options/options.js', 'ORIGINAL_COLOURS', original, shown);
  }
}

if (failures.length) {
  console.error(`Verification FAILED (${failures.length}):\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log(`Verification passed: ${jsFiles.length} JS files, ${textFiles.length} text files, manifest v${manifest.version}, content.css scoped, colours as in the app, website download points at the latest release${existsSync(WEBAPP) ? ', web app shell complete' : ''}.`);
