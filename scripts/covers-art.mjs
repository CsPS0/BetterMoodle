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
export const n = (v) => String(Math.round(v * 100) / 100);
export const oval = (x, y, rx, ry = rx) => `M${n(x - rx)} ${n(y)}a${n(rx)} ${n(ry)} 0 1 0 ${n(2 * rx)} 0a${n(rx)} ${n(ry)} 0 1 0 ${n(-2 * rx)} 0z`;
export const box = (x, y, w, h, r = 0) => (r
  ? `M${n(x + r)} ${n(y)}h${n(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${n(h - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${r}h${n(2 * r - w)}a${r} ${r} 0 0 1 ${-r} ${-r}v${n(2 * r - h)}a${r} ${r} 0 0 1 ${r} ${-r}z`
  : `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}z`);
export const poly = (...p) => `M${p.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}z`;
export const line = (...p) => `M${p.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}`;
export const round = (cx, cy, r, deg) => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];
/** Points beside a line: how far along it, and how far to its right. */
export const along = ([x0, y0], [x1, y1]) => {
  const l = Math.hypot(x1 - x0, y1 - y0);
  const [ux, uy] = [(x1 - x0) / l, (y1 - y0) / l];
  return (t, s = 0) => [x0 + ux * t - uy * s, y0 + uy * t + ux * s];
};
export const gear = (cx, cy, outer, inner, hole, teeth, turn = 0) => {
  const step = 360 / teeth;
  const points = [];
  for (let i = 0; i < teeth; i++) {
    const a = turn + i * step;
    points.push(round(cx, cy, inner, a - step * 0.3), round(cx, cy, outer, a - step * 0.19), round(cx, cy, outer, a + step * 0.19), round(cx, cy, inner, a + step * 0.3));
  }
  return poly(...points) + oval(cx, cy, hole);
};
export const rays = (cx, cy, count, half, turn = 0) =>
  Array.from({ length: count }, (_, i) => poly([cx, cy], round(cx, cy, 150, turn + (i * 360) / count - half), round(cx, cy, 150, turn + (i * 360) / count + half))).join('');
export const floor = (y) => box(-10, y, 120, 180 - y);

const pencil = along([20, 124], [86, 52]);
const stick = along([18, 88], [84, 66]);

// ---- Pictures ----------------------------------------------------------------------------------
const nib = along([61, 78], [90, 120]);
const saw = along([12, 102], [84, 62]);
const tube = along([24, 100], [80, 64]);
const starOf = (cx, cy, outer) => poly(...Array.from({ length: 10 }, (_, i) => round(cx, cy, i % 2 ? outer * 0.45 : outer, -90 + i * 36)));

/** What is taught about computers. These come first: "Frontend programozás és tesztelés" is about the first word. */
const COMPUTING = [
  ['mesterint', 'mesterseges artificial kunstlich neural chatgpt =ai =llm', [
    ['shade', oval(52, 92, 46)],
    ['dark', 'M52 68V57', 3.6],
    ['main', oval(52, 54, 4.6)],
    ['main', 'M24 160v-28a28 12 0 0 1 56 0v28z'],
    ['dark', `${box(43, 112, 18, 9, 1)}${box(15, 81, 8, 19, 3)}${box(81, 81, 8, 19, 3)}`],
    ['main', box(22, 67, 60, 47, 13)],
    ['light', box(30, 76, 44, 27, 9)],
    ['dark', `${oval(42, 87, 4.2)}${oval(62, 87, 4.2)}`],
    ['dark', 'M45 95.500c4.5 3 9.5 3 14 0', 2.6],
  ]],
  ['kontener', 'docker kontener container kubernetes podman devops ansible jenkins terraform', [
    ['shade', floor(114)],
    ['main', `${box(16, 86, 23, 18, 1)}${box(65, 86, 23, 18, 1)}${box(53, 67, 23, 18, 1)}`],
    ['light', `${box(40.5, 86, 23, 18, 1)}${box(28, 67, 23, 18, 1)}`],
    ['shade', [16, 40.5, 65].flatMap((x) => [6, 11.5, 17].map((i) => `M${n(x + i)} 90v10`)).join('') + [28, 53].flatMap((x) => [6, 11.5, 17].map((i) => `M${n(x + i)} 71v10`)).join(''), 2.2],
    ['dark', 'M64.5 48V58M54 66L64.5 57L75 66', 2.8],
    ['dark', 'M7 105h90l-8 15a7 7 0 0 1 -6 4h-62a7 7 0 0 1 -6 -4z'],
    ['light', 'M4 127c6 -5 10 -5 16 0s10 5 16 0s10 -5 16 0s10 5 16 0s10 -5 16 0s10 5 16 0', 3.4],
  ]],
  ['felho', 'felho cloud azure =aws serverless', [
    ['shade', floor(118)],
    ['dark', 'M52 104v14M28 122h48', 4],
    ['light', 'M28 108a17 17 0 0 1 -2 -33.900a26 26 0 0 1 46 -6a20 20 0 0 1 6 39.900z'],
    ['main', 'M41 100V81M33.5 88L41 80.500L48.5 88', 5],
    ['dark', 'M63 80v19M55.5 92L63 99.500L70.5 92', 5],
    ['main', box(40, 115, 24, 13, 4)],
    ['light', `${oval(47, 121.5, 2.2)}${oval(54, 121.5, 2.2)}`],
  ]],
  ['biztonsag', 'biztonsag kiberb kiberv informaciobizt adatbizt adatved cyber security sicherheit datenschutz hacking hacker titkosit kriptogr', [
    ['shade', rays(52, 90, 12, 7.5)],
    ['main', 'M52 53L85 63V88C85 108 70 121 52 129C34 121 19 108 19 88V63z'],
    ['light', 'M52 53L85 63V88C85 108 70 121 52 129z'],
    ['dark', 'M42.5 86v-7a9.5 9.5 0 0 1 19 0v7', 5],
    ['dark', box(35, 85, 34, 26, 5)],
    ['main', `${oval(52, 95, 3.8)}`],
    ['main', 'M52 96v7', 3.4],
  ]],
  ['jatekfejl', 'jatekfejl jatekprog jatektervez =game =games gamedev =unity unreal godot spieleentw spielentw gaming', [
    ['shade', oval(52, 92, 46)],
    ['light', 'M42 69a14 14 0 0 1 20 0M35 61a24 24 0 0 1 34 0', 4],
    ['main', 'M30 78h44c14 0 22 14 23 34c.6 10 -10 14 -16 6l-8 -10h-42l-8 10c-6 8 -16.6 4 -16 -6c1 -20 9 -34 23 -34z'],
    ['dark', 'M32 86v14M25 93h14', 6.4],
    ['light', `${oval(72, 85.5, 3.8)}${oval(72, 100.5, 3.8)}`],
    ['dark', `${oval(64.5, 93, 3.8)}${oval(79.5, 93, 3.8)}`],
    ['dark', 'M48.5 89h7', 3],
  ]],
  ['mobil', '=mobil mobilalk mobilapp mobilprog mobilfejl mobile android =ios flutter swift smartphone', [
    ['shade', 'M-10 60L110 180H-10z'],
    ['dark', box(28, 53, 46, 76, 8)],
    ['light', box(33, 61, 36, 58, 2)],
    ['main', `${box(37.5, 66, 12, 12, 3)}${box(52.5, 81, 12, 12, 3)}${box(37.5, 99, 27, 7, 3.5)}`],
    ['ground', `${box(52.5, 66, 12, 12, 3)}${box(37.5, 81, 12, 12, 3)}`],
    ['shade', 'M39 112.500h24', 3],
    ['light', 'M46 124h10', 2.4],
    ['main', oval(75, 61, 10)],
    ['light', 'M75 55.500v5.500M75 66v.1', 3.2],
  ]],
  ['backend', 'backend szerveroldal serverside =api =apis =php laravel =node nodejs django', [
    ['shade', floor(114)],
    ['main', `${box(14, 58, 62, 19, 4)}${box(14, 102, 62, 19, 4)}`],
    ['light', box(14, 80, 62, 19, 4)],
    ['dark', `${oval(24, 67.5, 2.8)}${oval(33, 67.5, 2.8)}${oval(24, 89.5, 2.8)}${oval(33, 89.5, 2.8)}${oval(24, 111.5, 2.8)}${oval(33, 111.5, 2.8)}`],
    ['dark', 'M50 67.500h18M50 89.500h18M46 111.500h8', 3.2],
    ['ground', gear(76, 107, 21, 15.5, 5.5, 8), 5],
    ['dark', gear(76, 107, 21, 15.5, 5.5, 8)],
  ]],
  ['frontend', 'frontend html css weblap webfejl webprog webdesign weboldal webtech webentw webseit webalk javascript typescript =react =angular =vue svelte =web =js', [
    ['shade', oval(52, 92, 46)],
    ['dark', box(12, 57, 80, 62, 6)],
    ['main', 'M12 71v-8a6 6 0 0 1 6 -6h68a6 6 0 0 1 6 6v8z'],
    ['light', `${oval(20, 64, 2.2)}${oval(27, 64, 2.2)}${oval(34, 64, 2.2)}`],
    ['light', box(16.5, 75, 71, 40, 2)],
    ['main', box(21, 80, 28, 17, 2)],
    ['dark', 'M55.5 82h27M55.5 88.500h27M55.5 95h15', 3],
    ['shade', `${box(21, 101, 19, 10, 2)}${box(43, 101, 19, 10, 2)}${box(65, 101, 18, 10, 2)}`],
    ['light', 'M69 99l25 10l-10.5 4.500l-4.5 10.500z', 5],
    ['dark', 'M69 99l25 10l-10.5 4.500l-4.5 10.500z'],
  ]],
  ['adatbazis', 'adatbaz database datenbank =sql mysql postgres mongodb nosql', [
    ['shade', rays(52, 92, 12, 7.5, 15)],
    ['main', 'M20 66v51a32 10.5 0 0 0 64 0v-51z'],
    ['dark', 'M21.6 84.200a31 10.5 0 0 0 60.8 0M21.6 101.200a31 10.5 0 0 0 60.8 0', 3],
    ['light', oval(52, 66, 32, 10.5)],
    ['light', `${oval(31, 82, 2.8)}${oval(31, 99, 2.8)}${oval(31, 116, 2.8)}`],
    ['light', 'M41 86.500c5 1 11 1.4 17 1M41 103.500c5 1 11 1.4 17 1M41 120.500c5 1 11 1.4 17 1', 2.6],
  ]],
  ['verzio', '=git github gitlab verziok versionsk versionsv =version', [
    ['shade', 'M-10 180L110 48V180z'],
    ['dark', 'M32 50V140', 5.2],
    ['main', 'M32 112C32 96 70 102 70 82V74', 5.8],
    ['light', `${oval(32, 68, 9)}${oval(32, 112, 9)}`],
    ['dark', `${oval(32, 68, 9)}${oval(32, 112, 9)}`, 4],
    ['main', oval(70, 70, 12)],
    ['light', oval(70, 70, 4.6)],
    ['light', 'M51 112h34M51 121h20', 3.8],
  ]],
  ['python', 'python pygame', [
    ['shade', floor(112)],
    ['main', 'M16 118H70a11.5 11.5 0 0 0 0 -23H38a11 11 0 0 1 0 -22h22', 13],
    ['main', oval(66, 72, 14, 10.5)],
    ['light', 'M24 118h.1M40 118h.1M56 118h.1M72 117h.1M66 95h.1M50 95h.1M34 93h.1M36 75h.1M49 73h.1', 5],
    ['light', oval(70, 68, 4)],
    ['dark', oval(71, 68, 2)],
    ['dark', 'M80 74h6l5 -4M86 74l5 4', 2.2],
  ]],
  ['java', '=java kotlin javafx jakarta', [
    ['shade', oval(50, 92, 45)],
    ['light', 'M34 74c-6 -6 6 -10 0 -17M47 74c-6 -6 6 -10 0 -17M60 74c-6 -6 6 -10 0 -17', 3.8],
    ['main', 'M72 89h5a10 10 0 0 1 0 20h-9', 5.6],
    ['main', 'M20 81h54v18a27 23 0 0 1 -54 0z'],
    ['dark', box(12, 121, 70, 6, 3)],
    ['light', 'M41 91c-5 0 -3.5 4 -4 6.500c-.2 1.7 -1 2.5 -3 2.500c2 0 2.8 .8 3 2.500c.5 2.5 -1 6.5 4 6.500M53 91c5 0 3.5 4 4 6.500c.2 1.7 1 2.5 3 2.500c-2 0 -2.8 .8 -3 2.500c-.5 2.5 1 6.5 -4 6.5', 3],
  ]],
  ['tesztel', 'tesztel szoftvertesz softwaretes testing =qa hibakeres debug', [
    ['shade', floor(112)],
    ['main', 'M69 109L88 128', 10],
    ['light', oval(46, 86, 30)],
    ['dark', oval(46, 86, 30), 6.4],
    ['dark', 'M35 82l-7 -4M34 90h-8M36 98l-6 5M57 82l7 -4M58 90h8M56 98l6 5M42 71l-3 -5M50 71l3 -5', 2.6],
    ['main', oval(46, 89, 12, 15)],
    ['dark', 'M37 79.500a9.5 9 0 0 1 18 0z'],
    ['dark', 'M46 80v23', 2.4],
    ['dark', `${oval(40.5, 90, 2)}${oval(51.5, 90, 2)}${oval(41.5, 97, 1.7)}${oval(50.5, 97, 1.7)}`],
  ]],
  ['algoritmus', 'algorit adatszerk adatstrukt datenstrukt struktogram folyamatabr programterv', [
    ['shade', oval(52, 90, 46)],
    ['dark', 'M52 64v12M30 91H23v18M74 91h7v18', 3.2],
    ['light', box(33, 54, 38, 13, 6.5)],
    ['main', poly([52, 73], [77, 91], [52, 109], [27, 91])],
    ['light', `${box(9, 108, 28, 17, 3)}${box(67, 108, 28, 17, 3)}`],
    ['dark', 'M47 88a5 5 0 1 1 7.3 4.500c-1.8 1 -2.3 1.9 -2.3 3.5', 3],
    ['dark', oval(52, 101, 2)],
    ['dark', 'M43 60.500h18M16 116.500h14M74 116.500h14', 3],
  ]],
  ['rendszer', 'linux windows ubuntu debian operacios rendszeruzem betriebssys operating sysadmin bash powershell virtualiz virtualis', [
    ['shade', floor(116)],
    ['dark', box(14, 55, 38, 72, 4)],
    ['light', `${box(20, 62, 26, 7, 1)}${box(20, 72, 26, 7, 1)}`],
    ['main', oval(28, 89, 5)],
    ['light', 'M21 104h10M21 111h10M21 118h10', 2.8],
    ['main', box(40, 78, 54, 42, 5)],
    ['light', `${oval(47, 83.5, 1.7)}${oval(52.5, 83.5, 1.7)}`],
    ['dark', box(44, 88, 46, 28, 1)],
    ['light', 'M50 95l5.5 4.500l-5.5 4.500M60 107h13', 3.2],
  ]],
  ['adat', 'adatelem adattud statiszt statist =data daten', [
    ['shade', 'M-10 180L110 60V180z'],
    ['light', box(12, 56, 80, 70, 6)],
    ['main', `${box(22, 97, 12, 20, 1.5)}${box(38, 87, 12, 30, 1.5)}${box(54, 101, 12, 16, 1.5)}${box(70, 81, 12, 36, 1.5)}`],
    ['dark', 'M19 118.500h66M28 85L44 73L60 85L78 65', 3.2],
    ['dark', `${oval(28, 85, 3.6)}${oval(44, 73, 3.6)}${oval(60, 85, 3.6)}${oval(78, 65, 3.6)}`],
  ]],
  ['iroda', 'irodai ugyvit gepir tablaz szovegsz excel =word =office powerpoint prezentac ecdl icdl textverarb tabellenk spreadsheet', [
    ['shade', oval(52, 92, 46)],
    ['light', box(13, 56, 62, 72, 4)],
    ['main', 'M17 56h54a4 4 0 0 1 4 4v10h-62v-10a4 4 0 0 1 4 -4z'],
    ['shade', 'M13 83h62M13 96h62M13 109h62M34 70v58M54.5 70v58', 1.8],
    ['main', box(35, 84, 18.6, 11)],
    ['dark', 'M19 63h20M18.5 76.500h10M18.5 89.500h10M18.5 102.500h10M18.5 115.500h10M39 76.500h10M39 102.500h10', 2.8],
    ['dark', box(60, 86, 34, 43, 5)],
    ['light', `${box(65, 91.5, 24, 9, 1.5)}${box(65, 105, 6, 6, 1)}${box(74, 105, 6, 6, 1)}${box(65, 115, 6, 8, 1)}${box(74, 115, 6, 8, 1)}`],
    ['main', box(83, 105, 6, 18, 1)],
  ]],
  ['haromd', '=3d =cad blender autocad solidworks fusion360 haromdim', [
    ['shade', floor(108)],
    ['light', poly([52, 56], [84, 72], [52, 88], [20, 72])],
    ['main', poly([20, 72], [52, 88], [52, 126], [20, 110])],
    ['dark', poly([84, 72], [52, 88], [52, 126], [84, 110])],
    ['light', [[52, 56], [84, 72], [20, 72], [52, 88], [20, 110], [84, 110], [52, 126]].map(([x, y]) => box(x - 3, y - 3, 6, 6, 1)).join('')],
    ['dark', [[52, 56], [84, 72], [20, 72], [52, 88], [20, 110], [84, 110], [52, 126]].map(([x, y]) => box(x - 3, y - 3, 6, 6, 1)).join(''), 1.6],
  ]],
  ['dizajn', 'design dizajn =ux =ui figma photoshop illustrator arculat tipogr kiadvany', [
    ['shade', 'M-10 60L110 180H-10z'],
    ['dark', 'M14 126C14 90 34 72 58 72', 4.4],
    ['main', 'M28 72H88', 3],
    ['main', `${oval(28, 72, 5)}${oval(88, 72, 5)}`],
    ['light', box(52, 66, 12, 12, 1.5)],
    ['dark', box(52, 66, 12, 12, 1.5), 3],
    ['dark', poly(nib(4), nib(20, -9), nib(38, -7), nib(38, 7), nib(20, 9))],
    ['light', line(nib(4), nib(22)), 2],
    ['light', oval(...nib(24), 2.8)],
    ['main', poly(nib(38, -8.5), nib(62, -8.5), nib(62, 8.5), nib(38, 8.5))],
  ]],
];

/** Subjects that would otherwise get the picture of a wider one. They stand between the languages and the sciences. */
const TRADES = [
  ['filozofia', 'filozof philosoph etika ethik ethics erkolcs', [
    ['shade', rays(52, 92, 12, 7.5)],
    ['light', box(35, 78, 34, 40)],
    ['shade', 'M41.5 83v31M48.5 83v31M55.5 83v31M62.5 83v31', 2.6],
    ['main', `${box(28, 57, 48, 8, 2)}${box(30, 117, 44, 5, 1)}${box(24, 122, 56, 6, 2)}`],
    ['main', 'M34 65h36v10h-36z'],
    ['main', `${oval(31, 72, 8.5)}`], ['main', `${oval(73, 72, 8.5)}`],
    ['dark', 'M31 72a2.5 2.5 0 1 1 3 2.500a4.6 4.6 0 1 1 1 -6M73 72a2.5 2.5 0 1 0 -3 2.500a4.6 4.6 0 1 0 -1 -6', 2],
  ]],
  ['hittan', 'hittan vallas relig biblia bibel =bible egyhaz teolog theolog', [
    ['shade', rays(52, 76, 12, 7.5)],
    ['main', 'M52 49C61 59 65 66 65 73a13 13 0 0 1 -26 0C39 66 46 61 52 49z'],
    ['light', 'M52 64c4 5 6.5 8 6.5 11.500a6.5 6.5 0 0 1 -13 0c0 -3.5 3 -6.5 6.5 -11.500z'],
    ['dark', 'M52 80v9', 2.8],
    ['light', box(37, 88, 30, 34, 3)],
    ['main', 'M37 91a3 3 0 0 1 3 -3h24a3 3 0 0 1 3 3v5a3 3 0 0 1 -6 0a3 3 0 0 0 -6 0v8a3 3 0 0 1 -6 0v-8a3 3 0 0 0 -6 0a3 3 0 0 1 -6 0z'],
    ['dark', 'M78 118a7 7 0 1 1 6 8', 4],
    ['dark', 'M18 117h62v3a8 8 0 0 1 -8 8h-46a8 8 0 0 1 -8 -8z'],
  ]],
  ['pszicho', 'pszich psych szociol soziol sociol pedagog padagog tanulasmod', [
    ['shade', oval(50, 90, 46)],
    ['main', 'M32 160V112C22 106 15 96 15 83C15 65 30 53 49 53C68 53 81 66 81 82L90 97a1.5 1.5 0 0 1 -1.3 2.200H81V108a8 8 0 0 1 -8 8H66V160z'],
    ['light', 'M48 101C33 91 28.5 84 28.5 77.500a9.7 9.7 0 0 1 19.5 -2.500a9.7 9.7 0 0 1 19.5 2.500C67.5 84 63 91 48 101z'],
    ['dark', 'M38 82h6l3 -6l4 11l3 -5h5', 2.6],
  ]],
  ['csillag', 'csillag astronom urkutat', [
    ['shade', floor(116)],
    ['light', `${starOf(24, 66, 8)}${starOf(86, 98, 5.5)}${oval(40, 56, 1.8)}${oval(12, 90, 1.8)}`],
    ['dark', 'M48 86L30 128M48 86L54 130M48 86L74 128', 4.2],
    ['dark', poly(tube(-10, -4.5), tube(2, -4.5), tube(2, 4.5), tube(-10, 4.5))],
    ['main', poly(tube(0, -8), tube(42, -8), tube(42, 8), tube(0, 8))],
    ['light', poly(tube(42, -10.5), tube(66, -10.5), tube(66, 10.5), tube(42, 10.5))],
    ['dark', poly(tube(39, -10.5), tube(45, -10.5), tube(45, 10.5), tube(39, 10.5))],
    ['dark', oval(48, 86, 5.5)],
  ]],
  ['kozleked', 'kresz kozleked gepjarmuvez jogositv verkehr traffic driving', [
    ['shade', 'M-14 180L38 84H66L118 180z'],
    ['light', 'M52 122v9M52 140v14', 5],
    ['dark', box(48.5, 112, 7, 60)],
    ['dark', box(34, 53, 36, 63, 10)],
    ['main', oval(52, 65.5, 7.6)],
    ['light', oval(52, 84.5, 7.6)],
    ['ground', oval(52, 103.5, 7.6)],
    ['dark', 'M26 62h10M26 81h10M26 100h10M68 62h10M68 81h10M68 100h10', 4.4],
  ]],
  ['konyha', 'szakacs cukrasz gasztron vendeglat konyha fozes elelmisz etelk cooking culinary =food =koch kochen gastronom ernahr hauswirt', [
    ['shade', floor(114)],
    ['light', 'M40 66c-5 -5 5 -8 0 -14M52 62c-5 -5 5 -8 0 -14M64 66c-5 -5 5 -8 0 -14', 3.4],
    ['dark', 'M20 100h-8M84 100h8', 6],
    ['main', 'M20 90h64v26a11 11 0 0 1 -11 11h-42a11 11 0 0 1 -11 -11z'],
    ['light', 'M18 89a34 17 0 0 1 68 0z'],
    ['dark', box(15, 87, 74, 6, 3)],
    ['dark', oval(52, 71, 4.4)],
    ['light', 'M29 103v8M29 118v.1', 3.6],
  ]],
  ['egeszseg', 'egeszseg apolas apolo orvos anatom elsoseg =health nursing medizin medicin gesundheit pflege', [
    ['shade', oval(52, 90, 46)],
    ['main', 'M50 122C22 103 13 90 13 77a18.5 18.5 0 0 1 37 -5a18.5 18.5 0 0 1 37 5C87 90 78 103 50 122z'],
    ['light', 'M20 88h15l6 -12l9 24l6 -12h23', 4.2],
    ['dark', oval(80, 113, 14)],
    ['light', 'M80 105.500v15M72.5 113h15', 5],
  ]],
  ['jog', '=jog jogi jogtan jogism jogtud =law =recht rechtsk rechtsw', [
    ['shade', 'M-10 180L110 48V180z'],
    ['dark', 'M52 60V122M20 70H84', 4.6],
    ['dark', 'M22 70L11 97M22 70L33 97M82 70L71 97M82 70L93 97', 2],
    ['light', 'M8 96h28a14 13 0 0 1 -28 0zM68 96h28a14 13 0 0 1 -28 0z'],
    ['main', oval(52, 60, 6.5)],
    ['main', `${box(39, 116, 26, 6, 2)}${box(32, 121, 40, 7, 2)}`],
  ]],
  ['szinhaz', 'szinhaz szinjat szinesz drama theater theatre', [
    ['shade', rays(52, 92, 12, 7.5, 15)],
    ['main', 'M46 76C59 83 77 83 90 76C95 104 87 121 68 129C49 121 41 104 46 76z'],
    ['dark', 'M56 98l8 -4M73 94l8 4', 3.4],
    ['dark', 'M58 116a10.5 9 0 0 1 21 0z'],
    ['light', 'M12 58C25 65 43 65 56 58C61 86 53 103 34 111C15 103 7 86 12 58z'],
    ['dark', 'M20 78a5 4.5 0 0 1 9.5 0M38.5 78a5 4.5 0 0 1 9.5 0', 3.4],
    ['dark', 'M22 88h24a12 11 0 0 1 -24 0z'],
  ]],
  ['divat', 'divat ruha varras varro textil fashion schneider sewing', [
    ['shade', oval(50, 92, 45)],
    ['main', box(19, 70, 32, 44, 1)],
    ['light', 'M19 78l32 5M19 87l32 5M19 96l32 5M19 105l32 5', 1.8],
    ['dark', `${box(14, 61, 42, 9, 3)}${box(14, 114, 42, 9, 3)}`],
    ['main', 'M51 107C66 118 74 102 74 88C74 74 82 58 88 63', 2.6],
    ['light', 'M91 60L70 124', 4],
    ['dark', 'M89.6 64.500L87.8 70', 1.6],
    ['light', oval(83, 114, 11.5)],
    ['dark', `${oval(79.5, 110.5, 1.9)}${oval(86.5, 110.5, 1.9)}${oval(79.5, 117.5, 1.9)}${oval(86.5, 117.5, 1.9)}`],
  ]],
  ['asztalos', 'asztalos faipar famegm famunk tischler holz woodwork carpent', [
    ['shade', floor(118)],
    ['main', box(4, 106, 96, 16, 2)],
    ['shade', 'M12 111h26M46 111h40M10 117h44M64 117h26', 2],
    ['light', poly(saw(0, -2), saw(58, -13), saw(58, 9), ...Array.from({ length: 13 }, (_, i) => saw(56 - i * 4.4, i % 2 ? 5.6 : 9.6)), saw(0, 5))],
    ['dark', `${poly(saw(55, -15), saw(80, -13), saw(82, 11), saw(55, 13))}${poly(saw(63, -6.5), saw(73, -5.5), saw(74, 4.5), saw(63, 5))}`],
    ['light', `${oval(26, 100, 1.5)}${oval(34, 102, 1.3)}${oval(20, 126, 1.6)}${oval(30, 127, 1.4)}${oval(40, 125.5, 1.6)}`],
  ]],
  ['mezogazd', 'mezogazd novenyterm allattenyeszt agrar agricult landwirt farming erdesz forstwirt', [
    ['shade', 'M-10 112C20 98 50 100 110 114V180H-10z'],
    ['dark', 'M77 86V66', 4.6],
    ['main', 'M30 86V61a3 3 0 0 1 3 -3h24a4 4 0 0 1 4 3l6 23h22a5 5 0 0 1 5 5v19H30z'],
    ['light', 'M37 82V65h18l4.5 17z'],
    ['dark', 'M82 92h6M82 99h6', 2.8],
    ['dark', `${oval(34, 108, 20)}${oval(80, 115, 13)}`],
    ['light', `${oval(34, 108, 8)}${oval(80, 115, 5)}`],
    ['shade', `${oval(34, 108, 14)}`, 2.4],
  ]],
  ['epites', 'epitesz epito epitoip magasep melyep architect architekt construct =bau bautechn hochbau tiefbau', [
    ['shade', floor(118)],
    ['main', box(46, 88, 46, 38, 1)],
    ['ground', 'M46 97.500h46M46 107h46M46 116.500h46M61 88v9.500M77 88v9.500M54 97.500v9.500M69 97.500v9.500M84 97.500v9.500M61 107v9.500M77 107v9.500M54 116.500v9.500M69 116.500v9.500M84 116.500v9.5', 1.7],
    ['dark', 'M26 126V54M10 66H92', 4.6],
    ['dark', 'M26 55L11 66M26 55L70 66M22 126h8', 2.6],
    ['dark', 'M76 66v10', 2.4],
    ['main', `${box(64, 76, 24, 8, 1)}${box(29, 70, 12, 13, 2)}`],
    ['dark', box(6, 66, 13, 11, 1.5)],
  ]],
  ['logiszt', 'logiszt logist raktar szallitm spedic spedit lagerlog', [
    ['shade', floor(116)],
    ['main', box(5, 62, 57, 48, 3)],
    ['light', box(20, 74, 27, 25, 2)],
    ['main', 'M33.5 76v7', 6],
    ['dark', 'M64 76h13a5 5 0 0 1 4 2l12.5 16a5 5 0 0 1 1 3v13H64z'],
    ['light', 'M69.5 81.500h7l8 11h-15z'],
    ['dark', box(5, 107, 90, 7, 2)],
    ['dark', `${oval(23, 116, 11)}${oval(76, 116, 11)}`],
    ['light', `${oval(23, 116, 4.4)}${oval(76, 116, 4.4)}`],
  ]],
  ['szepseg', 'szepseg fodrasz kozmet friseur kosmetik hairdress beauty', [
    ['shade', 'M-10 60L110 180H-10z'],
    ['light', 'M18 56L45 98M52 56L25 98', 6.4],
    ['dark', `${oval(20, 109, 9.5)}${oval(50, 109, 9.5)}`, 5.4],
    ['dark', oval(35, 82, 3)],
    ['main', box(66, 53, 11, 75, 3)],
    ['main', [58, 66, 74, 82, 90, 98, 106, 114, 122].map((y) => `M77 ${y}h15`).join(''), 3.8],
  ]],
];

/** By subject; the words are what a course's name must have a word beginning with. The first subject that fits wins. */
export const SUBJECTS = [
  ...COMPUTING,
  ['testneveles', 'testnev sport torna uszas physical =gym gymnast edzes turnen leibes', [
    ['shade', floor(114)],
    ['dark', oval(52, 124, 24, 3.5)],
    ['main', oval(52, 88, 31)],
    ['dark', `${line([52, 57], [52, 119])}M21 88h62M31 65a31 31 0 0 1 0 46M73 65a31 31 0 0 0 0 46`, 3],
    ['light', 'M12 70v-10M20 58l-6 -8', 3.5],
  ]],
  ['matek', 'matek matem math algebra geometr analizis valoszinus calculus rechnen', [
    ['shade', 'M-10 180L110 48V180z'],
    ['light', 'M22 124a36 36 0 0 1 72 0zM44 124a14 14 0 0 1 28 0z'],
    ['dark', [150, 120, 90, 60, 30].map((a) => { const [x, y] = round(58, 124, 36, -a); const [u, v] = round(58, 124, 30, -a); return line([x, y], [u, v]); }).join(''), 2],
    ['main', `${poly([14, 58], [14, 124], [78, 124])}${poly([26, 86], [26, 112], [51, 112])}`],
    ['dark', [68, 78, 88, 98, 108].map((y) => line([14, y], [20, y])).join(''), 2.4],
  ]],
  ['tortenelem', 'tortenel tori history geschicht allampolgar civic sozialk politik regesz', [
    ['shade', oval(52, 156, 78, 46)],
    ['dark', line([51, 62], [51, 44]), 2.6],
    ['main', poly([51, 43], [70, 49], [51, 55])],
    ['light', `${box(38, 66, 26, 58)}${box(38, 60, 6, 7)}${box(48, 60, 6, 7)}${box(58, 60, 6, 7)}`],
    ['main', `${box(15, 80, 24, 46)}${box(15, 74, 6, 7)}${box(24, 74, 6, 7)}${box(33, 74, 6, 7)}${box(63, 80, 24, 46)}${box(63, 74, 6, 7)}${box(72, 74, 6, 7)}${box(81, 74, 6, 7)}${box(30, 96, 42, 30)}`],
    ['dark', `M42 126v-14a9 9 0 0 1 18 0v14z${box(24.5, 90, 5, 12, 2)}${box(72.5, 90, 5, 12, 2)}${box(48.5, 74, 5, 11, 2)}`],
  ]],
  ['foldrajz', 'foldrajz geograf geograph erdkunde turi touri idegenforg', [
    ['shade', rays(50, 84, 10, 9, 8)],
    ['dark', 'M33 51a37.5 37.5 0 1 0 43 58M51 121v6', 4.4],
    ['dark', box(32, 123, 38, 5, 2)],
    ['light', oval(51, 83, 29)],
    ['main', 'M39 79C45 76 52 77 56 79C60 80 62 85 66 88C64 93 60 95 60 99C58 105 54 109 51 108C48 103 49 97 47 93C43 92 37 91 36 86C36 83 37 81 39 79zM42 73C41 68 45 66 48 63C50 59 56 57 60 58C67 60 73 66 76 72C77 76 74 79 70 78C66 78 64 76 60 76C56 75 54 72 51 72C48 73 45 76 42 73zM23.5 90C27 89 31 94 30 99C29 101 28 101 27.5 100C25 97 24 94 23.5 90zM28.5 66C31 61 36 57 41 56C41 61 36 65 32 69z'],
  ]],
  ['nyelv', 'angol nemet francia olasz spanyol orosz latin kinai japan idegen english german deutsch french spanish franzos italien spanisch russisch language fremdsprach', [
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
  ['magyar', 'magyar irodal nyelvtan helyesir fogalmaz literatur grammat rechtschr', [
    ['shade', floor(114)],
    ['light', 'M46 92C36 72 52 50 90 44C78 60 64 76 46 92z'],
    ['main', 'M46 92C64 76 78 60 90 44C94 70 76 94 46 92z'],
    ['dark', 'M38 106C52 84 66 66 86 48M57 79l1 -14M66 68l1 -11M60 76l13 1M69 65l12 0', 2.4],
    ['dark', `${box(18, 102, 42, 25, 6)}${box(27, 94, 24, 10, 2)}`],
    ['light', box(26, 110, 26, 10, 2)],
  ]],
  ...TRADES,
  ['biologia', 'biolog termesz kornyez noveny allat kert elovilag okolog ecolog naturw umwelt', [
    ['shade', oval(52, 80, 41)],
    ['dark', 'M52 98C52 84 51 76 53 62', 4],
    ['light', 'M52 84C34 87 18 76 16 58C36 56 52 66 52 84z'],
    ['dark', 'M52 74C54 56 68 46 88 47C88 66 74 78 52 74z'],
    ['shade', 'M27 66C36 70 43 75 48 81', 2],
    ['ground', 'M59 69C66 63 72 59 79 55', 2],
    ['main', `${poly([33, 103], [71, 103], [66, 127], [38, 127])}${box(29, 95, 46, 10, 2)}`],
    ['light', 'M37 112h30', 2.6],
  ]],
  ['kemia', 'kemi vegy chemi', [
    ['shade', floor(116)],
    ['light', 'M41 60h22v19l22 38a7 7 0 0 1 -6 10h-54a7 7 0 0 1 -6 -10l22 -38z'],
    ['main', 'M30.4 97.3C38 92 45 102 53 98C60 94 66 94 74 98l11 19a7 7 0 0 1 -6 10h-54a7 7 0 0 1 -6 -10z'],
    ['light', `${oval(42, 113, 4.5)}${oval(56, 118, 3)}${oval(63, 108, 5.5)}`],
    ['dark', box(37, 55, 30, 7, 3)],
    ['dark', `${oval(52, 86, 3)}${oval(47, 76, 2.2)}${oval(55, 68, 2.6)}`],
  ]],
  ['fizika', 'fizik physi', [
    ['shade', rays(52, 92, 12, 7.5)],
    ['main', 'M20 66h20v28a12 12 0 0 0 24 0v-28h20v28a32 32 0 0 1 -64 0z'],
    ['light', `${box(20, 62, 20, 15)}${box(64, 62, 20, 15)}`],
    ['dark', poly([55, 50], [43, 72], [51, 72], [47, 90], [61, 66], [53, 66])],
  ]],
  ['elektro', 'elektr electr villa aramkor', [
    ['shade', oval(52, 82, 44)],
    ['main', [180, 212, 328, 0].map((a) => line(round(52, 82, 34, a), round(52, 82, 41, a))).join(''), 4],
    ['light', 'M38 103C38 97 26 92 26 79a26 26 0 0 1 52 0C78 92 66 97 66 103z'],
    ['main', 'M45 102V84l7 7l7 -7v18', 3.4],
    ['dark', `${box(38, 105, 28, 6, 3)}${box(40, 113, 24, 6, 3)}${box(46, 121, 12, 5, 2.5)}`],
  ]],
  ['halozat', 'halozat network netzwerk cisco ccna szerver server router', [
    ['shade', floor(118)],
    ['light', 'M24.8 70a38 38 0 0 1 54.4 0M33.4 78.8a26 26 0 0 1 37.2 0M42 87.6a14 14 0 0 1 20 0', 5.4],
    ['dark', 'M24 102L16 74M80 102L88 74', 4.4],
    ['dark', `${box(24, 121, 10, 5, 1)}${box(70, 121, 10, 5, 1)}`],
    ['main', box(15, 98, 74, 24, 7)],
    ['dark', `${oval(28, 110, 3.4)}${oval(39, 110, 3.4)}`],
    ['light', oval(50, 110, 3.4)],
    ['dark', 'M63 110h15', 3.4],
  ]],
  ['robotika', 'robot arduino mikrokontr mikrovez microcontr raspberry =iot embedded beagyaz automatiz automatis mechatron =plc', [
    ['shade', floor(116)],
    ['main', 'M32 112L40 74', 10],
    ['light', 'M40 74L74 63', 8],
    ['dark', `${oval(40, 74, 7.5)}${oval(74, 63, 6)}${oval(32, 110, 6)}`],
    ['light', `${oval(40, 74, 2.8)}${oval(74, 63, 2.2)}`],
    ['dark', 'M74 66v9M65 90v-7a9 7 0 0 1 18 0v7', 4.4],
    ['main', box(67.5, 86, 13, 13, 2)],
    ['dark', 'M18 126v-5a14 12 0 0 1 28 0v5z'],
    ['dark', box(12, 122, 40, 6, 2)],
    ['dark', box(57, 113, 36, 8, 4)],
    ['light', `${oval(64, 117, 2)}${oval(75, 117, 2)}${oval(86, 117, 2)}`],
  ]],
  ['informatika', 'inform program szoftver software digit szamitog kodol codier coding computer alkalmazas anwendung csharp =rust golang =it =ikt =ict', [
    ['shade', oval(52, 90, 46)],
    ['dark', box(20, 60, 64, 48, 6)],
    ['light', box(25.5, 65.5, 53, 36, 2)],
    ['main', 'M43 75l-9 8.5l9 8.5M61 75l9 8.5l-9 8.5', 4.6],
    ['dark', 'M55 73l-6 21', 3.4],
    ['main', 'M10 110h84l-4 9a5 5 0 0 1 -4 3h-68a5 5 0 0 1 -4 -3z'],
    ['dark', box(42, 110, 20, 4, 2)],
  ]],
  ['muszaki', 'gepesz gepelem gepjarm muszaki mechan maschin auto mernok engineer hegeszt cnc technol technik werkst epit epulet', [
    ['shade', floor(112)],
    ['main', gear(44, 84, 32, 24, 10, 9)],
    ['light', gear(77, 111, 18.5, 13, 5, 7, 12)],
    ['dark', `${oval(44, 84, 4.5)}${oval(77, 111, 2.4)}`],
  ]],
  ['zene', 'enek zene music musik korus szolfezs chor choir', [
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
  ['muveszet', 'muvesz rajz vizual fest grafik kezmuv szobr kunst zeichn =art =arts', [
    ['shade', oval(50, 92, 45)],
    ['light', 'M50 62C74 59 92 73 90 92C89 104 78 101 71 101C63 101 63 108 65 114C67 122 58 127 47 125C27 122 13 108 14 91C15 74 32 64 50 62z'],
    ['main', oval(34, 81, 7)],
    ['dark', oval(54, 75, 6)],
    ['ground', oval(73, 85, 6.5)],
    ['shade', `${oval(28, 100, 6)}${oval(45, 112, 5.5)}`],
    ['dark', line([90, 50], [58, 94]), 4.6],
    ['main', poly([62, 95], [54, 89], [48, 104])],
  ]],
  ['gazdasag', 'gazdas penz szamvit vallalk konyvel kozgazd marketing adozas keresked econom business account finanz financ wirtsch buchhalt munkavall', [
    ['shade', floor(116)],
    ['light', [[15, 108], [15, 99], [39.5, 117], [39.5, 99], [39.5, 90], [64, 108], [64, 90], [64, 72]].map(([x, y]) => box(x, y, 23.5, 8, 4)).join('')],
    ['main', [[15, 117], [39.5, 108], [39.5, 81], [64, 117], [64, 99], [64, 81], [64, 63]].map(([x, y]) => box(x, y, 23.5, 8, 4)).join('')],
    ['dark', 'M16 84L34 66L42 72L58 52M46 51h12.5v12', 4],
  ]],
  ['osztaly', 'osztaly ofo kozosseg klassen homeroom', [
    ['shade', oval(52, 160, 80, 48)],
    ['light', box(18, 88, 68, 38)],
    ['main', poly([10, 90], [52, 58], [94, 90])],
    ['light', oval(52, 78, 7.5)],
    ['dark', 'M52 73.5v4.5l3 2.5', 2],
    ['dark', `M43 126v-15a9 9 0 0 1 18 0v15z${box(24, 97, 12, 12, 1)}${box(68, 97, 12, 12, 1)}`],
  ]],
  ['projekt', 'projekt project scrum agil', [
    ['shade', floor(116)],
    ['dark', 'M28 112l-7 17M76 112l7 17', 4.6],
    ['dark', box(9, 56, 86, 60, 4)],
    ['light', box(13.5, 60.5, 77, 51, 1)],
    ['shade', 'M39.5 66v40M64.5 66v40', 2],
    ['main', `${box(18, 66, 17, 16, 1)}${box(43.5, 85, 17, 16, 1)}${box(69, 66, 17, 16, 1)}`],
    ['ground', `${box(18, 87, 17, 16, 1)}${box(43.5, 64, 17, 16, 1)}`],
    ['dark', 'M22 72h9M22 93h9M47.5 70h9M47.5 91h9M22 76.500h5M73 74.500l3.2 3.200l6 -7', 2.2],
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
    ['main', 'M52 64C45 58 36 63 37 73C38 81 44 86 49 85C51 84.5 53 84.5 55 85C60 86 66 81 67 73C68 63 59 58 52 64z'],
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

// ---- Books of BetterMoodle itself ----------------------------------------------------------------
const turned = (x, y, deg, length) => along([x, y], round(x, y, length, deg - 90));
const card = (at, from, to, half) => poly(at(from, -half), at(to, -half), at(to, half), at(from, half));
const star = (cx, cy, outer, inner, points = 5) => poly(...Array.from({ length: points * 2 }, (_, i) => round(cx, cy, i % 2 ? inner : outer, -90 + (i * 180) / points)));
const fan = [58, 29, 0].map((deg) => turned(34, 120, deg, 62));
const flash = [turned(52, 128, -14, 70), turned(56, 126, 9, 70)];

/** The pages of the settings and the plugins stand on the shelf as books too. Plugins may use any of these. */
export const EXTRAS = [
  ['temak', [
    ['shade', floor(116)],
    ['light', card(fan[0], -8, 60, 11)], ['shade', card(fan[0], 44, 55, 7)],
    ['main', card(fan[1], -8, 60, 11)], ['light', card(fan[1], 44, 55, 7)],
    ['dark', card(fan[2], -8, 60, 11)], ['main', card(fan[2], 44, 55, 7)],
    ['light', oval(34, 120, 3.4)],
  ]],
  ['boritok', [
    ['shade', floor(120)],
    ['main', box(16, 66, 19, 58, 2)], ['light', box(16, 74, 19, 9)],
    ['light', box(37, 56, 22, 68, 2)], ['dark', `${box(37, 64, 22, 4)}${box(37, 108, 22, 4)}`], ['main', oval(48, 86, 6)],
    ['dark', poly([62, 74], [79, 69], [93, 119], [76, 124])], ['main', poly([65, 84], [82, 79], [84.5, 88], [67.5, 93])],
  ]],
  ['elrendezes', [
    ['shade', oval(52, 92, 47)],
    ['light', box(12, 62, 80, 60, 6)],
    ['main', 'M18 62h18v60h-18a6 6 0 0 1 -6 -6v-48a6 6 0 0 1 6 -6z'],
    ['dark', 'M19 74h10M19 83h10M19 92h6', 3.4],
    ['dark', box(43, 70, 42, 9, 2)],
    ['shade', `${box(43, 85, 19, 29, 2)}${box(66, 85, 19, 13, 2)}`],
    ['main', box(66, 102, 19, 12, 2)],
  ]],
  ['nevek', [
    ['shade', floor(114)],
    ['light', box(12, 58, 80, 58, 7)],
    ['main', 'M12 76v-11a7 7 0 0 1 7 -7h66a7 7 0 0 1 7 7v11z'],
    ['light', 'M24 67.5h22', 4],
    ['shade', 'M24 104h52', 3],
    ['dark', 'M25 97C30 82 35 82 35 90C35 99 42 98 45 90C47 85 51 86 51 91C51 97 57 97 61 91', 4.6],
    ['dark', poly([64, 88], [66.5, 78.5], [98, 47], [105, 54], [73.5, 85.5])],
  ]],
  ['mozgas', [
    ['shade', 'M-10 116C20 92 40 136 110 100V180H-10z'],
    ['light', 'M10 116C24 122 36 118 40 108M22 128C32 130 42 127 47 118', 3],
    ['light', poly([14, 76], [96, 50], [47, 91])],
    ['dark', poly([47, 91], [96, 50], [52, 114])],
    ['main', poly([59, 95], [96, 50], [80, 112])],
  ]],
  ['hatter', [
    ['shade', floor(118)],
    ['dark', box(11, 58, 82, 66, 4)],
    ['light', box(17, 64, 70, 54)],
    ['main', oval(67, 81, 8)],
    ['shade', 'M17 118V100L36 78L58 104L66 96L87 114V118z'],
    ['dark', 'M17 118V112L40 96L60 112L70 106L87 118z'],
  ]],
  ['ikonok', [
    ['shade', rays(52, 92, 10, 9)],
    ['light', star(52, 92, 41, 33, 14)],
    ['main', oval(52, 92, 27)],
    ['light', star(52, 93, 18, 8)],
  ]],
  ['tananyag', [
    ['shade', floor(114)],
    ['dark', 'M16 66h26l7 8h35a5 5 0 0 1 5 5v44h-78v-52a5 5 0 0 1 5 -5z'],
    ['light', box(20, 78, 62, 40, 2)],
    ['main', 'M11 88h82l-6 34a5 5 0 0 1 -5 4h-60a5 5 0 0 1 -5 -4z'],
    ['light', poly([45, 97], [45, 117], [63, 107])],
  ]],
  ['feladatok', [
    ['shade', oval(52, 92, 47)],
    ['dark', box(22, 60, 60, 68, 6)],
    ['light', box(27, 67, 50, 56, 2)],
    ['main', box(39, 55, 26, 13, 4)],
    ['main', 'M33 81l4 4l7 -8M33 97l4 4l7 -8', 3.8],
    ['dark', 'M51 82h19M51 98h19M35 113h35', 3.4],
  ]],
  ['kiegeszitok', [
    ['shade', oval(52, 92, 47)],
    ['main', `M22 72H40a9.5 9.5 0 1 1 15 0H73V90a9.5 9.5 0 1 1 0 15V123H55a9.5 9.5 0 1 0 -15 0H22V105a9.5 9.5 0 1 0 0 -15z`],
    ['light', 'M29 79h8', 3.6],
  ]],
  ['billentyuk', [
    ['shade', floor(108)],
    ['dark', box(9, 68, 86, 54, 7)],
    ['light', [16, 32, 48, 64].map((x) => box(x, 75, 12, 11, 2)).join('') + [20, 36, 52].map((x) => box(x, 90, 12, 11, 2)).join('') + box(30, 105, 44, 10, 2)],
    ['main', `${box(80, 75, 9, 26, 2)}${box(68, 90, 9, 11, 2)}`],
  ]],
  ['hozzaferes', [
    ['shade', floor(110)],
    ['dark', 'M12 88L22 66M92 88L82 66', 4.6],
    ['light', `${oval(30, 96, 19)}${oval(74, 96, 19)}`],
    ['main', `${oval(30, 96, 19)}${oval(74, 96, 19)}M49 93a5 5 0 0 1 6 0`, 5],
    ['shade', 'M22 96a9 9 0 0 1 9 -9M66 96a9 9 0 0 1 9 -9', 3],
  ]],
  ['mentes', [
    ['shade', floor(116)],
    ['main', box(17, 82, 70, 44, 3)],
    ['dark', box(12, 68, 80, 17, 3)],
    ['light', box(40, 92, 24, 9, 4)],
    ['light', 'M52 46v14M45 54l7 7l7 -7', 4.2],
  ]],
  ['fejleszto', [
    ['shade', oval(52, 90, 47)],
    ['dark', box(12, 62, 80, 58, 6)],
    ['main', 'M12 74v-6a6 6 0 0 1 6 -6h68a6 6 0 0 1 6 6v6z'],
    ['light', `${oval(20, 68, 2.2)}${oval(27, 68, 2.2)}${oval(34, 68, 2.2)}`],
    ['main', 'M24 86l9 8l-9 8', 4.4],
    ['light', 'M42 103h22', 4.4],
  ]],
  ['nevjegy', [
    ['shade', 'M-10 180L110 60V180z'],
    ['light', 'M20 108V70L42 92L64 70V108', 10],
    ['main', 'M84 66V86M74 76H94M20 123H84', 7],
  ]],
  ['fokusz', [
    ['shade', floor(118)],
    ['main', 'M52 66C74 58 90 74 88 95C86 116 70 127 52 127C34 127 18 116 16 95C14 74 30 58 52 66z'],
    ['dark', 'M52 70C46 62 36 60 30 64C36 66 40 70 42 75C46 72 49 71 52 71C55 71 58 72 62 75C64 70 68 66 74 64C68 60 58 62 52 70z'],
    ['dark', 'M52 68C52 60 54 55 60 51', 4],
    ['light', oval(52, 97, 19)],
    ['dark', 'M52 86v11l8 5', 3.4],
  ]],
  ['atlag', [
    ['shade', 'M-10 180L110 48V180z'],
    ['dark', box(24, 55, 56, 73, 7)],
    ['light', box(31, 62, 42, 15, 2)],
    ['main', 'M62 66v7M56 69.5v3.5', 2.6],
    ['light', [31, 46].flatMap((x) => [83, 97, 111].map((y) => box(x, y, 11, 10, 2))).join('')],
    ['main', `${box(61, 83, 12, 10, 2)}${box(61, 97, 12, 24, 2)}`],
  ]],
  ['jegyzet', [
    ['shade', oval(52, 92, 46)],
    ['main', 'M20 60h62v46l-20 20H20z'],
    ['light', poly([82, 106], [62, 106], [62, 126])],
    ['dark', 'M30 76h40M30 88h40M30 100h22', 3.6],
    ['dark', oval(51, 60, 5)],
  ]],
  ['kereso', [
    ['shade', rays(46, 86, 12, 7.5)],
    ['main', 'M66 106L86 126', 11],
    ['light', oval(46, 86, 27)],
    ['dark', oval(46, 86, 27), 6.5],
    ['main', 'M31 84a15 15 0 0 1 13 -13', 4],
  ]],
  ['hetirend', [
    ['shade', floor(116)],
    ['light', box(12, 62, 80, 62, 5)],
    ['dark', 'M17 62h70a5 5 0 0 1 5 5v9h-80v-9a5 5 0 0 1 5 -5z'],
    ['light', 'M24 69h8M41 69h8M58 69h8M75 69h8', 2.8],
    ['main', `${box(18, 81, 15, 14, 2)}${box(54, 81, 15, 24, 2)}${box(36, 104, 15, 14, 2)}`],
    ['shade', `${box(36, 81, 15, 19, 2)}${box(18, 99, 15, 19, 2)}${box(72, 92, 14, 26, 2)}`],
  ]],
  ['kartyak', [
    ['shade', oval(52, 94, 46)],
    ['main', card(flash[0], 0, 62, 21)],
    ['light', card(flash[1], 2, 64, 21)],
    ['dark', 'M54 82a8 8 0 1 1 11.5 7.200c-3.2 1.6 -3.6 3.4 -3.6 6', 4.4],
    ['dark', oval(61, 104, 2.9)],
  ]],
  ['emlekezteto', [
    ['shade', oval(52, 90, 46)],
    ['main', 'M52 56C68 56 75 68 75 82C75 98 79 104 86 110H18C25 104 29 98 29 82C29 68 36 56 52 56z'],
    ['light', 'M38 82C38 73 42 67 49 65', 3.6],
    ['dark', `${box(14, 109, 76, 7, 3.5)}M43 119h18a9 9 0 0 1 -18 0z`],
    ['dark', 'M52 56v-6', 5],
  ]],
  ['olvaso', [
    ['shade', floor(114)],
    ['dark', 'M8 72h88v52H60l-8 4l-8 -4H8z'],
    ['light', 'M13 66C28 62 42 64 52 71C62 64 76 62 91 66V117C76 113 62 115 52 122C42 115 28 113 13 117z'],
    ['shade', 'M52 71V121', 2.4],
    ['dark', 'M21 78C28 76 36 77 43 80M21 89C28 87 36 88 43 91M21 100C28 98 36 99 43 102M61 80C68 77 76 76 83 78M61 91C68 88 76 87 83 89', 2.6],
    ['main', 'M74 62h10v32l-5 -5l-5 5z'],
  ]],
  ['teendok', [
    ['shade', 'M-10 60L110 180H-10z'],
    ['light', box(20, 56, 64, 72, 5)],
    ['main', `${oval(33, 72, 6)}${oval(33, 92, 6)}`],
    ['main', oval(33, 112, 5.2), 2.4],
    ['dark', 'M46 72h26M46 92h26M46 112h18', 3.6],
    ['light', 'M30 72l2.2 2.400l4 -4.600M30 92l2.2 2.400l4 -4.6', 2],
  ]],
  ['letolto', [
    ['shade', floor(112)],
    ['light', `${box(28, 54, 40, 50, 3)}`],
    ['shade', 'M36 64h24M36 73h24', 3],
    ['main', 'M44 78h16v14h12l-20 21l-20 -21h12z'],
    ['dark', 'M12 100h12v14h56v-14h12v21a5 5 0 0 1 -5 5h-70a5 5 0 0 1 -5 -5z'],
  ]],
  ['visszaszamlalo', [
    ['shade', oval(52, 92, 47)],
    ['light', 'M31 58H73V67C73 80 60 84 57 92C60 100 73 104 73 117V126H31V117C31 104 44 100 47 92C44 84 31 80 31 67z'],
    ['main', 'M37 73H67C64 81 55 84 52 91C49 84 40 81 37 73zM35 122C37 112 47 111 52 103C57 111 67 112 69 122z'],
    ['dark', `${box(24, 53, 56, 8, 3)}${box(24, 122, 56, 8, 3)}`],
  ]],
  ['naptar', [
    ['shade', floor(116)],
    ['light', box(14, 60, 62, 62, 5)],
    ['dark', 'M19 60h52a5 5 0 0 1 5 5v11h-62v-11a5 5 0 0 1 5 -5z'],
    ['dark', 'M29 53v9M61 53v9', 4.6],
    ['shade', [22, 36, 50].flatMap((x) => [84, 98].map((y) => box(x, y, 9, 9, 2))).join('')],
    ['main', 'M52 98h19v-10l21 17l-21 17v-10h-19z'],
  ]],
  ['zaj', [
    ['shade', oval(52, 92, 46)],
    ['light', 'M44 90v12M52 82v28M60 90v12', 4.6],
    ['dark', 'M20 98V90a32 32 0 0 1 64 0V98', 6.4],
    ['main', `${box(12, 92, 17, 32, 7)}${box(75, 92, 17, 32, 7)}`],
  ]],
  ['sorozat', [
    ['shade', rays(52, 100, 12, 7.5)],
    ['main', 'M54 46C58 62 82 72 82 98C82 116 69 127 52 127C35 127 22 116 22 99C22 86 31 80 34 68C41 72 43 77 43 82C51 74 55 60 54 46z'],
    ['light', 'M53 82C55 92 67 97 67 109C67 119 60 124 52 124C44 124 37 119 37 110C37 103 42 100 44 94C48 96 49 98 49 101C52 97 54 90 53 82z'],
  ]],
];

// ---- Names in the interface ----------------------------------------------------------------------
export const TITLES = {
  testneveles: 'Testnevelés', matek: 'Matematika', tortenelem: 'Történelem', foldrajz: 'Földrajz', nyelv: 'Idegen nyelv', magyar: 'Magyar', biologia: 'Biológia',
  kemia: 'Kémia', fizika: 'Fizika', elektro: 'Elektronika', halozat: 'Hálózat', informatika: 'Informatika', muszaki: 'Műszaki', zene: 'Ének-zene', media: 'Média',
  mesterint: 'Mesterséges intelligencia', kontener: 'Konténerek', felho: 'Felhő', biztonsag: 'Kiberbiztonság', jatekfejl: 'Játékfejlesztés', mobil: 'Mobilalkalmazás',
  frontend: 'Frontend', backend: 'Backend', adatbazis: 'Adatbázis', verzio: 'Verziókezelés', python: 'Python', java: 'Java', tesztel: 'Tesztelés', algoritmus: 'Algoritmusok',
  rendszer: 'Operációs rendszer', adat: 'Adatelemzés', iroda: 'Irodai programok', haromd: '3D-tervezés', dizajn: 'Dizájn', robotika: 'Robotika', projekt: 'Projektmunka',
  filozofia: 'Filozófia, etika', hittan: 'Hittan', pszicho: 'Pszichológia', csillag: 'Csillagászat', kozleked: 'Közlekedés', konyha: 'Konyha', egeszseg: 'Egészség', jog: 'Jog',
  szinhaz: 'Színház', divat: 'Divat, varrás', asztalos: 'Faipar', mezogazd: 'Mezőgazdaság', epites: 'Építészet', logiszt: 'Logisztika', szepseg: 'Szépségápolás',
  muveszet: 'Művészet', gazdasag: 'Gazdaság', osztaly: 'Osztályfőnöki', ceruza: 'Ceruza', repulo: 'Papírrepülő', taska: 'Iskolatáska', konyvek: 'Könyvek', lampa: 'Lámpa',
};

// ---- More colours --------------------------------------------------------------------------------
const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, part) => `#${channels(a).map((c, i) => Math.round(c + (channels(b)[i] - c) * part).toString(16).padStart(2, '0')).join('')}`;
/** Paper, main colour and dark ink are chosen by hand; the darker paper and the light ink follow from the paper. */
const set = (...rows) => rows.map(([ground, main, dark]) => ({ ground, shade: mix(ground, dark, 0.13), main, light: mix(ground, '#ffffff', 0.9), dark }));

/** Sets of eight; a course has the same number in each. */
export const INK_SETS = [
  ['tankonyv', 'Tankönyv', INKS],
  ['pasztell', 'Pasztell', set(['#f7c9b8', '#e2725b', '#5a2a2a'], ['#f9e3a8', '#e08e45', '#4f3a1a'], ['#f6c9da', '#d4648f', '#4d2140'], ['#bfe0f2', '#f2955a', '#1f4260'],
    ['#d3e8b5', '#e98a6d', '#2b4a2c'], ['#efe2cc', '#c9795b', '#43382c'], ['#bfe6dc', '#ee8f64', '#1f4a45'], ['#d9d0f5', '#ec7d9a', '#3a3062'])],
  ['elenk', 'Élénk', set(['#ff5a36', '#ffe14d', '#3a0b06'], ['#ffd000', '#ff2e63', '#33240a'], ['#ff6fab', '#3a2bd6', '#3a0724'], ['#22b8ff', '#ffe600', '#04263a'],
    ['#7ddb2c', '#ff3d84', '#143306'], ['#ff9d00', '#1b3fd8', '#3a1d00'], ['#00cfa5', '#ff5a5a', '#03342b'], ['#9b5cff', '#ffd23f', '#1f0a4a'])],
  ['retro', 'Retró', set(['#e76f51', '#ffe2a8', '#33201a'], ['#e9c46a', '#d1495b', '#3b2f14'], ['#d98a8f', '#fff0c9', '#3d1c22'], ['#2a9d8f', '#f4d58d', '#0d2f2b'],
    ['#8ab17d', '#d9532f', '#21301c'], ['#efe0c0', '#c8553d', '#3a2f22'], ['#f4a261', '#264653', '#402510'], ['#33586a', '#e9c46a', '#0c181d'])],
  ['oszi', 'Őszi', set(['#c8553d', '#ffd9a0', '#3b1712'], ['#e6a93f', '#8f2d1c', '#3a2408'], ['#9e2f32', '#f2c078', '#2b0d0e'], ['#7c8a62', '#ffd27a', '#22261b'],
    ['#b89070', '#fbe7c4', '#33200f'], ['#e2b06c', '#56663a', '#31230e'], ['#7f5539', '#ffcb69', '#27160a'], ['#cf7a2e', '#fff3d0', '#331a05'])],
  ['tengeri', 'Tengeri', set(['#1286a6', '#ffd166', '#06293a'], ['#4fc0cb', '#ff7258', '#0b3a47'], ['#f4a894', '#1d6f86', '#46201a'], ['#5fa8d3', '#fff1b8', '#10324a'],
    ['#94d2bd', '#e8742a', '#123f3a'], ['#e9d8a6', '#ca5a2e', '#3a3118'], ['#1c9487', '#ffc8a8', '#06302c'], ['#3568ab', '#ffb84d', '#0c1f3e'])],
  ['bogyos', 'Bogyós', set(['#d6336c', '#ffd6a5', '#3d0a21'], ['#ffb3c6', '#9d2f6f', '#4c1533'], ['#f783ac', '#7a1fa2', '#4a1030'], ['#6b4bd0', '#ffb0c0', '#1b0f47'],
    ['#9b59d0', '#ffd0e4', '#2a0f45'], ['#f7cfe0', '#d6336c', '#4a1a33'], ['#b9a2fc', '#e8326f', '#2d1c66'], ['#8a3a78', '#ffb87a', '#250b20'])],
  ['erdei', 'Erdei', set(['#5f8f5e', '#f7ecc8', '#1a2a1a'], ['#b3d062', '#b8403f', '#25300f'], ['#d6cfa8', '#4f7a4c', '#2f2c1a'], ['#7fb3a2', '#ffe08a', '#16302a'],
    ['#6a994e', '#fff3b0', '#17260e'], ['#e3dcc8', '#8a5a34', '#2f281c'], ['#3f7350', '#f2c14e', '#0f2013'], ['#a3b18a', '#c8553d', '#23291a'])],
  ['grafit', 'Grafit', set(['#e4e4e7', '#2563eb', '#1c1c21'], ['#c9c9cf', '#1d4fd0', '#1c1c21'], ['#d5dae3', '#2563eb', '#1a1f29'], ['#a9a9b2', '#ffffff', '#18181c'],
    ['#8d8d98', '#dbe7ff', '#141418'], ['#efefef', '#3b3b44', '#17171b'], ['#6f6f7b', '#a9c7ff', '#101014'], ['#55555f', '#8fb8ff', '#0c0c10'])],
  ['ejszaka', 'Éjszaka', set(['#1f2f69', '#ff8a4c', '#0b1130'], ['#4f2d82', '#ffcf4a', '#1d0d38'], ['#7d284b', '#ffb347', '#2f0a1b'], ['#0f5f72', '#ff7a98', '#04242d'],
    ['#2f6b4a', '#ffb0c4', '#0c2417'], ['#2a2d38', '#6ee7c8', '#08090c'], ['#2c62c4', '#ffd84d', '#0d2350'], ['#a5422a', '#ffd27a', '#3a1008'])],
];

/** Ways of drawing the same pictures; scripts/covers-draw.js draws them. */
export const STYLES = [
  ['sik', 'Tankönyv'], ['papir', 'Papírkivágás'], ['kontur', 'Képregény'], ['tus', 'Tusrajz'], ['fuzet', 'Füzetlap'], ['kreta', 'Krétarajz'],
  ['tervrajz', 'Tervrajz'], ['rizo', 'Nyomat'], ['neon', 'Neonfény'], ['pixel', 'Pixel'], ['ketszin', 'Kétszínű'],
];
