// ==========================================================================
// BetterMoodle - Styling of the settings window (core/settings.js)
// A string, because the window lives in a Shadow DOM on Moodle pages. It uses only the colour
// tokens of the theme, so it looks right in every theme, also in those the users make.
// ==========================================================================
'use strict';

globalThis.BetterMoodleSettingsCss = `
.bms, .bms-shade {
  --fill: var(--mp-accent-fill, var(--accent-fill, var(--accent)));
  --r: max(6px, var(--mp-radius, 12px)); --ri: max(4px, var(--mp-radius-inner, 8px));
}
.bms-shade {
  position: fixed; inset: 0; z-index: 2147483005; display: grid; place-items: center;
  background: rgba(0, 0, 0, 0.64); transition: opacity 180ms ease-out; overscroll-behavior: contain;
}
.bms {
  position: relative; display: grid; grid-template-columns: 284px minmax(0, 1fr); overflow: hidden;
  width: min(1120px, calc(100vw - 48px)); height: min(800px, calc(100vh - 48px));
  border: 1px solid var(--border-strong); border-radius: calc(var(--r) + 2px); background: var(--bg-surface); color: var(--text-primary);
  font: 400 15px/1.45 "BM Gabarito", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  box-shadow: 0 24px 80px rgba(0, 0, 0, 0.5); text-align: left; -webkit-font-smoothing: antialiased;
}
.bms *, .bms *::before, .bms *::after { box-sizing: border-box; }
.bms :is(h1, h2, h3, h4, p, ul, figure) { margin: 0; padding: 0; }
.bms :is(button, input, select, textarea) { font: inherit; color: inherit; letter-spacing: inherit; }
.bms button { cursor: pointer; }
.bms [hidden] { display: none !important; }
.bms :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.bms ::placeholder { color: var(--text-muted); opacity: 1; }
.bms-num { font-variant-numeric: tabular-nums; }

/* ---- Opening ---- */
@keyframes bms-in { from { opacity: 0; transform: translateY(14px) scale(0.965); } }
@keyframes bms-fade { from { opacity: 0; } }
@keyframes bms-cover-in { from { opacity: 0; transform: perspective(520px) rotateY(-68deg); } }
@keyframes bms-text-in { from { opacity: 0; transform: translateX(-10px); } }
.bms-shade { animation: bms-fade 160ms ease-out; }
.bms-shade > .bms { animation: bms-in 240ms cubic-bezier(0.2, 0.9, 0.3, 1); }
.bms-shade.is-leaving { opacity: 0; }

/* ---- Table of contents ---- */
.bms-nav { display: flex; flex-direction: column; min-height: 0; background: var(--bg-canvas); border-right: 1px solid var(--border-subtle); }
.bms-nav-top { display: grid; gap: 14px; padding: 22px 18px 12px; }
.bms-title { display: flex; align-items: center; gap: 11px; font-size: 23px; font-weight: 800; letter-spacing: -0.015em; }
.bms-find { position: relative; display: block; }
.bms-find > svg { position: absolute; left: 12px; top: 11px; color: var(--text-muted); pointer-events: none; }
.bms-find input {
  width: 100%; height: 38px; padding: 0 34px 0 36px; border: 1px solid var(--border-strong); border-radius: var(--ri);
  background: var(--bg-surface); font-size: 15px;
}
.bms-find button { position: absolute; right: 4px; top: 4px; width: 30px; height: 30px; }
.bms-toc { flex: 1; min-height: 0; overflow-y: auto; padding: 4px 10px 20px; scrollbar-width: thin; scrollbar-color: var(--border-strong) transparent; overscroll-behavior: contain; }
.bms-toc h3 { padding: 14px 10px 5px; font-size: 13.5px; font-weight: 600; color: var(--text-muted); }
.bms-toc h3:first-child { padding-top: 4px; }
.bms-toc button {
  display: flex; align-items: center; gap: 12px; width: 100%; min-height: 40px; padding: 4px 10px; border: 0; border-radius: var(--ri);
  background: transparent; color: var(--text-secondary); font-size: 15.5px; font-weight: 600; text-align: left; transition: background-color 110ms ease-out, color 110ms ease-out;
}
.bms-toc button:hover { background: var(--bg-elevated); color: var(--text-primary); }
.bms-toc button[aria-current] { background: var(--bg-hover); color: var(--text-primary); }
.bms-toc .bms-cover { width: 23px; transition: transform 160ms ease-out; }
.bms-toc button:is(:hover, [aria-current]) .bms-cover { transform: translateY(-1px) rotate(-4deg); }

/* ---- Covers ---- */
.bms-cover { position: relative; display: block; flex: none; width: 112px; aspect-ratio: 96 / 126; overflow: hidden; border-radius: 2px 5px 5px 2px; background: var(--bg-hover); }
.bms-cover > svg { position: absolute; inset: 0; display: block; width: 100%; height: 100%; }
.bms-cover::after { content: ""; position: absolute; inset: 0 auto 0 0; width: max(2px, 5.5%); background: rgba(0, 0, 0, 0.17); }
.bms-cover-label { position: relative; display: block; padding: 8% 8% 7% 13%; background: #fff; color: #111114; font-size: 11.5px; font-weight: 700; line-height: 1.2; overflow-wrap: anywhere; }

/* ---- Right page ---- */
.bms-page { position: relative; min-width: 0; overflow-y: auto; scrollbar-color: var(--border-strong) transparent; overscroll-behavior: contain; }
.bms-sheet { max-width: 764px; margin: 0 auto; padding: 34px 40px 64px; }
.bms-open { display: flex; align-items: center; gap: 24px; padding-right: 40px; }
.bms-open .bms-cover { width: 92px; border-radius: 3px 8px 8px 3px; transform-origin: left center; animation: bms-cover-in 340ms cubic-bezier(0.2, 0.8, 0.3, 1); }
.bms-open > div { display: grid; gap: 5px; animation: bms-text-in 260ms ease-out; }
.bms-open h2 { font-size: 31px; font-weight: 800; line-height: 1.1; letter-spacing: -0.02em; text-wrap: balance; }
.bms-open p { max-width: 46ch; color: var(--text-secondary); font-size: 16px; text-wrap: pretty; }
.bms-tools { position: absolute; top: 18px; right: 18px; z-index: 3; display: flex; flex-direction: column-reverse; gap: 6px; }
.bms-tool { display: grid; place-items: center; width: 38px; height: 38px; border: 1px solid var(--border-strong); border-radius: var(--ri); background: var(--bg-surface); color: var(--text-secondary); transition: background-color 110ms ease-out, color 110ms ease-out; }
.bms-tool:hover { background: var(--bg-hover); color: var(--text-primary); }
.bms-back { display: inline-flex; align-items: center; gap: 7px; margin: 0 0 18px -10px; padding: 6px 12px 6px 8px; border: 0; border-radius: var(--ri); background: transparent; color: var(--text-secondary); font-weight: 600; }
.bms-back:hover { background: var(--bg-hover); color: var(--text-primary); }
.bms-to-toc { display: none; }

/* ---- Groups and rows ---- */
.bms-group { margin-top: 32px; }
.bms-group > h3 { margin-bottom: 11px; font-size: 19px; font-weight: 700; letter-spacing: -0.01em; }
.bms-group > .bms-note { margin: -6px 0 12px; } .bms-group > .bms-contents + .bms-note { margin-top: 0; }
.bms-contents { display: grid; gap: 4px; margin-bottom: 18px; padding-left: 20px; }
.bms-note { max-width: 62ch; color: var(--text-secondary); font-size: 14.5px; text-wrap: pretty; }
.bms-rows:not(:has(> :not([hidden]))), .bms-group:has(> .bms-rows):not(:has(> .bms-rows > :not([hidden]))) { display: none; }
.bms-rows { overflow: hidden; border: 1px solid var(--border-subtle); border-radius: var(--r); background: var(--bg-elevated); }
.bms-row { display: flex; align-items: center; gap: 10px 22px; min-height: 60px; margin-top: -1px; padding: 11px 16px; border-top: 1px solid var(--border-subtle); }
.bms-row-text { flex: 1; min-width: 0; display: grid; gap: 1px; }
.bms-row-text > b { font-size: 15.5px; font-weight: 600; }
.is-pointed { justify-self: start; border-radius: 3px; background: linear-gradient(color-mix(in srgb, var(--fill) 50%, transparent) 0 0) no-repeat 0 100% / 100% 62%; animation: bms-point 520ms cubic-bezier(0.3, 0, 0.2, 1) 160ms backwards; } h3.is-pointed { width: fit-content; }
@keyframes bms-point { from { background-size: 0 62%; } }
.bms-row-text > span { color: var(--text-secondary); font-size: 14px; line-height: 1.4; text-wrap: pretty; }
label.bms-row { cursor: pointer; }
.bms-row.has-cover { min-height: 78px; gap: 10px 16px; }
.bms-row > .bms-cover { width: 42px; border-radius: 2px 5px 5px 2px; transform-origin: 0 100%; transition: transform 200ms cubic-bezier(0.3, 1, 0.5, 1), filter 160ms ease-out; }
.bms-row:hover > .bms-cover { transform: rotate(-5deg); }
.bms-row.has-cover:has([aria-checked="false"]) > .bms-cover { filter: saturate(0.25) brightness(0.86); }
.bms-row-control { display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex: none; }
.bms-row.is-tall { flex-wrap: wrap; }
.bms-row.is-tall .bms-row-text { flex-basis: 100%; }
.bms-row.is-tall .bms-row-control { flex: 1; justify-content: stretch; }
.bms-row.is-tall .bms-input { flex: 1; width: 100%; }
.bms-row.is-tall .bms-segment { flex: 0 1 auto; }
.bms-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.bms-group:has(> .bms-newer[hidden]) { display: none; } .bms-newer { padding: 15px 16px 16px; border: 1px solid var(--border-subtle); border-radius: var(--r); background: var(--bg-elevated); } .bms-newer > a { margin-top: 12px; }
.bms-newer h4 { font-size: 17px; font-weight: 700; } .bms-newer ol { display: grid; gap: 12px; margin: 12px 0 0; padding-left: 1.4em; } .bms-newer li { font-size: 15px; } .bms-newer li > span { display: block; max-width: 56ch; text-wrap: pretty; } .bms-newer li > .bms-btn { margin-top: 8px; } .bms-newer .bms-btn { font-size: 14px; font-weight: 600; }

/* ---- Buttons ---- */
.bms-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 38px; padding: 6px 15px; border: 1px solid var(--border-strong); border-radius: var(--ri);
  background: transparent; font-size: 15px; font-weight: 600; text-decoration: none; white-space: nowrap; transition: background-color 110ms ease-out, transform 80ms ease-out;
}
a.bms-btn { color: inherit; }
.bms-btn:hover { background: var(--bg-hover); }
.bms-btn:active { transform: scale(0.97); }
.bms-btn:disabled { opacity: 0.5; cursor: default; transform: none; }
.bms-btn.is-main { border-color: var(--fill); background: var(--fill); color: var(--accent-fg); }
.bms-btn.is-main:hover { filter: brightness(1.07); }
.bms-btn.is-danger { color: var(--danger); }
.bms-btn.is-small { min-height: 32px; padding: 3px 11px; font-size: 14px; }
.bms-icon-btn { display: grid; place-items: center; width: 32px; height: 32px; padding: 0; border: 0; border-radius: var(--ri); background: transparent; color: var(--text-secondary); }
.bms-icon-btn:hover { background: var(--bg-hover); color: var(--text-primary); }

/* A switch: the tick is drawn as it turns on */
.bms-switch { position: relative; flex: none; width: 46px; height: 27px; padding: 0; border: 1px solid var(--border-strong); border-radius: 99px; background: var(--bg-surface); transition: background-color 160ms ease-out, border-color 160ms ease-out; }
.bms-switch > span { position: absolute; top: 3px; left: 3px; display: grid; place-items: center; width: 19px; height: 19px; border-radius: 99px; background: var(--text-secondary); transition: transform 220ms cubic-bezier(0.3, 1, 0.5, 1), background-color 160ms ease-out; }
.bms-switch svg { width: 13px; height: 13px; stroke: var(--fill); stroke-dasharray: 26; stroke-dashoffset: 26; stroke-width: 3; transition: stroke-dashoffset 200ms ease-out 60ms; }
.bms-switch[aria-checked="true"] { border-color: var(--fill); background: var(--fill); }
.bms-switch[aria-checked="true"] > span { transform: translateX(19px); background: var(--accent-fg); }
.bms-switch[aria-checked="true"] svg { stroke-dashoffset: 0; }
.bms-switch:active > span { width: 23px; }
.bms-switch[aria-checked="true"]:active > span { transform: translateX(15px); }

.bms-segment { display: inline-flex; flex-wrap: wrap; gap: 2px; padding: 3px; border: 1px solid var(--border-strong); border-radius: calc(var(--ri) + 2px); background: var(--bg-surface); }
.bms-segment button { min-height: 30px; padding: 3px 12px; border: 0; border-radius: var(--ri); background: transparent; color: var(--text-secondary); font-size: 14.5px; font-weight: 600; transition: background-color 110ms ease-out, color 110ms ease-out; }
.bms-segment button:hover { color: var(--text-primary); }
.bms-segment button[aria-pressed="true"] { background: var(--fill); color: var(--accent-fg); }

.bms :is(select, .bms-input) { height: 38px; padding: 0 12px; border: 1px solid var(--border-strong); border-radius: var(--ri); background: var(--bg-surface); font-size: 15px; }
.bms select { max-width: 240px; padding-right: 6px; cursor: pointer; }
.bms select option { background: var(--bg-surface); color: var(--text-primary); }
.bms-input { width: 210px; min-width: 0; }
.bms-input.is-wide { flex: 1; width: 100%; }
.bms-input.is-hex { width: 92px; }
.bms .bms-area { display: block; width: 100%; min-height: 132px; padding: 12px 14px; border: 1px solid var(--border-strong); border-radius: var(--ri); background: var(--bg-surface); font: 13.5px/1.5 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; resize: vertical; overflow-wrap: anywhere; }
.bms-input[aria-invalid="true"] { border-color: var(--danger); }

.bms-slider { display: flex; align-items: center; gap: 12px; width: 260px; }
.bms-slider output { min-width: 52px; color: var(--text-secondary); text-align: right; font-variant-numeric: tabular-nums; }
.bms-slider input { appearance: none; flex: 1; min-width: 0; height: 24px; margin: 0; background: transparent; cursor: pointer; }
.bms-slider input::-webkit-slider-runnable-track { height: 6px; border-radius: 9px; background: linear-gradient(to right, var(--fill) var(--at, 50%), var(--border-strong) var(--at, 50%)); }
.bms-slider input::-moz-range-track { height: 6px; border-radius: 9px; background: linear-gradient(to right, var(--fill) var(--at, 50%), var(--border-strong) var(--at, 50%)); }
.bms-slider input::-webkit-slider-thumb { appearance: none; width: 20px; height: 20px; margin-top: -7px; border: 3px solid var(--bg-elevated); border-radius: 50%; background: var(--fill); box-shadow: 0 0 0 1px var(--fill); transition: transform 110ms ease-out; }
.bms-slider input::-moz-range-thumb { width: 14px; height: 14px; border: 3px solid var(--bg-elevated); border-radius: 50%; background: var(--fill); box-shadow: 0 0 0 1px var(--fill); }
.bms-slider input:active::-webkit-slider-thumb { transform: scale(1.15); }

.bms input[type="color"] { appearance: none; flex: none; width: 38px; height: 38px; padding: 4px; border: 1px solid var(--border-strong); border-radius: var(--ri); background: var(--bg-surface); cursor: pointer; }
.bms input[type="color"]::-webkit-color-swatch-wrapper { padding: 0; }
.bms input[type="color"]::-webkit-color-swatch { border: 0; border-radius: calc(var(--ri) - 3px); }
.bms input[type="color"]::-moz-color-swatch { border: 0; border-radius: calc(var(--ri) - 3px); }

/* ---- Galleries: choices that show what they look like ---- */
.bms-gallery { display: grid; grid-template-columns: repeat(auto-fill, minmax(156px, 1fr)); gap: 14px 12px; }
.bms-gallery + h4, .bms-group > h4 { margin: 20px 0 9px; color: var(--text-secondary); font-size: 14.5px; font-weight: 600; }
.bms-choice { position: relative; display: grid; gap: 7px; min-width: 0; }
.bms-choice > button { display: grid; gap: 7px; width: 100%; padding: 0; border: 0; background: transparent; text-align: left; font-size: 14.5px; font-weight: 600; }
.bms-choice-name { display: flex; align-items: center; gap: 6px; min-width: 0; padding-left: 2px; }
.bms-choice-name > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bms-choice-name small { color: var(--text-muted); font-size: 13px; font-weight: 400; }
.bms-show { position: relative; display: block; width: 100%; height: 104px; overflow: hidden; border-radius: var(--r); background: var(--bg-elevated); box-shadow: 0 0 0 1px var(--border-strong); transition: box-shadow 130ms ease-out, transform 130ms ease-out; }
.bms-choice > button:hover .bms-show { transform: translateY(-2px); }
.bms-choice > button[aria-pressed="true"] .bms-show { box-shadow: 0 0 0 3px var(--fill); }
.bms-choice > button:focus-visible { outline: none; }
.bms-choice > button:focus-visible .bms-show { outline: 3px solid var(--accent); outline-offset: 2px; }
.bms-tick { position: absolute; right: 8px; top: 8px; display: grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; background: var(--fill); color: var(--accent-fg); opacity: 0; transform: scale(0.4); transition: opacity 120ms ease-out, transform 200ms cubic-bezier(0.3, 1, 0.5, 1); }
.bms-choice > button[aria-pressed="true"] .bms-tick { opacity: 1; transform: none; }
.bms-choice > .bms-icon-btn { position: absolute; top: 6px; right: 6px; background: rgba(0, 0, 0, 0.5); color: #fff; }

/* A tiny Moodle page in the colours of the theme */
.bms-mini { display: grid; grid-template-columns: 27% 1fr; height: 100%; background: var(--bg-canvas); }
.bms-mini > span:first-child { display: grid; align-content: start; gap: 5px; padding: 11px 8px; background: var(--bg-surface); border-right: 1px solid var(--border-subtle); }
.bms-mini i { display: block; height: 4px; border-radius: 3px; background: var(--text-muted); }
.bms-mini-book { display: flex; align-items: center; gap: 4px; }
.bms-mini-book::before { content: ""; width: 7px; height: 9px; border-radius: 1px 2px 2px 1px; background: var(--c); }
.bms-mini-book > i { flex: 1; opacity: 0.6; }
.bms-mini > span:last-child { display: grid; align-content: start; gap: 6px; padding: 11px 10px; }
.bms-mini-title { width: 58%; height: 7px !important; background: var(--text-primary) !important; }
.bms-mini-card { display: grid; gap: 5px; padding: 8px; border-radius: 4px; background: var(--bg-surface); }
.bms-mini-card > i:nth-child(2) { width: 70%; background: var(--accent); }
.bms-mini-btn { width: 34px; height: 11px !important; background: var(--accent-fill) !important; }

.bms-shelf { display: flex; align-items: flex-end; justify-content: center; gap: 5px; height: 100%; padding: 12px 10px 0; }
.bms-shelf .bms-cover { width: 45px; border-radius: 1px 4px 4px 1px; }
.bms-shelf .bms-cover:nth-child(2) { width: 52px; }
.bms-spines { display: flex; align-items: flex-end; gap: 3px; height: 100%; padding: 14px 14px 0; }
.bms-spines > span { position: relative; flex: 1; border-radius: 2px 2px 0 0; background: var(--g); }
.bms-spines > span::before { content: ""; position: absolute; inset: 9px 0 auto; height: 9px; background: var(--m); }
.bms-spines > span::after { content: ""; position: absolute; inset: auto 0 9px; height: 3px; background: var(--d); }
.bms-centre { display: grid; place-items: center; height: 100%; padding: 8px; }
.bms-letters { font-size: 40px; font-weight: 700; line-height: 1; }

/* ---- Courses, plugins and other lists with a cover ---- */
.bms-list { display: grid; border: 1px solid var(--border-subtle); border-radius: var(--r); background: var(--bg-elevated); }
.bms-item { display: flex; align-items: center; gap: 14px; padding: 11px 14px; min-width: 0; }
.bms-item + .bms-item, .bms-item + .bms-more, .bms-more + .bms-item { border-top: 1px solid var(--border-subtle); }
.bms-item > .bms-cover { width: 38px; }
.bms-item.is-off > .bms-cover { filter: grayscale(0.85); opacity: 0.7; }
.bms-item .bms-row-text > b { overflow-wrap: anywhere; }
.bms-name > .bms-input { flex: none; width: min(230px, 45%); } .bms-list + .bms-new-name { margin-top: 20px; } .bms-new-name > .bms-note:not(:empty) { margin-top: 10px; color: var(--danger); }
.bms-more { display: grid; padding: 4px 0 8px; background: var(--bg-surface); }
.bms-more > .bms-row { min-height: 52px; }
.bms-art { display: grid; grid-template-columns: repeat(auto-fill, minmax(62px, 1fr)); gap: 10px; }
.bms-art button { padding: 0; border: 0; border-radius: 2px 6px 6px 2px; background: transparent; transition: transform 120ms ease-out; }
.bms-art button:hover { transform: translateY(-3px); }
.bms-art .bms-cover { width: 100%; }
.bms-art .is-taken:not([aria-pressed="true"], :hover, :focus-visible) .bms-cover { opacity: 0.38; }
.bms-art button[aria-pressed="true"] { box-shadow: 0 0 0 2px var(--bg-surface), 0 0 0 5px var(--fill); }
.bms-dots { display: flex; flex-wrap: wrap; gap: 10px; }
.bms-dots button { width: 38px; height: 38px; padding: 0; border: 0; border-radius: 50%; background: linear-gradient(135deg, var(--g) 50%, var(--m) 50%); }
.bms-dots button[aria-pressed="true"] { box-shadow: 0 0 0 3px var(--bg-surface), 0 0 0 6px var(--fill); }

.bms-fields { display: grid; gap: 16px; margin-top: 24px; }
.bms-field { display: grid; gap: 6px; }
.bms-field > b { font-size: 15px; font-weight: 600; }
.bms-field > span { color: var(--text-secondary); font-size: 14px; }
.bms-colours { display: grid; grid-template-columns: repeat(auto-fill, minmax(216px, 1fr)); gap: 10px 14px; }
.bms-colour { display: flex; align-items: center; gap: 10px; min-width: 0; }
.bms-colour > span { flex: 1; min-width: 0; font-size: 14.5px; }
.bms-try { display: grid; gap: 10px; margin-top: 22px; padding: 18px; border: 1px solid var(--border-subtle); border-radius: var(--r); background: var(--bg-canvas); color: var(--text-primary); }
.bms-ratio { display: inline-flex; align-items: center; gap: 7px; font-size: 14px; }
.bms-ratio[data-tone="ok"] { color: var(--success); }
.bms-ratio[data-tone="warn"] { color: var(--warning); }
.bms-ratio[data-tone="bad"] { color: var(--danger); }
.bms-books { display: grid; grid-template-columns: repeat(auto-fit, minmax(66px, 1fr)); gap: 10px; margin-top: 22px; padding: 16px; }
.bms-books .bms-cover { width: 100%; }
.bms-inks { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 10px; }
.bms-inks > div { display: grid; justify-items: center; gap: 6px; }
.bms-inks input[type="color"] { width: min(100%, 38px); }
.bms-pair { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 14px; }
.bms-empty { padding: 18px; color: var(--text-secondary); }
.bms-warn { display: flex; gap: 12px; margin-top: 16px; padding: 13px 15px; border: 1px solid var(--warning); border-radius: var(--r); font-size: 14.5px; }
.bms-warn > svg { flex: none; margin-top: 2px; color: var(--warning); }
.bms-kbd { display: inline-flex; gap: 4px; }
.bms-kbd kbd { min-width: 26px; padding: 3px 8px; border: 1px solid var(--border-strong); border-bottom-width: 2px; border-radius: 5px; background: var(--bg-surface); font-size: 13.5px; font-weight: 600; line-height: 1.35; font-family: inherit; text-align: center; }
.bms-kbd.is-listening kbd { border-color: var(--accent); color: var(--accent); }

/* ---- Plugins ---- */
.bms-plugin { display: flex; align-items: center; gap: 20px; margin-top: 22px; }
.bms-plugin > .bms-cover { width: 74px; border-radius: 3px 7px 7px 3px; }
.bms-plugin > div { display: grid; gap: 5px; } .bms-plugin h3 { font-size: 21px; font-weight: 700; } .bms-plugin p:not(.bms-note) { max-width: 50ch; font-size: 16px; text-wrap: pretty; }
.bms-needs { display: grid; gap: 9px; list-style: none; } .bms-needs li { display: flex; align-items: center; gap: 11px; font-size: 15.5px; } .bms-needs svg { flex: none; color: var(--text-secondary); } .bms-needs + .bms-note { margin-top: 13px; }
.bms-code { margin-top: 22px; } .bms-code summary { cursor: pointer; font-weight: 600; } .bms-code pre, .bms-log { max-height: 320px; margin: 10px 0 0; padding: 13px 15px; overflow: auto; border: 1px solid var(--border-subtle); border-radius: var(--ri); background: var(--bg-canvas); font: 13px/1.5 ui-monospace, "Cascadia Mono", Consolas, monospace; white-space: pre-wrap; overflow-wrap: anywhere; }
.bms-log { min-height: 74px; max-height: 170px; margin: 0; color: var(--text-secondary); }
.bms .bms-area.is-code { min-height: 330px; white-space: pre; overflow-x: auto; overflow-wrap: normal; tab-size: 2; }

/* Taking a look at the page behind the window */
.bms-shade.is-peeking { background: transparent; pointer-events: none; }
.bms-shade.is-peeking > .bms { visibility: hidden; }
.bms-peek { position: fixed; bottom: 22px; left: 50%; display: none; transform: translateX(-50%); }
.bms-shade.is-peeking > .bms-peek { display: flex; pointer-events: auto; }
.bms-peek .bms-btn { min-height: 46px; padding: 8px 22px; box-shadow: 0 10px 34px rgba(0, 0, 0, 0.42); font: 600 16px/1.2 "BM Gabarito", system-ui, sans-serif; cursor: pointer; }

/* ---- As a whole page (options) ---- */
.bms.is-page { width: 100%; height: 100vh; height: 100dvh; border: 0; border-radius: 0; box-shadow: none; grid-template-columns: minmax(284px, calc(50vw - 240px)) minmax(0, 1fr); }
.bms.is-page.is-original { grid-template-columns: minmax(284px, calc(50vw - 330px)) minmax(0, 1fr); }
.bms.is-page .bms-nav > * { width: 284px; margin-left: auto; }
.bms.is-page .bms-sheet { margin-left: 0; }

/* ---- Phones: the contents first, then the page ---- */
@media (max-width: 780px) {
  .bms { grid-template-columns: 1fr; width: 100vw; height: 100vh; height: 100dvh; border: 0; border-radius: 0; }
  .bms.is-page, .bms.is-page.is-original { grid-template-columns: 1fr; }
  .bms.is-page .bms-nav > * { width: 100%; }
  .bms-nav { border-right: 0; }
  .bms-toc button { min-height: 50px; font-size: 17px; }
  .bms-toc .bms-cover { width: 28px; }
  .bms[data-at="page"] .bms-nav, .bms[data-at="toc"] .bms-page { display: none; }
  .bms-sheet { padding: 74px 18px 56px; }
  .bms-tools { position: fixed; top: 0; left: 0; right: 0; flex-direction: row; justify-content: flex-end; padding: 10px 12px; background: var(--bg-surface); border-bottom: 1px solid var(--border-subtle); }
  .bms[data-at="toc"] .bms-tools { left: auto; padding: 18px 14px; border: 0; background: transparent; }
  .bms.is-page[data-at="toc"] .bms-tools { display: none; }
  .bms-to-toc { display: grid; margin-right: auto; }
  .bms[data-at="toc"] .bms-to-toc { display: none; }
  .bms-open { gap: 16px; padding-right: 0; }
  .bms-open .bms-cover { width: 66px; }
  .bms-open h2 { font-size: 26px; }
  .bms-open p { font-size: 15px; }
  .bms-row { flex-wrap: wrap; }
  .bms-row:not(:has(> .bms-row-control > .bms-switch)) .bms-row-text { flex-basis: 100%; }
  .bms-row:not(:has(> .bms-row-control > .bms-switch)) .bms-row-control { flex: 1; justify-content: flex-start; }
  .bms-row.has-cover { flex-wrap: nowrap; }
  /* A plugin: its name beside the cover, what it does under them in the whole width */
  .bms:not(.is-original) .bms-row.has-cover { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; padding-block: 14px; } .bms:not(.is-original) .bms-row.has-cover[hidden] { display: none; }
  .bms:not(.is-original) .has-cover > .bms-row-text { display: contents; } .bms:not(.is-original) .has-cover > .bms-row-text > span { grid-row: 2; grid-column: 1 / -1; }
  /* Easier to hit than they look */
  .bms-row-control:has(> .bms-icon-btn) { gap: 14px; }
  .bms-icon-btn, .bms-btn, .bms-tool, .bms-segment button { position: relative; }
  .bms-icon-btn::after, .bms-btn::after, .bms-tool::after, .bms-segment button::after { content: ""; position: absolute; inset: -6px 0; } .bms-icon-btn::after { inset: -6px; } .bms-tool::after { inset: -4px; }
  .bms-slider { width: 100%; }
  .bms-inks { gap: 6px; }
  .bms-inks input[type="color"] { padding: 2px; height: 34px; }
  .bms-gallery { grid-template-columns: repeat(auto-fill, minmax(136px, 1fr)); }
}

/* The look from before the textbooks: no covers, the system font, smaller. */
.bms.is-original { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif; font-size: 14px; }
.bms.is-original :is(.bms-nav, .bms-open) .bms-cover { display: none; }
.bms.is-original .bms-row > .bms-cover { width: 30px; } .bms.is-original .bms-row.has-cover { min-height: 60px; }
.bms.is-original .bms-title { font-size: 18px; }
.bms.is-original .bms-open h2 { font-size: 22px; font-weight: 700; }
.bms.is-original .bms-group > h3 { font-size: 15px; }

.bms-shade.is-still, .is-still.bms, .is-still .bms, .is-still .bms *, .is-still.bms * { animation: none !important; transition: none !important; }
`;
