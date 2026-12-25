  // ---- What the user chose -----------------------------------------------------------------------
  const DEFAULTS = { style: 'sik', inks: 'tankonyv', set: { id: 'tankonyv', art: {} }, packs: [], courses: {} };
  let chosen = DEFAULTS;
  let inkSet = INK_SETS[0][2];

  /** Pictures, how they are drawn, colours, and the single courses the user changed. Every surface calls this before it draws. */
  function use(settings = {}) {
    chosen = {
      style: settings.coverStyle || DEFAULTS.style, inks: settings.coverInks || DEFAULTS.inks,
      set: { id: settings.coverSet || DEFAULTS.set.id, art: settings.coverArt || {} }, // coverArt: the pictures of a set other than the first
      packs: Array.isArray(settings.coverPacks) ? settings.coverPacks : [], courses: settings.courseStyles || {},
    };
    inkSet = inksOf(chosen.inks);
  }
  /** How a style draws, and the pictures it brings. A style is one of ours, or a pack from somebody else. */
  function wayOf(style) {
    const own = chosen.packs.find((p) => p.id === style);
    return { how: Object.hasOwn(DRAW, style) ? style : Object.hasOwn(DRAW, own?.style) ? own.style : 'sik', art: own?.art || {}, id: own?.id || '' };
  }
  function inksOf(id = chosen.inks) {
    const own = chosen.packs.find((p) => p.id === id && p.inks);
    return own ? own.inks : (INK_SETS.find(([key]) => key === id) || INK_SETS[0])[2];
  }

  // The id decides the colours, so they are the same on every device. As Cover.of() in the Android app.
  const spread = (courseId) => Math.floor((Number(courseId) * 2654435761) / 256);
  const colourOf = (courseId) => {
    const own = chosen.courses[courseId]?.colour;
    return Number.isInteger(own) && own >= 0 && own < 8 ? own : spread(courseId) % 8;
  };

  /** The subject a course's name speaks of, or ''. */
  function subjectOf(name) {
    const words = String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\b(front|back)[ -]end/g, '$1end').split(/[^a-z0-9]+/).filter(Boolean);
    const fits = (mark) => (mark[0] === '=' ? words.includes(mark.slice(1)) : words.some((w) => w.startsWith(mark)));
    return SUBJECTS.find(([, marks]) => marks.split(' ').some(fits))?.[0] || '';
  }

  const allArt = [...SUBJECTS, ...OTHERS, ...EXTRAS];
  const known = (key) => allArt.some(([name]) => name === key);
  /** The shapes of a picture. A plugin can bring its own instead of the name of one. */
  const shapesOf = (key, art = {}) => (Array.isArray(key) ? key : Object.hasOwn(art, key) ? art[key] : (allArt.find(([name]) => name === key) || OTHERS[0])[2]);
  /** Which picture a course has: the one the user chose, the subject's, or a neutral one. */
  const artOf = (courseId, name) => {
    const own = chosen.courses[courseId]?.art;
    return own && known(own) ? own : subjectOf(name) || OTHERS[Math.floor(spread(courseId) / 8) % OTHERS.length][0];
  };

  /** What a picture is drawn with here: a pack's own shapes go before those of the set. */
  const shapesIn = (key, style = chosen.style, set = chosen.set) => {
    const { art } = wayOf(style);
    return shapesOf(key, Object.hasOwn(art, key) ? art : set.art);
  };
  /** Two pictures with the same print cannot be told apart. In some sets several subjects share one, so the name says nothing. */
  const printOf = (key) => JSON.stringify(shapesIn(key));
  /**
   * The courses with the same picture on their covers, in groups: [[course, …], …]. A course is { id, title }.
   * accepted: groups of ids that the user left as they are. Such a group comes back only when another course joins it.
   */
  function twins(courses, accepted = []) {
    const groups = new Map();
    for (const course of courses) {
      const print = printOf(artOf(course.id, course.title));
      groups.set(print, [...(groups.get(print) || []), course]);
    }
    const isAccepted = (group) => accepted.some((ids) => Array.isArray(ids) && group.every(({ id }) => ids.includes(String(id))));
    return [...groups.values()].filter((group) => group.length > 1 && !isAccepted(group));
  }

  // ---- Drawing -----------------------------------------------------------------------------------
  const PAPER = 'M-20 -20h140v200h-140z';
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const mix = (a, b, part) => `#${rgb(a).map((c, i) => Math.round(c + (rgb(b)[i] - c) * part).toString(16).padStart(2, '0')).join('')}`;
  const grid = (step, from = 0) => {
    let d = '';
    for (let v = -16 + from; v < 160; v += step) d += `M-20 ${v}h140${v < 120 ? `M${v} -20v200` : ''}`;
    return d;
  };
  const dots = (step, r) => {
    let d = '';
    for (let row = 0, y = -16; y < 160; y += step / 2, row++) for (let x = -16 + (row % 2) * (step / 2); x < 116; x += step) d += `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
    return d;
  };
  const filled = (d, fill, more) => ({ d, fill, 'fill-rule': 'evenodd', ...more });
  const drawn = (d, stroke, width, more) => ({ d, fill: 'none', stroke, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...more });

  // The dark papers keep the colour of the course.
  const slate = (ink) => mix(mix(ink[4], '#26332f', 0.62), ink[0], 0.12);
  const blueprint = (ink) => mix(ink[4], ink[0], 0.3);
  const night = (ink) => mix(ink[4], '#07040f', 0.5);

  // Each takes the five inks (paper, darker paper, main, light, dark) and the shapes, and gives a list of paths from back to front.
  const DRAW = {
    sik: (ink, shapes) => [filled(PAPER, ink[0]), ...shapes.map(([i, d, w]) => (w ? drawn(d, ink[i], w) : filled(d, ink[i])))],

    papir: (ink, shapes) => [filled(PAPER, ink[0]), ...shapes.flatMap(([i, d, w]) => {
      const shadow = { transform: 'translate(1.3 2.1)', opacity: i === 1 ? 0.16 : 0.26 };
      return w ? [drawn(d, ink[4], w, shadow), drawn(d, ink[i], w)]
        : [filled(d, ink[4], shadow), filled(d, ink[i], { stroke: '#ffffff', 'stroke-opacity': 0.28, 'stroke-width': 0.7 })];
    })],

    kontur: (ink, shapes) => [filled(PAPER, ink[0]), filled(dots(7, 1.25), ink[1]), ...shapes.flatMap(([i, d, w]) => {
      if (i === 1) return [w ? drawn(d, ink[1], w) : filled(d, ink[1])];
      if (w) return i === 4 ? [drawn(d, ink[4], w)] : [drawn(d, ink[4], w + 4), drawn(d, ink[i], w)];
      return [filled(d, ink[i], { stroke: ink[4], 'stroke-width': 2.6, 'stroke-linejoin': 'round' })];
    })],

    tus: (ink, shapes) => {
      const paper = mix(ink[3], '#ffffff', 0.4);
      return [filled(PAPER, paper), ...shapes.flatMap(([i, d, w]) => {
        if (i === 1) return [w ? drawn(d, ink[0], w * 0.6) : filled(d, ink[0], { opacity: 0.42 })];
        if (w) return i === 4 ? [drawn(d, ink[4], Math.min(w, 2.6))] : [drawn(d, ink[4], w + 1.6), drawn(d, i === 2 ? ink[0] : paper, Math.max(w - 1.4, 0.8))];
        return [filled(d, i === 4 ? ink[4] : i === 2 ? ink[0] : paper, { stroke: ink[4], 'stroke-width': 1.7, 'stroke-linejoin': 'round' })];
      })];
    },

    fuzet: (ink, shapes) => {
      const pen = mix(ink[4], '#2a45b8', 0.55);
      return [filled(PAPER, '#fdfdf9'), drawn(grid(7.5), '#c5d8ee', 0.7), drawn('M15 -20v200', '#ef8f97', 1), ...shapes.flatMap(([i, d, w]) => {
        if (i === 1) return [w ? drawn(d, ink[0], w * 0.6, { opacity: 0.8 }) : filled(d, ink[0], { opacity: 0.3 })];
        const marker = i === 2 ? ink[0] : i === 4 ? mix(ink[0], pen, 0.6) : '';
        if (w) return [drawn(d, i === 4 ? pen : marker || pen, i === 3 ? 1.8 : Math.max(w * 0.7, 1.6))];
        return [filled(d, '#fdfdf9'), ...(marker ? [filled(d, marker, { transform: 'translate(1.6 1.4)', opacity: 0.85 })] : []), drawn(d, pen, 1.6)];
      })];
    },

    kreta: (ink, shapes) => {
      const board = slate(ink);
      const chalk = [mix(ink[0], '#ffffff', 0.15), mix(ink[0], '#ffffff', 0.15), mix(ink[2], '#ffffff', 0.35), '#f6f3ea', mix(ink[0], '#ffffff', 0.45)];
      const grain = { 'stroke-dasharray': '9 0.7 4 0.5 13 0.9 2.5 0.6' };
      return [filled(PAPER, board), ...shapes.flatMap(([i, d, w]) => {
        if (i === 1) return [drawn(d, chalk[1], 1.1, { opacity: 0.32, ...grain })];
        if (w) return [drawn(d, chalk[i], Math.min(w * 0.75, 3.4), { opacity: 0.92, ...grain })];
        return [filled(d, board), filled(d, chalk[i], { opacity: i === 3 ? 0.2 : 0.45 }), drawn(d, chalk[i], 1, { opacity: 0.4, transform: 'translate(1 0.8)' }), drawn(d, chalk[i], 2.2, { opacity: 0.95, ...grain })];
      })];
    },

    tervrajz: (ink, shapes) => {
      const paper = blueprint(ink);
      const white = '#f2f7ff';
      return [filled(PAPER, paper), drawn(grid(5), white, 0.3, { opacity: 0.16 }), drawn(grid(20, 5), white, 0.5, { opacity: 0.26 }), ...shapes.flatMap(([i, d, w]) => {
        if (i === 1) return [drawn(d, white, 0.8, { opacity: 0.5, 'stroke-dasharray': '3 2.4' })];
        if (w) return [drawn(d, white, w + 1.4), drawn(d, paper, Math.max(w - 1, 0.4))];
        return [filled(d, paper), filled(d, white, { opacity: i === 4 ? 0.42 : i === 2 ? 0.2 : 0.06 }), drawn(d, white, 1.7)];
      })];
    },

    rizo: (ink, shapes) => {
      const paper = '#f8f2e4';
      const second = mix(ink[4], ink[2], 0.18);
      return [filled(PAPER, paper), filled(PAPER, ink[0], { opacity: 0.3 }), filled(dots(6, 1.5), ink[0]), ...shapes.flatMap(([i, d, w]) => {
        const line = (colour, more) => (w ? drawn(d, colour, w, more) : filled(d, colour, more));
        if (i === 1) return [line(ink[0], { opacity: 0.8 })];
        if (i === 3) return [line(paper), line(second, { opacity: 0.1, transform: 'translate(1.6 -1.1)' })];
        if (i === 2) return [line(paper), line(ink[2], { transform: 'translate(-1.1 0.9)', opacity: 0.92 })];
        return [line(second, { transform: 'translate(1.3 -0.9)', opacity: 0.9 })];
      })];
    },

    neon: (ink, shapes) => {
      const dark = night(ink);
      const glow = [ink[0], ink[0], ink[2], '#ffffff', ink[0]];
      return [filled(PAPER, dark), ...shapes.flatMap(([i, d, w]) => {
        if (i === 1) return [w ? drawn(d, glow[1], 1, { opacity: 0.35 }) : filled(d, glow[1], { opacity: 0.12 })];
        const width = w ? Math.min(w * 0.6, 3) : 2.2;
        return [...(w ? [] : [filled(d, dark), filled(d, glow[i], { opacity: 0.2 })]), drawn(d, glow[i], width + 6, { opacity: 0.14 }), drawn(d, glow[i], width + 2.6, { opacity: 0.28 }), drawn(d, mix(glow[i], '#ffffff', 0.35), width)];
      })];
    },

    pixel: (ink, shapes) => {
      const cell = 4;
      const [across, down] = [27, 41];
      const canvas = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
      if (!canvas || typeof Path2D === 'undefined') return DRAW.sik(ink, shapes);
      const art = shapes.map(([i, d, w]) => [i, new Path2D(d), w]);
      const runs = ink.map(() => '');
      for (let row = 0; row < down; row++) {
        let start = 0;
        let last = -1;
        for (let col = 0; col <= across; col++) {
          let now = -1;
          if (col < across) {
            now = 0;
            const [x, y] = [(col + 0.5) * cell - 4, (row + 0.5) * cell - 4];
            for (const [i, path, w] of art) {
              if (w) { canvas.lineWidth = Math.max(w, 3.4); if (canvas.isPointInStroke(path, x, y)) now = i; } else if (canvas.isPointInPath(path, x, y, 'evenodd')) now = i;
            }
          }
          if (now !== last) {
            // A little wider than the cell, so that no line of paper shows between two. With the usual even-odd rule it would show where they overlap.
            if (last > 0) runs[last] += `M${start * cell - 4} ${row * cell - 4}h${(col - start) * cell + 0.6}v${cell + 0.6}h${-(col - start) * cell - 0.6}z`;
            [start, last] = [col, now];
          }
        }
      }
      return [filled(PAPER, ink[0]), ...runs.flatMap((d, i) => (d ? [filled(d, ink[i], { 'fill-rule': 'nonzero', 'shape-rendering': 'crispEdges' })] : []))];
    },

    ketszin: (ink, shapes) => {
      const tone = [ink[0], mix(ink[0], ink[4], 0.12), mix(ink[0], ink[4], 0.62), mix(ink[0], '#ffffff', 0.62), ink[4]];
      return DRAW.sik(tone, shapes);
    },
  };

  // What a name is printed on, where the white plate would not go with the picture.
  const LABELS = {
    kreta: (ink) => [slate(ink), '#f6f3ea'], tervrajz: (ink) => [blueprint(ink), '#f2f7ff'],
    neon: (ink) => [night(ink), '#ffffff'], rizo: () => ['#f8f2e4', '#1d1a16'], fuzet: () => ['#fdfdf9', '#1b2a5e'],
  };

  const drawnBefore = new Map();
  function layers(key, ink, style, set) {
    const { how, id: pack } = wayOf(style);
    const id = `${how} ${pack} ${set.id} ${JSON.stringify(key)} ${ink.join()}`;
    if (!drawnBefore.has(id)) {
      if (drawnBefore.size > 400) drawnBefore.clear();
      drawnBefore.set(id, DRAW[how](ink, shapesIn(key, style, set)));
    }
    return drawnBefore.get(id);
  }

  /** One picture as an SVG element. Without a name printed on it, it shows its picture closer. */
  function picture(key, ink, { labelled = false, style = chosen.style, set = chosen.set } = {}) {
    const make = (tag, attributes) => {
      const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
      for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
      return el;
    };
    const svg = make('svg', { viewBox: labelled ? BOX : BARE, preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true', focusable: 'false' });
    svg.append(...layers(key, ink, style, set).map((attributes) => make('path', attributes)));
    return svg;
  }

  /** The cover of a course as an SVG element. */
  const draw = (courseId, name, labelled) => picture(artOf(courseId, name), inkSet[colourOf(courseId)], { labelled });

  /** Background and text colour of the plate with the name, or null for the usual white one. */
  function labelColours(courseId) {
    return labelOf(chosen.style, inkSet[colourOf(courseId)]);
  }
  function labelOf(style, ink) {
    const { how } = wayOf(style);
    return LABELS[how] ? LABELS[how](ink) : null;
  }

  // ---- Checking a cover pack from somebody else --------------------------------------------------
  const isHex = (value) => /^#[0-9a-f]{6}$/i.test(String(value));
  const INK_NAMES = ['ground', 'shade', 'main', 'light', 'dark'];
  // A cover is 100 wide. Dashes along a line of a million would keep the computer busy for seconds. The app has the same limits.
  const LONGEST = 20_000; // characters in a picture
  const FARTHEST = 40_000; // units that the pen travels in a picture
  const TAKES = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

  /** How far the pen goes along a path, by the corner points of its curves: never less than what is drawn. Infinity for a path with a mistake in it. */
  function travel(d) {
    let [x, y, startX, startY, bendX, bendY, total] = [0, 0, 0, 0, 0, 0, 0];
    const go = (toX, toY) => { total += Math.hypot(toX - x, toY - y); x = toX; y = toY; };
    for (const [, letter, rest] of d.matchAll(/([a-df-z])([^a-df-z]*)/gi)) {
      const kind = letter.toUpperCase();
      const takes = TAKES[kind];
      if (takes === undefined) return Infinity;
      const numbers = [];
      let at = 0;
      for (;;) {
        while (/[\s,]/.test(rest[at] || '')) at++;
        if (at >= rest.length) break;
        // The two switches of an arc may stand together with what follows them.
        const one = kind === 'A' && [3, 4].includes(numbers.length % 7) ? /[01]/y : /[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/iy;
        one.lastIndex = at;
        const found = one.exec(rest);
        if (!found) return Infinity;
        numbers.push(Number(found[0]));
        at = one.lastIndex;
      }
      if (takes ? !numbers.length || numbers.length % takes : numbers.length) return Infinity;
      if (kind === 'Z') { go(startX, startY); [bendX, bendY] = [x, y]; }
      for (let i = 0; i < numbers.length; i += takes) {
        const n = numbers.slice(i, i + takes);
        // Small letters count from where the pen is.
        const [fromX, fromY] = letter === kind ? [0, 0] : [x, y];
        const [endX, endY] = kind === 'H' ? [fromX + n[0], y] : kind === 'V' ? [x, fromY + n[0]] : [fromX + n[takes - 2], fromY + n[takes - 1]];
        let [nextX, nextY] = [endX, endY];
        if (kind === 'A') {
          const [small, large] = [Math.min(Math.abs(n[0]), Math.abs(n[1])), Math.max(Math.abs(n[0]), Math.abs(n[1]))];
          // Radii too short to reach the end grow until they do.
          if (small) total += 2 * Math.PI * large * Math.max(1, Math.hypot(endX - x, endY - y) / 2 / small);
        } else if (kind === 'S' || kind === 'T') {
          const [mirrorX, mirrorY] = [2 * x - bendX, 2 * y - bendY];
          go(mirrorX, mirrorY);
          if (kind === 'T') [nextX, nextY] = [mirrorX, mirrorY];
        }
        if (kind === 'C') go(fromX + n[0], fromY + n[1]);
        if (kind === 'C' || kind === 'S' || kind === 'Q') { [nextX, nextY] = [fromX + n[takes - 4], fromY + n[takes - 3]]; go(nextX, nextY); }
        go(endX, endY);
        [bendX, bendY] = [nextX, nextY];
        if (kind === 'M' && i === 0) [startX, startY] = [x, y];
      }
    }
    return Number.isNaN(total) ? Infinity : total;
  }

  /** Shapes from somebody else, [ink, path, line width] each; the ink may be a number or a name. Only what can be drawn is kept. */
  function cleanShapes(shapes) {
    let [letters, units] = [LONGEST, FARTHEST];
    const fits = (d) => {
      const far = d.length <= letters ? travel(d) : Infinity;
      if (far > units) return false;
      letters -= d.length;
      units -= far;
      return true;
    };
    return (Array.isArray(shapes) ? shapes : []).slice(0, 60)
      .map((s) => (Array.isArray(s) ? [INK_NAMES.includes(s[0]) ? INK_NAMES.indexOf(s[0]) : s[0], ...s.slice(1)] : []))
      .filter((s) => Number.isInteger(s[0]) && s[0] >= 0 && s[0] < 5 && typeof s[1] === 'string' && s[1].length < 6000 && /^\s*M[-+MmLlHhVvCcSsQqTtAaZz0-9eE.,\s]*$/.test(s[1]) && fits(s[1]))
      .map(([ink, d, width]) => [ink, d, ...(Number(width) > 0 ? [Math.min(Number(width), 40)] : [])]);
  }

  /** Only what a pack may have in it, or null. A pack brings colours, pictures, or both; it cannot bring code. */
  function cleanPack(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const text = (value, max) => String(value ?? '').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
    const result = { id: /^csomag-[a-z0-9]{4,24}$/.test(raw.id) ? raw.id : `csomag-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name: text(raw.name, 40) || 'Névtelen csomag', author: text(raw.author, 40), style: Object.hasOwn(DRAW, raw.style) ? raw.style : 'sik' };
    const inks = (Array.isArray(raw.inks) ? raw.inks : []).filter((row) => Array.isArray(row) && row.length === 5 && row.every(isHex)).slice(0, 8);
    if (inks.length) result.inks = Array.from({ length: 8 }, (_, i) => inks[i % inks.length].map((c) => c.toLowerCase()));
    const art = {};
    for (const [key, shapes] of Object.entries(raw.art && typeof raw.art === 'object' ? raw.art : {})) {
      if (!allArt.some(([name]) => name === key) || !Array.isArray(shapes)) continue;
      const good = cleanShapes(shapes);
      if (good.length) art[key] = good;
    }
    if (Object.keys(art).length) result.art = art;
    return result.inks || result.art ? result : null;
  }

  return {
    INK_SETS, STYLES, TITLES, use, inksOf, colourOf, subjectOf, artOf, printOf, twins, draw, picture, labelColours, labelOf, cleanPack, cleanShapes, travel, known,
    subjects: SUBJECTS.map(([key]) => key), others: OTHERS.map(([key]) => key), extras: EXTRAS.map(([key]) => key),
  };
})();
