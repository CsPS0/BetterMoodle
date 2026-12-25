// Other pictures for the same subjects. The user chooses one of these sets in the settings under Borítók, and it
// is drawn in the chosen style and colours. `node scripts/covers.mjs` writes them into the extension, the web app,
// the website and the Android app. How a picture is written is in covers-art.mjs.
import { box, floor, gear, line, OTHERS, oval, poly, rays, round, SUBJECTS } from './covers-art.mjs';

// The shapes follow from the place in this list, so a new subject goes to its end.
const FIRST = ['testneveles', 'matek', 'tortenelem', 'foldrajz', 'nyelv', 'magyar', 'biologia', 'kemia', 'fizika', 'elektro', 'halozat', 'informatika', 'muszaki', 'zene', 'media',
  'muveszet', 'gazdasag', 'osztaly', 'ceruza', 'repulo', 'taska', 'konyvek', 'lampa'];
const KEYS = [...FIRST, ...[...SUBJECTS, ...OTHERS].map(([name]) => name).filter((name) => !FIRST.includes(name))];
/** The same path on the other side of x = 52. Only for M, L, C and z with points that are not relative. */
const other = (path) => path.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => `${Math.round((104 - x) * 100) / 100} ${y}`);
const both = (path) => path + other(path);
const eyes = (x, y, r = 3.4) => oval(x, y, r) + oval(104 - x, y, r);

// ---- Animals -----------------------------------------------------------------------------------
const ANIMALS = {
  // Fox
  matek: [
    ['shade', floor(112)],
    ['main', 'M22 50L42 63C48 61 56 61 62 63L82 50C86 62 88 74 86 86C84 102 66 112 52 124C38 112 20 102 18 86C16 74 18 62 22 50z'],
    ['dark', both('M22 50L33 57C28 61 24 66 21 72C20 64 20 57 22 50z')],
    ['light', both('M18 86C34 84 46 96 52 124C38 112 20 102 18 86z')],
    ['dark', eyes(37, 84)],
    ['dark', oval(52, 120, 5.4, 4.4)],
  ],
  // Owl
  magyar: [
    ['shade', floor(114)],
    ['dark', 'M23 52L38 61C47 58 57 58 66 61L81 52C86 64 83 76 83 92C83 114 70 126 52 126C34 126 21 114 21 92C21 76 18 64 23 52z'],
    ['light', oval(52, 110, 19, 15)],
    ['main', 'M42 104l4 4l4 -4M54 104l4 4l4 -4M48 113l4 4l4 -4', 2.4],
    ['light', eyes(38.5, 80, 13.5)],
    ['dark', eyes(40, 80, 6.4)],
    ['light', eyes(42, 78, 2)],
    ['main', poly([46.5, 87], [57.5, 87], [52, 98])],
  ],
  // Cat
  nyelv: [
    ['shade', rays(52, 92, 8, 9, 22)],
    ['light', 'M22 50L42 64C48 62 56 62 62 64L82 50C85 64 86 78 85 92C84 112 68 122 52 122C36 122 20 112 19 92C18 78 19 64 22 50z'],
    ['main', both('M26 59L37 67C31 70 28 73 25 77C24 71 25 65 26 59z')],
    ['main', 'M52 65v11M44 67v7M60 67v7', 3.6],
    ['dark', eyes(37, 90, 4.2)],
    ['main', poly([47, 98], [57, 98], [52, 104])],
    ['dark', 'M52 104C52 111 44 112 42 108M52 104C52 111 60 112 62 108', 2.2],
    ['dark', 'M25 98L11 95M25 104L12 107M79 98L93 95M79 104L92 107', 1.8],
  ],
  // Frog
  biologia: [
    ['shade', oval(52, 130, 62, 24)],
    ['dark', both('M34 104C16 98 6 110 12 122C20 130 34 126 42 120z')],
    ['main', eyes(33, 68, 13)],
    ['main', 'M52 72C74 72 87 82 87 98C87 114 72 124 52 124C32 124 17 114 17 98C17 82 30 72 52 72z'],
    ['light', eyes(33, 67, 8.4)],
    ['dark', eyes(34.5, 67, 4.4)],
    ['dark', 'M31 98C40 111 64 111 73 98', 3],
    ['dark', eyes(48, 86, 1.4)],
  ],
  // Bear
  tortenelem: [
    ['shade', floor(114)],
    ['dark', eyes(27, 64, 11.5)],
    ['dark', 'M52 60C74 60 85 74 85 92C85 112 70 123 52 123C34 123 19 112 19 92C19 74 30 60 52 60z'],
    ['main', eyes(27, 64, 5.6)],
    ['light', oval(52, 104, 17, 13.5)],
    ['dark', oval(52, 98, 6.4, 4.8)],
    ['dark', 'M52 101v7M45 109C48 113 56 113 59 109', 2.4],
    ['light', eyes(38, 84, 3.4)],
  ],
  // Penguin
  fizika: [
    ['shade', 'M-10 118L20 108L46 116L80 106L110 116V180H-10z'],
    ['dark', 'M52 46C74 46 83 72 83 98C83 118 70 126 52 126C34 126 21 118 21 98C21 72 30 46 52 46zM24 80C14 90 12 102 14 110C20 108 26 102 28 94zM80 80C90 90 92 102 90 110C84 108 78 102 76 94z'],
    ['light', 'M52 66C57 57 71 60 71 74C71 82 76 90 76 101C76 116 65 121 52 121C39 121 28 116 28 101C28 90 33 82 33 74C33 60 47 57 52 66z'],
    ['dark', eyes(43, 75, 3.2)],
    ['main', poly([44.5, 82], [59.5, 82], [52, 92])],
    ['main', oval(39, 126, 9.5, 4.4) + oval(65, 126, 9.5, 4.4)],
  ],
  // Whale
  foldrajz: [
    ['shade', 'M-10 106C2 98 14 98 24 106C36 114 46 114 58 106C70 98 82 98 92 106C100 111 106 112 112 110V180H-10z'],
    ['light', 'M38 62C38 52 30 48 24 52M38 62C38 50 46 46 53 50', 3.6],
    ['main', 'M9 95C9 77 25 68 43 68C63 68 68 84 75 88C78 82 76 74 69 68C76 64 83 67 85 73C88 66 94 65 99 68C98 78 92 85 88 91C87 109 72 120 48 120C24 120 9 112 9 95z'],
    ['light', 'M9 97C28 105 60 107 82 104C75 115 63 120 48 120C24 120 9 113 9 97z'],
    ['shade', 'M24 107L28 116M38 108L41 118M53 108L55 117M67 107L68 113', 2],
    ['dark', oval(25, 90, 3.4)],
  ],
  // Rabbit
  testneveles: [
    ['shade', rays(52, 96, 9, 9, 10)],
    ['light', both('M46 82C32 74 26 56 30 42C40 44 48 62 48 80z')],
    ['light', 'M52 74C71 74 81 85 81 99C81 115 68 123 52 123C36 123 23 115 23 99C23 85 33 74 52 74z'],
    ['main', both('M42 72C35 66 32 56 33 49C39 54 43 63 44 71z')],
    ['dark', eyes(39, 94, 3.8)],
    ['main', eyes(33, 105, 4.6)],
    ['main', poly([47.5, 101], [56.5, 101], [52, 106])],
    ['dark', 'M52 106v4M44 109C46 113 50 113 52 110C54 113 58 113 60 109', 2.2],
  ],
  // Mouse, with a cable for a tail
  informatika: [
    ['shade', floor(112)],
    ['dark', 'M74 114C94 118 98 104 88 96C80 90 84 78 98 80', 3.4],
    ['main', eyes(25, 70, 17)],
    ['light', eyes(25, 70, 10)],
    ['main', 'M52 70C69 70 78 83 78 96C78 112 66 122 52 126C38 122 26 112 26 96C26 83 35 70 52 70z'],
    ['dark', eyes(41, 93, 3.6)],
    ['dark', oval(52, 121, 5, 4)],
    ['dark', 'M38 110L24 107M39 115L26 118M66 110L80 107M65 115L78 118', 1.8],
  ],
  // Spider in its net
  halozat: [
    ['shade', floor(118)],
    ['light', 'M100 30L-6 62M100 30L10 118M100 30L52 134M100 30L92 136M64 41C64 54 72 66 90 72M42 47C40 72 58 92 94 96M20 54C18 88 46 116 96 120', 1.6],
    ['dark', 'M40 84L22 72L16 82M38 90L16 90L10 100M39 97L22 106L20 118M62 84L80 74L86 84M64 90L86 92L92 102M63 97L80 108L82 119', 3],
    ['dark', oval(51, 98, 17, 16)],
    ['dark', oval(51, 79, 12, 10.5)],
    ['light', oval(46.5, 78, 3.6) + oval(55.5, 78, 3.6)],
    ['dark', oval(47, 78.6, 1.7) + oval(55, 78.6, 1.7)],
    ['main', poly([51, 90], [57, 97], [51, 104], [45, 97])],
  ],
  // Fish with bubbles
  kemia: [
    ['shade', 'M-10 74C6 66 20 66 34 74C50 82 64 82 78 74C90 67 100 66 112 72V180H-10z'],
    ['main', 'M8 96C14 80 28 72 44 72C60 72 70 82 76 90C82 84 90 78 98 78C94 88 94 104 98 114C90 114 82 108 76 102C70 110 60 120 44 120C28 120 14 112 8 96z'],
    ['light', 'M44 73C52 86 52 106 44 119M58 79C64 88 64 104 58 113', 4],
    ['light', oval(26, 90, 6.4)],
    ['dark', oval(25, 90, 3.2)],
    ['dark', 'M12 103C16 107 20 107 23 104', 2.2],
    ['light', 'M12 70a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0 -9 0zM8 56a3 3 0 1 0 6 0a3 3 0 1 0 -6 0z', 1.8],
  ],
  // Singing bird
  zene: [
    ['shade', 'M-10 114C20 104 84 104 114 114V180H-10z'],
    ['dark', 'M40 112v14M54 112v14', 3],
    ['main', 'M62 86C64 68 52 58 40 60C26 62 20 74 22 84C22 104 34 116 52 116C70 116 82 106 94 88C82 92 70 92 62 86z'],
    ['light', 'M23 88C32 86 40 94 40 110C30 106 23 98 23 88z'],
    ['dark', 'M50 92C60 98 72 98 84 96C76 106 62 110 52 104C48 100 48 96 50 92z'],
    ['dark', oval(36, 74, 3.4)],
    ['light', poly([21, 72], [8, 68], [20, 78]) + poly([21, 79], [10, 85], [22, 84])],
    ['light', oval(72, 74, 5, 4) + oval(88, 70, 5, 4)],
    ['light', 'M76 73V54L92 50V69', 2.6],
  ],
  // Butterfly
  muveszet: [
    ['shade', rays(52, 88, 8, 11)],
    ['main', both('M52 88C46 62 24 50 12 60C4 72 18 92 52 92z')],
    ['light', both('M52 92C32 90 18 102 22 114C30 126 48 114 52 98z')],
    ['light', eyes(26, 71, 5)],
    ['main', eyes(33, 107, 4)],
    ['dark', eyes(39, 80, 2.6)],
    ['dark', 'M52 78V114', 6],
    ['dark', 'M52 76C50 66 44 58 38 58M52 76C54 66 60 58 66 58', 2.2],
  ],
  // Firefly
  elektro: [
    ['shade', oval(52, 108, 38)],
    ['light', 'M52 131v7M27 124l-5 5M77 124l5 5M18 104h-7M86 104h7', 3],
    ['light', both('M50 82C32 72 16 74 10 84C18 98 36 100 50 90z')],
    ['main', oval(52, 109, 14, 17)],
    ['dark', 'M39 100C39 86 44 78 52 78C60 78 65 86 65 100C58 104 46 104 39 100z'],
    ['dark', oval(52, 71, 12, 10)],
    ['light', eyes(47, 70, 3)],
    ['dark', 'M46 63C44 56 40 54 36 55M58 63C60 56 64 54 68 55', 2],
  ],
  // Bee and honeycomb
  muszaki: [
    ['shade', [[16, 62], [16, 114], [84, 114], [84, 62], [50, 134]].map(([x, y]) => poly(...[0, 60, 120, 180, 240, 300].map((a) => round(x, y, 17, a)))).join('')],
    ['light', 'M44 78C30 72 28 54 38 48C50 50 54 64 50 78zM56 78C54 62 62 50 74 52C80 62 72 76 60 80z'],
    ['dark', poly([80, 90], [94, 97], [80, 104])],
    ['main', oval(50, 96, 33, 22)],
    ['dark', 'M45 77C49 88 49 104 45 115M60 78C65 88 65 104 60 114', 7],
    ['dark', oval(28, 91, 3.4)],
    ['dark', 'M20 101C24 106 30 106 33 102', 2.2],
    ['dark', 'M26 77C24 68 18 64 13 66M34 75C34 66 30 60 25 60', 2],
  ],
  // Piggy bank
  gazdasag: [
    ['shade', floor(120)],
    ['light', oval(48, 56, 10)],
    ['dark', 'M48 51v10', 2.6],
    ['main', box(28, 108, 12, 18, 3) + box(60, 108, 12, 18, 3)],
    ['main', 'M50 72C70 72 82 82 82 97C82 112 70 120 50 120C30 120 18 112 18 97C18 82 30 72 50 72z'],
    ['dark', 'M64 78L79 66L80 86z'],
    ['dark', 'M39 78C46 75 54 75 61 78', 3.4],
    ['dark', 'M18 92C10 92 8 84 13 82', 2.8],
    ['light', oval(84, 99, 8, 9.5)],
    ['dark', oval(82, 99, 1.6, 2.6) + oval(87, 99, 1.6, 2.6)],
    ['dark', oval(70, 91, 3.2)],
  ],
  // Dog
  media: [
    ['shade', floor(112)],
    ['light', 'M52 56C72 56 82 70 82 88C82 110 70 122 52 122C34 122 22 110 22 88C22 70 32 56 52 56z'],
    ['main', 'M60 57C76 60 82 72 82 88C82 93 81 98 80 102C68 102 56 90 56 76C56 68 57 62 60 57z'],
    ['dark', both('M34 58C22 56 12 64 12 80C12 92 16 102 24 102C32 96 34 74 34 58z')],
    ['dark', eyes(41, 84, 3.8)],
    ['main', 'M46 108h12v8a6 6 0 0 1 -12 0z'],
    ['dark', oval(52, 98, 7.4, 5.4)],
    ['dark', 'M52 102v5M42 106C45 111 50 110 52 107C54 110 59 111 62 106', 2.4],
  ],
  // Chick in its egg
  osztaly: [
    ['shade', floor(114)],
    ['dark', 'M52 60C50 52 44 50 42 52M52 60C54 50 60 48 63 51', 2.8],
    ['main', oval(52, 84, 25)],
    ['dark', eyes(42, 80, 3.4)],
    ['dark', poly([46, 87], [58, 87], [52, 94])],
    ['light', 'M22 92L32 101L42 92L52 101L62 92L72 101L82 92C83 114 70 127 52 127C34 127 21 114 22 92z'],
    ['shade', eyes(38, 113, 2.6) + oval(54, 118, 2.4)],
  ],
  // Hedgehog
  ceruza: [
    ['shade', floor(114)],
    ['dark', gear(58, 90, 40, 31, 0.1, 22)],
    ['light', 'M12 107C18 92 28 80 44 82C58 84 64 98 60 110C56 122 40 124 28 120C20 117 14 113 12 107z'],
    ['dark', oval(12.5, 106, 4.4)],
    ['dark', oval(33, 98, 3.4)],
    ['dark', 'M24 113C28 116 34 116 37 113', 2.2],
    ['main', oval(45, 108, 4.6)],
    ['light', oval(44, 124, 8, 3.6) + oval(72, 124, 8, 3.6)],
  ],
  // Rubber duck
  repulo: [
    ['main', 'M44 50C56 50 63 60 61 72C60 78 62 82 68 82C76 82 84 78 90 70C96 92 84 114 56 114C32 114 20 104 24 92C26 86 30 84 30 80C24 66 32 50 44 50z'],
    ['dark', 'M28 66C20 64 12 68 8 74C14 80 24 80 30 76z'],
    ['dark', oval(41, 65, 3.4)],
    ['light', 'M48 94C56 98 68 96 76 88C76 102 66 108 56 106C50 104 47 100 48 94z'],
    ['shade', 'M-10 110C0 104 10 104 20 110C30 116 40 116 50 110C60 104 70 104 80 110C90 116 100 116 110 110V180H-10z'],
    ['light', 'M8 122C14 118 20 118 26 122M44 126C50 122 56 122 62 126M78 122C84 118 90 118 96 122', 2.4],
  ],
  // Koala
  taska: [
    ['shade', rays(52, 92, 7, 12, 5)],
    ['light', eyes(23, 74, 16)],
    ['main', eyes(23, 74, 9)],
    ['light', 'M52 60C72 60 82 73 82 90C82 110 69 122 52 122C35 122 22 110 22 90C22 73 32 60 52 60z'],
    ['dark', eyes(37, 86, 3.8)],
    ['dark', oval(52, 96, 8, 12)],
    ['dark', 'M46 113C49 116 55 116 58 113', 2.2],
  ],
  // Bookworm
  konyvek: [
    ['shade', floor(120)],
    ['main', 'M68 108C74 86 40 98 43 74', 17],
    ['light', 'M61 97l7 -9M51 91l3 -10', 2.6],
    ['main', oval(41, 68, 16, 15)],
    ['light', oval(33.5, 67, 8) + oval(50.5, 67, 8)],
    ['dark', 'M25.5 67a8 8 0 1 0 16 0a8 8 0 1 0 -16 0zM42.5 67a8 8 0 1 0 16 0a8 8 0 1 0 -16 0z', 2.2],
    ['dark', oval(34, 68, 3) + oval(50, 68, 3)],
    ['dark', 'M37 78C40 81 45 81 48 78', 2],
    ['dark', box(14, 104, 76, 22, 3)],
    ['light', box(20, 109, 70, 12)],
    ['dark', 'M26 113h58M26 117h58', 1.2],
  ],
  // Bat in front of the moon
  lampa: [
    ['main', oval(52, 82, 36)],
    ['shade', oval(34, 62, 5) + oval(76, 104, 6) + oval(72, 62, 3)],
    ['dark', 'M42 66L46 76C49 74 55 74 58 76L62 66C66 72 67 80 66 86C76 72 88 68 98 71C93 80 94 90 94 100C86 94 78 96 74 102C68 98 62 102 58 112C56 118 54 120 52 122C50 120 48 118 46 112C42 102 36 98 30 102C26 96 18 94 10 100C10 90 11 80 6 71C16 68 28 72 38 86C37 80 38 72 42 66z'],
    ['light', eyes(47, 86, 3.2)],
    ['light', poly([46, 95], [50, 95], [48, 100]) + poly([54, 95], [58, 95], [56, 100])],
  ],
};

/** Animals for the subjects that came later. */
Object.assign(ANIMALS, {
  python: SUBJECTS.find(([name]) => name === 'python')[2],
  backend: [
    ['shade', floor(110)],
    ['main', both('M31 98C30 112 24 119 15 118C8 117 7 109 13 107M41 100C41 114 36 124 26 127M50 102V127'), 8.4],
    ['main', 'M52 50C71 50 83 63 83 80C83 91 78 98 74 104H30C26 98 21 91 21 80C21 63 33 50 52 50z'],
    ['light', eyes(41, 82, 7)],
    ['dark', eyes(43, 83, 3.4)],
    ['dark', 'M46 95c4 3.500 8 3.500 12 0', 2.8],
    ['light', eyes(34, 63, 2.6) + oval(43, 58, 1.8)],
  ],
  adatbazis: [
    ['shade', oval(52, 92, 47)],
    ['main', both('M36 62C20 54 6 66 8 86C10 102 24 108 36 100z')],
    ['light', both('M32 69C22 65 14 73 15 86C16 95 24 99 32 95z')],
    ['ground', 'M52 54a24 24 0 0 1 24 24c0 12 -6 22 -14 25v8a4 4 0 0 0 8 1h10c-1 9 -8 15 -15 15a17 17 0 0 1 -17 -16v-6c-12 -2 -20 -14 -20 -27a24 24 0 0 1 24 -24z', 4],
    ['main', 'M52 54a24 24 0 0 1 24 24c0 12 -6 22 -14 25v8a4 4 0 0 0 8 1h10c-1 9 -8 15 -15 15a17 17 0 0 1 -17 -16v-6c-12 -2 -20 -14 -20 -27a24 24 0 0 1 24 -24z'],
    ['light', 'M36 98c-1 9 -5 14 -11 16c-1 -8 1 -14 5 -19zM68 98c1 5 3 8 6 10c3 -4 2 -9 0 -13z'],
    ['dark', eyes(42, 79)],
    ['dark', 'M49 99h12M48.500 106h12M50 114l11 -2', 2.2],
  ],
  kontener: [
    ['shade', floor(114)],
    ['light', `${box(19, 104, 15, 21, 6)}${box(56, 104, 15, 21, 6)}`],
    ['light', 'M70 108C82 108 84 98 84 88', 12],
    ['light', oval(85, 84, 11, 9.5)],
    ['main', 'M10 106a35 42 0 0 1 70 0z'],
    ['dark', 'M45 74L58 82V95L45 102L32 95V82zM45 74V65M58 82L68 76M32 82L22 76M58 95L65 105M32 95L25 105', 2.8],
    ['dark', box(5, 103, 78, 8, 4)],
    ['dark', oval(88, 82, 2.4)],
    ['dark', 'M88 89.500c2 .8 4 .3 5 -1', 2],
  ],
  tesztel: [
    ['shade', 'M-10 124C10 70 60 44 114 60C112 112 60 140 -10 124z'],
    ['dark', both('M30 82L18 75M26 95H12M30 108L18 116M46 60C44 52 40 49 35 49'), 3.4],
    ['dark', 'M34 72a18 17 0 0 1 36 0z'],
    ['main', oval(52, 95, 27, 30)],
    ['dark', 'M52 66v58', 3],
    ['dark', eyes(40, 82, 4.6) + eyes(35, 97, 4) + eyes(43, 110, 4.4)],
    ['light', eyes(45, 63.5, 2.8)],
  ],
  epites: [
    ['shade', rays(52, 88, 12, 7.5)],
    ['main', box(41, 92, 22, 70)],
    ['dark', `${oval(47, 116, 4, 5)}${oval(58, 125, 4, 5)}${oval(56, 109, 3)}`],
    ['main', both('M35 66C24 58 18 60 16 64C20 72 28 74 36 72z')],
    ['dark', 'M45 56V46M59 56V46', 3.4],
    ['main', eyes(45, 45, 4)],
    ['main', 'M34 66a18 14 0 0 1 36 0C70 80 66 88 64 98H40C38 88 34 80 34 66z'],
    ['light', oval(52, 97, 17, 12)],
    ['dark', eyes(42, 73) + eyes(47, 94, 1.8)],
    ['dark', 'M46 102c4 2.500 8 2.500 12 0', 2.4],
    ['dark', `${oval(52, 61, 4, 3)}${oval(56, 83, 2.6)}`],
  ],
  mezogazd: [
    ['shade', floor(116)],
    ['light', both('M37 57C32 58 27 55 27 48'), 5],
    ['dark', both('M33 68C22 62 11 66 9 72C14 81 26 82 34 78z')],
    ['light', 'M31 64a21 13 0 0 1 42 0c4 16 1 34 -5 46H36c-6 -12 -9 -30 -5 -46z'],
    ['dark', 'M56 52c10 1 16 6 17 12c2.500 10 2.500 18 1 26c-11 -1 -19 -9 -19 -20c0 -7 1 -12 1 -18z'],
    ['main', oval(52, 110, 25, 15)],
    ['dark', oval(41, 78, 3.4)],
    ['light', oval(63, 78, 3.4)],
    ['dark', eyes(43, 106, 2.8)],
    ['dark', 'M44 116c5 3.500 11 3.500 16 0', 2.6],
  ],
  jog: [
    ['shade', oval(52, 92, 47)],
    ['main', gear(52, 89, 40, 32, 1, 13, 7)],
    ['light', `${eyes(31, 67, 7)}`],
    ['light', oval(52, 91, 25)],
    ['dark', eyes(42, 85)],
    ['dark', 'M46 93h12l-6 7z'],
    ['dark', 'M52 99v4M52 103c-2 4 -8 4 -10 0M52 103c2 4 8 4 10 0', 2.6],
    ['main', eyes(35, 98, 2.6)],
  ],
  kozleked: [
    ['shade', floor(120)],
    ['light', 'M12 121H74C85 121 88 110 87 98', 12],
    ['light', 'M84 92L79 76M90 92L93 76', 3],
    ['dark', `${oval(79, 75, 3)}${oval(93, 75, 3)}`],
    ['main', oval(43, 91, 28)],
    ['dark', 'M43 92a4 4 0 0 1 6 -4a9 9 0 0 1 -8 14a14 14 0 0 1 -7 -22a19 19 0 0 1 28 4', 4],
    ['dark', oval(86, 101, 2.4)],
    ['dark', 'M84 108c3 1.500 5 .5 7 -1.500', 2.2],
  ],
});
// The rest get one that is there already: penguins and Linux, spiders and the web.
for (const [name, like] of Object.entries({
  mesterint: 'magyar', felho: 'foldrajz', biztonsag: 'ceruza', jatekfejl: 'biologia', mobil: 'zene', frontend: 'halozat', verzio: 'kemia', java: 'taska', algoritmus: 'matek',
  rendszer: 'fizika', adat: 'gazdasag', iroda: 'konyvek', haromd: 'osztaly', dizajn: 'muveszet', robotika: 'elektro', projekt: 'muszaki', filozofia: 'adatbazis', hittan: 'repulo',
  pszicho: 'nyelv', csillag: 'lampa', konyha: 'informatika', egeszseg: 'tortenelem', szinhaz: 'media', divat: 'nyelv', asztalos: 'taska', logiszt: 'kontener', szepseg: 'testneveles',
})) ANIMALS[name] = ANIMALS[like];

// ---- Space -------------------------------------------------------------------------------------
const star = (x, y, r) => poly(...Array.from({ length: 8 }, (_, i) => round(x, y, i % 2 ? r * 0.36 : r, i * 45 - 90)));
const sky = (...points) => ['light', points.map(([x, y, r = 1.5]) => oval(x, y, r)).join('')];
const ground = ['shade', 'M-26 162a78 42 0 1 0 156 0a78 42 0 1 0 -156 0z'];
const astronaut = [
  sky([14, 58], [88, 52, 1.2], [92, 88], [10, 96, 1.2]),
  ground,
  ['dark', box(26, 92, 52, 26, 8)],
  ['light', box(35, 112, 14, 16, 4) + box(55, 112, 14, 16, 4)],
  ['light', box(33, 90, 38, 30, 8)],
  ['light', oval(52, 72, 23)],
  ['dark', box(36, 61, 32, 23, 10)],
  ['light', 'M42 72C42 68 45 66 48 66', 2.4],
  ['main', box(44, 98, 16, 10, 2) + oval(28, 74, 4) + oval(76, 74, 4)],
];
const telescope = [
  sky([14, 54], [36, 50, 1.2], [90, 98], [12, 86, 1.2]),
  ['main', star(20, 70, 7)],
  ground,
  ['dark', 'M50 92L34 126M50 92V126M50 92L66 126', 4],
  ['light', 'M28 88L66 62L74 74L36 100z'],
  ['main', 'M64 58L82 47L92 63L75 74z'],
  ['dark', 'M20 92L29 86L37 99L28 105z'],
  ['dark', oval(50, 89, 6)],
];
const comet = [
  sky([18, 56], [84, 118], [90, 60, 1.2], [12, 98, 1.2], [56, 122, 1.2]),
  ['shade', 'M100 34L46 78L66 102L118 74z'],
  ['light', 'M94 46L58 78M100 62L66 88M80 48L56 68', 2.6],
  ['main', oval(44, 98, 19)],
  ['dark', oval(38, 93, 4) + oval(50, 104, 3) + oval(48, 90, 2)],
];
const orbits = [
  sky([12, 52], [92, 122], [90, 50, 1.2], [10, 118, 1.2]),
  ['light', `${oval(52, 88, 21)}${oval(52, 88, 33)}`, 1.4],
  ['light', oval(52, 88, 45), 1],
  ['main', oval(52, 88, 11)],
  ['light', oval(31, 88, 4.4)],
  ['shade', oval(75, 64.5, 6.6)],
  ['main', oval(28.7, 111.3, 5)],
  ['dark', oval(86, 118, 5.4)],
];
const satellite = [
  sky([14, 60], [84, 116], [90, 52, 1.2], [18, 116, 1.2]),
  ['shade', oval(18, 150, 60)],
  ['dark', 'M22 68L82 108', 4],
  ['main', 'M8 66L22 50L36 60L22 76zM68 102L82 90L96 100L82 116z'],
  ['dark', 'M15 58L29 68M75 96L89 108M22 63L15 71M82 103L75 109', 1.6],
  ['light', 'M42 72L58 70L66 88L58 102L42 96L38 82z'],
  ['dark', oval(51, 86, 6)],
  ['light', 'M66 66C72 68 76 72 78 78M70 58C78 60 84 66 86 74', 2.2],
];
const sun = [
  ['shade', rays(52, 88, 12, 7)],
  ['main', oval(52, 88, 27)],
  ['dark', eyes(43, 84, 3)],
  ['dark', 'M42 94C46 101 58 101 62 94', 2.6],
  ['light', eyes(37, 93, 3.4)],
];
const earthrise = [
  sky([16, 54], [88, 62], [82, 48, 1.2], [10, 80, 1.2]),
  ['main', oval(52, 82, 27)],
  ['light', 'M34 66C40 60 50 60 54 64C56 70 48 72 48 78C46 84 38 82 35 77C32 74 32 70 34 66zM62 78C68 74 76 76 78 82C78 92 72 100 66 104C60 100 64 92 60 88C58 84 58 80 62 78z'],
  ['shade', 'M-10 112C20 96 84 96 114 112V180H-10z'],
  ['dark', oval(28, 115, 7, 3) + oval(66, 111, 5, 2) + oval(82, 122, 8, 3)],
];
const SPACE = {
  testneveles: astronaut, taska: astronaut, tortenelem: telescope, media: telescope, magyar: comet, repulo: comet,
  kemia: orbits, zene: orbits, elektro: satellite, halozat: satellite, osztaly: sun, lampa: sun, biologia: earthrise, konyvek: earthrise,
  matek: [
    ['shade', 'M-10 180L110 72V180z'],
    sky([75, 58], [18, 76, 1.2], [88, 122, 1.2], [12, 52, 1.2]),
    ['light', 'M22 118L44 58L82 92zM44 58L60 114', 1.8],
    ['main', star(22, 118, 9) + star(44, 58, 11) + star(82, 92, 9)],
    ['light', star(60, 114, 7)],
  ],
  foldrajz: [
    sky([15, 58], [88, 116], [86, 52, 1.2], [10, 112, 1.2]),
    ['shade', 'M-10 120C20 106 84 106 114 120V180H-10z'],
    ['light', 'M30 76C12 86 4 94 7 98C10 102 24 100 40 95', 4],
    ['main', oval(52, 86, 24)],
    ['dark', 'M33 78H56M36 97H60M46 104H60', 3.2],
    ['light', 'M40 95C56 90 72 84 84 76C96 68 100 62 97 59C94 56 84 58 74 62', 4],
  ],
  nyelv: [
    sky([12, 58], [92, 112], [88, 122, 1.2]),
    ['shade', oval(52, 150, 50, 34)],
    ['dark', 'M36 66L30 52M60 66L66 52', 2.6],
    ['main', `${oval(29, 50, 4.4)}${oval(67, 50, 4.4)}M48 60C68 60 76 74 74 88C72 104 58 114 48 120C38 114 24 104 22 88C20 74 28 60 48 60z`],
    ['dark', 'M28 84C36 80 44 88 44 96C36 98 28 94 28 84zM68 84C60 80 52 88 52 96C60 98 68 94 68 84z'],
    ['dark', 'M43 106C46 109 50 109 53 106', 2.2],
    ['light', `${box(74, 62, 24, 16, 6)}${poly([80, 74], [78, 86], [88, 76])}`],
    ['dark', oval(81, 70, 1.6) + oval(86, 70, 1.6) + oval(91, 70, 1.6)],
  ],
  fizika: [
    sky([17, 60], [82, 66], [22, 92, 1.2], [86, 96, 1.2]),
    ['shade', 'M-10 124C8 108 24 112 32 122C42 110 60 110 70 122C80 110 94 110 110 124V180H-10z'],
    ['main', 'M40 88L26 104V116L42 109zM64 88L78 104V116L62 109z'],
    ['main', 'M45 110H59L52 128z'],
    ['light', 'M52 42C64 54 68 74 64 110H40C36 74 40 54 52 42z'],
    ['dark', oval(52, 78, 8.4)],
    ['main', 'M40 99H64', 3.4],
  ],
  informatika: [
    sky([14, 56], [90, 58], [82, 48, 1.2], [92, 100, 1.2]),
    ['shade', 'M36 92L14 140H90L68 92z'],
    ground,
    ['light', 'M34 78C34 60 42 54 52 54C62 54 70 60 70 78z'],
    ['dark', oval(52, 68, 7, 8)],
    ['main', oval(52, 84, 40, 12)],
    ['dark', oval(24, 84, 3.4) + oval(38, 88, 3.4) + oval(52, 89.5, 3.4) + oval(66, 88, 3.4) + oval(80, 84, 3.4)],
    ['light', 'M44 104V112M52 106V118M60 104V112', 2.4],
  ],
  muszaki: [
    sky([14, 54], [40, 60, 1.2], [92, 80, 1.2]),
    ground,
    ['dark', 'M62 84V58', 3.4],
    ['light', box(50, 48, 26, 13, 4)],
    ['dark', oval(58, 54.5, 3) + oval(68, 54.5, 3)],
    ['main', `${box(16, 84, 72, 18, 5)}${poly([20, 82], [48, 82], [42, 70], [14, 70])}`],
    ['dark', 'M24 82L19 70M34 82L29 70', 1.4],
    ['dark', oval(26, 112, 11) + oval(52, 112, 11) + oval(78, 112, 11)],
    ['light', oval(26, 112, 4) + oval(52, 112, 4) + oval(78, 112, 4)],
  ],
  muveszet: [
    sky([12, 54], [90, 52], [92, 122], [12, 122], [50, 48, 1.2]),
    ['shade', oval(52, 88, 42, 34)],
    ['light', 'M52 88C60 80 72 86 70 98C66 112 42 114 32 100C22 82 36 62 58 62C78 62 92 76 92 92', 6],
    ['main', 'M52 88C44 96 32 90 34 78C38 64 62 62 72 76C82 94 68 114 46 114C26 114 12 100 12 84', 6],
    ['light', oval(52, 88, 7.5)],
  ],
  gazdasag: [
    sky([16, 60], [90, 72], [84, 50, 1.2]),
    ['light', 'M-26 164a78 56 0 1 0 156 0a78 56 0 1 0 -156 0z'],
    ['shade', oval(24, 120, 8, 3.4) + oval(76, 118, 6, 2.6) + oval(58, 128, 9, 3.4)],
    ['dark', 'M40 110V50', 3.4],
    ['main', 'M42 52C54 46 64 58 82 52V78C64 84 54 72 42 78z'],
    ['light', star(61, 65, 8)],
  ],
  ceruza: [
    sky([20, 58], [84, 60], [90, 104], [14, 108], [70, 80, 1.2]),
    ground,
    ['main', 'M62 50A34 34 0 1 0 86 100A29 29 0 0 1 62 50z'],
    ['dark', oval(36, 82, 4) + oval(50, 104, 3) + oval(41, 96, 2)],
    ['light', star(74, 70, 7)],
  ],
};

for (const [name, like] of Object.entries({
  mesterint: 'nyelv', kontener: 'fizika', felho: 'biologia', biztonsag: 'elektro', jatekfejl: 'informatika', mobil: 'halozat', frontend: 'muveszet', backend: 'muszaki', adatbazis: 'foldrajz',
  verzio: 'matek', python: 'kemia', java: 'osztaly', tesztel: 'tortenelem', algoritmus: 'matek', rendszer: 'testneveles', adat: 'gazdasag', iroda: 'ceruza', haromd: 'elektro', dizajn: 'muveszet',
  robotika: 'muszaki', projekt: 'gazdasag', filozofia: 'ceruza', hittan: 'osztaly', pszicho: 'nyelv', csillag: 'tortenelem', kozleked: 'informatika', konyha: 'foldrajz', egeszseg: 'testneveles',
  jog: 'kemia', szinhaz: 'ceruza', divat: 'magyar', asztalos: 'magyar', mezogazd: 'biologia', epites: 'muszaki', logiszt: 'fizika', szepseg: 'magyar',
})) SPACE[name] = SPACE[like];

// ---- Shapes ------------------------------------------------------------------------------------
// Three tiles across. The same subject always gets the same picture, because the tiles follow from its place in the list.
const T = 100 / 3;
const TILES = [
  (x, y) => `M${x} ${y}h${T}a${T} ${T} 0 0 1 ${-T} ${T}z`,
  (x, y) => `M${x + T} ${y + T}h${-T}a${T} ${T} 0 0 1 ${T} ${-T}z`,
  (x, y) => `M${x} ${y + T}v${-T}a${T} ${T} 0 0 1 ${T} ${T}z`,
  (x, y) => oval(x + T / 2, y + T / 2, T / 2),
  (x, y) => `M${x} ${y + T}a${T / 2} ${T / 2} 0 0 1 ${T} 0z`,
  (x, y) => `M${x} ${y}h${T}l${-T} ${T}z`,
  (x, y) => `M${x} ${y}l${T} ${T}h${-T}z`,
  (x, y) => [0, 2, 4].map((i) => box(x, y + (i * T) / 5, T, T / 5)).join(''),
  (x, y) => `${oval(x + T / 2, y + T / 2, T / 2)}${oval(x + T / 2, y + T / 2, T / 4.4)}`,
];
const DOTS = TILES.length; // nine dots; drawn as a line, which is shorter
const PAPERS = ['', 'shade', 'light', 'dark', 'main'];
const FIGURES = { '': ['main', 'light', 'dark'], shade: ['light', 'main', 'dark'], light: ['main', 'dark', 'main'], dark: ['main', 'light', 'ground'], main: ['dark', 'light', 'dark'] };
const short = (path) => path.replace(/-?\d+\.\d+/g, (v) => String(Math.round(v * 100) / 100));
const SHAPES = Object.fromEntries(KEYS.map((key, k) => {
  let seed = (k + 3) * 7919;
  const next = (most) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * most); };
  const chosen = [next(10), next(10), next(10), next(10)]; // four kinds of tile keep a cover calm
  let before = [];
  // One path for everything of the same ink: papers first, then what stands on them, then the dots.
  const [papers, figures, dots] = [{}, {}, {}];
  const add = (to, ink, path) => { to[ink] = (to[ink] || '') + path; };
  for (let row = -1; row < 4; row++) {
    const now = [];
    for (let column = 0; column < 3; column++) {
      let paper;
      do paper = PAPERS[next(5)]; while (paper === now[column - 1] || paper === before[column]);
      now.push(paper);
      const [x, y] = [column * T, 32 + row * T];
      if (paper) add(papers, paper, box(x, y, T + 0.2, T + 0.2));
      const [ink, tile] = [FIGURES[paper][next(3)], chosen[next(4)]];
      if (tile === DOTS) add(dots, ink, short([0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => `M${x + ((i + 0.5) * T) / 3} ${y + ((j + 0.5) * T) / 3}h0.1`)).join('')));
      else add(figures, ink, short(TILES[tile](x, y)));
    }
    before = now;
  }
  return [key, [...Object.entries(papers), ...Object.entries(figures), ...Object.entries(dots).map(([ink, path]) => [ink, path, 6])]];
}));

export const SETS = [
  { id: 'allatok', name: 'Állatok', art: ANIMALS },
  { id: 'vilagur', name: 'Világűr', art: SPACE },
  { id: 'formak', name: 'Formák', art: SHAPES },
];
