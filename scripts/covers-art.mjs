// The course covers, drawn by hand: this is the only place to change a picture, a colour or a subject word.
// `node scripts/covers.mjs` writes them into the extension, the web app, the Android app and the website.
//
// A picture is a list of flat shapes in a 100 x 132 box, from back to front. Each has an ink and a path;
// with a third value the path is a line of that width. What a picture is about stands between y 56 and 128,
// because the course's name covers the top. Small covers without a name show the part around it (BARE).

export const BOX = [0, 0, 100, 132];
export const BARE = [6, 32, 90, 118.8];

/** The inks of a cover, chosen by the course's id: paper, a darker paper, the main colour, a light and a dark one. */
export const INKS = [
  { ground: '#f26b3a', shade: '#db5426', main: '#ffd15c', light: '#fff3de', dark: '#571628' },
  { ground: '#f6c445', shade: '#e9ad20', main: '#dd4327', light: '#fff9e6', dark: '#1d3f8a' },
  { ground: '#f0a9c4', shade: '#e38bad', main: '#cf2f54', light: '#fff3f7', dark: '#43205f' },
  { ground: '#7cc6e8', shade: '#5bb0da', main: '#ffcb45', light: '#f6fcff', dark: '#0b3f6b' },
  { ground: '#b4d058', shade: '#99ba38', main: '#ee6331', light: '#fcfde8', dark: '#17503a' },
  { ground: '#f2e2c0', shade: '#e4cb98', main: '#c5362b', light: '#fffcf3', dark: '#1d3d4f' },
  { ground: '#4cc4b0', shade: '#2eaa95', main: '#ffd65f', light: '#f1fffa', dark: '#0f4250' },
  { ground: '#bbabf2', shade: '#a08de6', main: '#ff7d52', light: '#f8f5ff', dark: '#33297c' },
];

// ---- Shapes ------------------------------------------------------------------------------------
const n = (v) => String(Math.round(v * 100) / 100);
const oval = (x, y, rx, ry = rx) => `M${n(x - rx)} ${n(y)}a${n(rx)} ${n(ry)} 0 1 0 ${n(2 * rx)} 0a${n(rx)} ${n(ry)} 0 1 0 ${n(-2 * rx)} 0z`;
const box = (x, y, w, h, r = 0) => (r
  ? `M${n(x + r)} ${n(y)}h${n(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${n(h - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${r}h${n(2 * r - w)}a${r} ${r} 0 0 1 ${-r} ${-r}v${n(2 * r - h)}a${r} ${r} 0 0 1 ${r} ${-r}z`
  : `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}z`);
const poly = (...p) => `M${p.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}z`;
const line = (...p) => `M${p.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}`;
const round = (cx, cy, r, deg) => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];
/** Points beside a line: how far along it, and how far to its right. */
const along = ([x0, y0], [x1, y1]) => {
  const l = Math.hypot(x1 - x0, y1 - y0);
  const [ux, uy] = [(x1 - x0) / l, (y1 - y0) / l];
  return (t, s = 0) => [x0 + ux * t - uy * s, y0 + uy * t + ux * s];
};
const gear = (cx, cy, outer, inner, hole, teeth, turn = 0) => {
  const step = 360 / teeth;
  const points = [];
  for (let i = 0; i < teeth; i++) {
    const a = turn + i * step;
    points.push(round(cx, cy, inner, a - step * 0.3), round(cx, cy, outer, a - step * 0.19), round(cx, cy, outer, a + step * 0.19), round(cx, cy, inner, a + step * 0.3));
  }
  return poly(...points) + oval(cx, cy, hole);
};
const rays = (cx, cy, count, half, turn = 0) =>
  Array.from({ length: count }, (_, i) => poly([cx, cy], round(cx, cy, 150, turn + (i * 360) / count - half), round(cx, cy, 150, turn + (i * 360) / count + half))).join('');
const floor = (y) => box(-10, y, 120, 180 - y);

const pencil = along([20, 124], [86, 52]);
const stick = along([18, 88], [84, 66]);

// ---- Pictures ----------------------------------------------------------------------------------
/** By subject; the words are what a course's name must have a word beginning with. The first subject that fits wins. */
export const SUBJECTS = [
  ['testneveles', 'testnev sport torna uszas physical gym edzes', [
    ['shade', floor(114)],
    ['dark', oval(52, 124, 24, 3.5)],
    ['main', oval(52, 88, 31)],
    ['dark', `${line([52, 57], [52, 119])}M21 88h62M31 65a31 31 0 0 1 0 46M73 65a31 31 0 0 0 0 46`, 3],
    ['light', 'M12 70v-10M20 58l-6 -8', 3.5],
  ]],
  ['matek', 'matek matem math algebra geometr analizis statiszt valoszinus', [
    ['shade', 'M-10 180L110 48V180z'],
    ['light', 'M22 124a36 36 0 0 1 72 0zM44 124a14 14 0 0 1 28 0z'],
    ['dark', [150, 120, 90, 60, 30].map((a) => { const [x, y] = round(58, 124, 36, -a); const [u, v] = round(58, 124, 30, -a); return line([x, y], [u, v]); }).join(''), 2],
    ['main', `${poly([14, 58], [14, 124], [78, 124])}${poly([26, 86], [26, 112], [51, 112])}`],
    ['dark', [68, 78, 88, 98, 108].map((y) => line([14, y], [20, y])).join(''), 2.4],
  ]],
  ['tortenelem', 'tortenel tori history allampolgar regesz', [
    ['shade', oval(52, 156, 78, 46)],
    ['dark', line([51, 62], [51, 44]), 2.6],
    ['main', poly([51, 43], [70, 49], [51, 55])],
    ['light', `${box(38, 66, 26, 58)}${box(38, 60, 6, 7)}${box(48, 60, 6, 7)}${box(58, 60, 6, 7)}`],
    ['main', `${box(15, 80, 24, 46)}${box(15, 74, 6, 7)}${box(24, 74, 6, 7)}${box(33, 74, 6, 7)}${box(63, 80, 24, 46)}${box(63, 74, 6, 7)}${box(72, 74, 6, 7)}${box(81, 74, 6, 7)}${box(30, 96, 42, 30)}`],
    ['dark', `M42 126v-14a9 9 0 0 1 18 0v14z${box(24.5, 90, 5, 12, 2)}${box(72.5, 90, 5, 12, 2)}${box(48.5, 74, 5, 11, 2)}`],
  ]],
  ['foldrajz', 'foldrajz geograf geograph turi idegenforg', [
    ['shade', rays(50, 84, 10, 9, 8)],
    ['dark', 'M33 51a37.5 37.5 0 1 0 43 58M51 121v6', 4.4],
    ['dark', box(32, 123, 38, 5, 2)],
    ['light', oval(51, 83, 29)],
    ['main', 'M39 79C45 76 52 77 56 79C60 80 62 85 66 88C64 93 60 95 60 99C58 105 54 109 51 108C48 103 49 97 47 93C43 92 37 91 36 86C36 83 37 81 39 79zM42 73C41 68 45 66 48 63C50 59 56 57 60 58C67 60 73 66 76 72C77 76 74 79 70 78C66 78 64 76 60 76C56 75 54 72 51 72C48 73 45 76 42 73zM23.5 90C27 89 31 94 30 99C29 101 28 101 27.5 100C25 97 24 94 23.5 90zM28.5 66C31 61 36 57 41 56C41 61 36 65 32 69z'],
  ]],
  ['nyelv', 'angol nemet francia olasz spanyol orosz latin kinai japan idegen english german deutsch french spanish', [
    ['shade', 'M-10 60L110 180H-10z'],
    ['main', box(13, 60, 55, 40, 11)],
    ['main', poly([22, 92], [22, 114], [44, 96])],
    ['light', 'M34.5 74.5a6 6 0 1 1 8.6 5.4c-2.3 1.1 -2.6 2.4 -2.6 4.6', 4],
    ['light', oval(40.5, 91.5, 2.5)],
    ['shade', box(39, 85, 56, 38, 13)],
    ['light', box(42, 88, 50, 32, 11)],
    ['light', poly([84, 110], [84, 130], [62, 116])],
    ['dark', 'M53 99.5h28M53 108.5h17', 4],
  ]],
  ['magyar', 'magyar irodal nyelvtan helyesir fogalmaz literatur', [
    ['shade', floor(114)],
    ['light', 'M46 92C36 72 52 50 90 44C78 60 64 76 46 92z'],
    ['main', 'M46 92C64 76 78 60 90 44C94 70 76 94 46 92z'],
    ['dark', 'M38 106C52 84 66 66 86 48M57 79l1 -14M66 68l1 -11M60 76l13 1M69 65l12 0', 2.4],
    ['dark', `${box(18, 102, 42, 25, 6)}${box(27, 94, 24, 10, 2)}`],
    ['light', box(26, 110, 26, 10, 2)],
  ]],
  ['biologia', 'biolog termesz kornyez egeszseg noveny allat mezogazd kert elovilag okolog ecolog', [
    ['shade', oval(52, 80, 41)],
    ['dark', 'M52 98C52 84 51 76 53 62', 4],
    ['light', 'M52 84C34 87 18 76 16 58C36 56 52 66 52 84z'],
    ['dark', 'M52 74C54 56 68 46 88 47C88 66 74 78 52 74z'],
    ['shade', 'M27 66C36 70 43 75 48 81', 2],
    ['ground', 'M59 69C66 63 72 59 79 55', 2],
    ['main', `${poly([33, 103], [71, 103], [66, 127], [38, 127])}${box(29, 95, 46, 10, 2)}`],
    ['light', 'M37 112h30', 2.6],
  ]],
  ['kemia', 'kemi vegy chemis', [
    ['shade', floor(116)],
    ['light', 'M41 60h22v19l22 38a7 7 0 0 1 -6 10h-54a7 7 0 0 1 -6 -10l22 -38z'],
    ['main', 'M30.4 97.3C38 92 45 102 53 98C60 94 66 94 74 98l11 19a7 7 0 0 1 -6 10h-54a7 7 0 0 1 -6 -10z'],
    ['light', `${oval(42, 113, 4.5)}${oval(56, 118, 3)}${oval(63, 108, 5.5)}`],
    ['dark', box(37, 55, 30, 7, 3)],
    ['dark', `${oval(52, 86, 3)}${oval(47, 76, 2.2)}${oval(55, 68, 2.6)}`],
  ]],
  ['fizika', 'fizik physic', [
    ['shade', rays(52, 92, 12, 7.5)],
    ['main', 'M20 66h20v28a12 12 0 0 0 24 0v-28h20v28a32 32 0 0 1 -64 0z'],
    ['light', `${box(20, 62, 20, 15)}${box(64, 62, 20, 15)}`],
    ['dark', poly([55, 50], [43, 72], [51, 72], [47, 90], [61, 66], [53, 66])],
  ]],
  ['elektro', 'elektr villa aramkor', [
    ['shade', oval(52, 82, 44)],
    ['main', [180, 212, 328, 0].map((a) => line(round(52, 82, 34, a), round(52, 82, 41, a))).join(''), 4],
    ['light', 'M38 103C38 97 26 92 26 79a26 26 0 0 1 52 0C78 92 66 97 66 103z'],
    ['main', 'M45 102V84l7 7l7 -7v18', 3.4],
    ['dark', `${box(38, 105, 28, 6, 3)}${box(40, 113, 24, 6, 3)}${box(46, 121, 12, 5, 2.5)}`],
  ]],
  ['halozat', 'halozat network cisco ccna szerver server router', [
    ['shade', floor(118)],
    ['light', 'M24.8 70a38 38 0 0 1 54.4 0M33.4 78.8a26 26 0 0 1 37.2 0M42 87.6a14 14 0 0 1 20 0', 5.4],
    ['dark', 'M24 102L16 74M80 102L88 74', 4.4],
    ['dark', `${box(24, 121, 10, 5, 1)}${box(70, 121, 10, 5, 1)}`],
    ['main', box(15, 98, 74, 24, 7)],
    ['dark', `${oval(28, 110, 3.4)}${oval(39, 110, 3.4)}`],
    ['light', oval(50, 110, 3.4)],
    ['dark', 'M63 110h15', 3.4],
  ]],
  ['informatika', 'inform program szoftver adatbaz python java web digit szamitog algorit kodol coding computer mesterseges linux operacios rendszeruzem alkalmazas backend frontend =it =ikt', [
    ['shade', oval(52, 90, 46)],
    ['dark', box(20, 60, 64, 48, 6)],
    ['light', box(25.5, 65.5, 53, 36, 2)],
    ['main', 'M43 75l-9 8.5l9 8.5M61 75l9 8.5l-9 8.5', 4.6],
    ['dark', 'M55 73l-6 21', 3.4],
    ['main', 'M10 110h84l-4 9a5 5 0 0 1 -4 3h-68a5 5 0 0 1 -4 -3z'],
    ['dark', box(42, 110, 20, 4, 2)],
  ]],
  ['muszaki', 'gepesz gepelem gepjarm muszaki mechan auto mernok hegeszt cnc technol technik robot epit epulet', [
    ['shade', floor(112)],
    ['main', gear(44, 84, 32, 24, 10, 9)],
    ['light', gear(77, 111, 18.5, 13, 5, 7, 12)],
    ['dark', `${oval(44, 84, 4.5)}${oval(77, 111, 2.4)}`],
  ]],
  ['zene', 'enek zene music korus szolfezs', [
    ['shade', 'M-10 180L110 48V180z'],
    ['dark', oval(46, 92, 34)],
    ['shade', `${oval(46, 92, 27)}${oval(46, 92, 20)}`, 1.6],
    ['main', oval(46, 92, 12)],
    ['light', oval(46, 92, 2.6)],
    ['light', 'M71 116V82l19 -5v34', 4.6],
    ['light', `${oval(66, 117, 7.6, 5.8)}${oval(85, 112, 7.6, 5.8)}${poly([68.7, 80], [92.3, 74], [92.3, 84], [68.7, 90])}`],
  ]],
  ['media', 'media multimed mozgokep film foto video', [
    ['shade', rays(52, 100, 12, 7.5, 15)],
    ['light', poly(stick(-3, -7), stick(68, -7), stick(68, 6), stick(-3, 6))],
    ['dark', [4, 22, 40, 58].map((t) => poly(stick(t, -7), stick(t + 9, -7), stick(t + 3, 6), stick(t - 6, 6))).join('')],
    ['dark', box(17, 90, 70, 37, 4)],
    ['main', poly([44, 98], [44, 119], [63, 108.5])],
  ]],
  ['muveszet', 'muvesz rajz vizual fest grafik kezmuv szobr =art', [
    ['shade', oval(50, 92, 45)],
    ['light', 'M50 62C74 59 92 73 90 92C89 104 78 101 71 101C63 101 63 108 65 114C67 122 58 127 47 125C27 122 13 108 14 91C15 74 32 64 50 62z'],
    ['main', oval(34, 81, 7)],
    ['dark', oval(54, 75, 6)],
    ['ground', oval(73, 85, 6.5)],
    ['shade', `${oval(28, 100, 6)}${oval(45, 112, 5.5)}`],
    ['dark', line([90, 50], [58, 94]), 4.6],
    ['main', poly([62, 95], [54, 89], [48, 104])],
  ]],
  ['gazdasag', 'gazdas penz szamvit vallalk konyvel kozgazd marketing adozas keresked econom business logiszt munkavall', [
    ['shade', floor(116)],
    ['light', [[15, 108], [15, 99], [39.5, 117], [39.5, 99], [39.5, 90], [64, 108], [64, 90], [64, 72]].map(([x, y]) => box(x, y, 23.5, 8, 4)).join('')],
    ['main', [[15, 117], [39.5, 108], [39.5, 81], [64, 117], [64, 99], [64, 81], [64, 63]].map(([x, y]) => box(x, y, 23.5, 8, 4)).join('')],
    ['dark', 'M16 84L34 66L42 72L58 52M46 51h12.5v12', 4],
  ]],
  ['osztaly', 'osztaly ofo kozosseg', [
    ['shade', oval(52, 160, 80, 48)],
    ['light', box(18, 88, 68, 38)],
    ['main', poly([10, 90], [52, 58], [94, 90])],
    ['light', oval(52, 78, 7.5)],
    ['dark', 'M52 73.5v4.5l3 2.5', 2],
    ['dark', `M43 126v-15a9 9 0 0 1 18 0v15z${box(24, 97, 12, 12, 1)}${box(68, 97, 12, 12, 1)}`],
  ]],
];

/** For names that say nothing about the subject; the course's id picks one. */
export const OTHERS = [
  ['ceruza', [
    ['shade', 'M-10 180L110 48V180z'],
    ['main', poly(pencil(20, -9.5), pencil(78, -9.5), pencil(78, 9.5), pencil(20, 9.5))],
    ['light', poly(pencil(20, -3.2), pencil(78, -3.2), pencil(78, 3.2), pencil(20, 3.2))],
    ['light', poly(pencil(0), pencil(20, -9.5), pencil(20, 9.5))],
    ['dark', `${poly(pencil(0), pencil(7, -3.3), pencil(7, 3.3))}${poly(pencil(78, -9.5), pencil(85, -9.5), pencil(85, 9.5), pencil(78, 9.5))}`],
    ['light', poly(pencil(85, -9.5), pencil(95, -9.5), pencil(95, 9.5), pencil(85, 9.5))],
    ['dark', 'M34 124C42 116 46 130 54 123C61 117 64 129 72 123C77 119 80 121 84 123', 3],
  ]],
  ['repulo', [
    ['shade', oval(18, 132, 30)],
    ['shade', oval(58, 142, 28)],
    ['shade', oval(94, 130, 26)],
    ['light', 'M14 118C22 122 32 120 36 112', 2.8],
    ['light', poly([10, 82], [94, 52], [44, 94])],
    ['dark', poly([44, 94], [94, 52], [48, 118])],
    ['main', poly([56, 98], [94, 52], [78, 116])],
  ]],
  ['taska', [
    ['shade', oval(52, 92, 45)],
    ['dark', 'M42 64v-5a10 9 0 0 1 20 0v5', 4.4],
    ['dark', `${box(16, 92, 14, 28, 5)}${box(74, 92, 14, 28, 5)}`],
    ['main', 'M24 88a26 26 0 0 1 26 -26h4a26 26 0 0 1 26 26v32a7 7 0 0 1 -7 7h-42a7 7 0 0 1 -7 -7z'],
    ['light', box(33, 97, 38, 23, 5)],
    ['dark', 'M33 105h38M52 105v5M40 84h24', 3],
  ]],
  ['konyvek', [
    ['shade', floor(118)],
    ['main', box(14, 113, 74, 14, 3)],
    ['light', `${box(20, 99, 62, 14, 3)}${box(20, 117, 60, 6)}`],
    ['dark', box(16, 85, 66, 14, 3)],
    ['light', box(24, 89, 58, 6)],
    ['main', box(28, 99, 7, 14)],
    ['main', 'M52 64C45 58 36 63 37 73C38 81 44 86 49 85C51 84.500 53 84.500 55 85C60 86 66 81 67 73C68 63 59 58 52 64z'],
    ['dark', 'M52 65C52 60 53 57 56 54', 2.6],
    ['light', 'M56 59C58 53 64 51 69 52C68 58 62 61 56 59z'],
  ]],
  ['lampa', [
    ['shade', floor(118)],
    ['light', poly([53, 80], [76, 66], [98, 119], [42, 119])],
    ['dark', 'M30 122L22 92L48 66', 4.8],
    ['dark', `${box(12, 119, 38, 7, 3)}${oval(22, 92, 4.4)}`],
    ['main', 'M42 64L56 55C66 54 75 59 80 66L51 84C46 78 42 71 42 64z'],
  ]],
];
