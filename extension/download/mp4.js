// ==========================================================================
// BetterMoodle - joins separate picture and sound streams into one MP4
// ==========================================================================
// Streaming players get picture and sound as two fragmented MP4 files. This copies their samples,
// without re-encoding, into one ordinary MP4 with a full index at the end, which every player can
// open and seek in. Only the index stays in memory; media data goes straight to the output.

const u32 = (b, at) => ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0;
const i32 = (b, at) => u32(b, at) | 0;
const u64 = (b, at) => u32(b, at) * 2 ** 32 + u32(b, at + 4);
const typeAt = (b, at) => String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3]);

export class Mp4Error extends Error {}

/** Reads top-level boxes from an async iterable of Uint8Array chunks. */
class BoxReader {
  constructor(chunks) {
    this.source = chunks[Symbol.asyncIterator]();
    this.parts = [];
    this.have = 0;
    this.position = 0;
  }

  async bytes(count) {
    while (this.have < count) {
      const { value, done } = await this.source.next();
      if (done) {
        if (this.have === 0) return null;
        throw new Mp4Error('truncated');
      }
      this.parts.push(value);
      this.have += value.length;
    }
    const out = new Uint8Array(count);
    let filled = 0;
    while (filled < count) {
      const part = this.parts[0];
      const take = Math.min(part.length, count - filled);
      out.set(part.subarray(0, take), filled);
      filled += take;
      if (take === part.length) this.parts.shift();
      else this.parts[0] = part.subarray(take);
    }
    this.have -= count;
    this.position += count;
    return out;
  }

  /** The next box as { type, start, bodyStart, body }, or null at the end of the stream. */
  async box() {
    const start = this.position;
    const head = await this.bytes(8);
    if (!head) return null;
    let size = u32(head, 0);
    let header = 8;
    if (size === 1) {
      size = u64(await this.bytes(8) ?? new Uint8Array(8), 0);
      header = 16;
    }
    // A fragment is a few MB. Anything huge means this is not the kind of file we expect.
    if (size < header || size > 512 * 1024 * 1024) throw new Mp4Error('unsupported');
    const body = size === header ? new Uint8Array(0) : await this.bytes(size - header);
    if (!body) throw new Mp4Error('truncated');
    return { type: typeAt(head, 4), start, bodyStart: start + header, body };
  }
}

function children(bytes, from = 0) {
  const out = [];
  for (let at = from; at + 8 <= bytes.length;) {
    let size = u32(bytes, at);
    let header = 8;
    if (size === 1) { size = u64(bytes, at + 8); header = 16; }
    if (size === 0) size = bytes.length - at;
    if (size < header || at + size > bytes.length) throw new Mp4Error('damaged');
    out.push({ type: typeAt(bytes, at + 4), body: bytes.subarray(at + header, at + size), whole: bytes.subarray(at, at + size) });
    at += size;
  }
  return out;
}

const child = (bytes, ...path) => path.reduce((b, type) => b && children(b).find((c) => c.type === type)?.body, bytes);

function need(value) {
  if (!value) throw new Mp4Error('unsupported');
  return value;
}

/** One input: its header is read by open(), then nextFragment() gives the samples piece by piece. */
class Track {
  constructor(chunks, id) {
    this.reader = new BoxReader(chunks);
    this.id = id;
    this.sizes = [];
    this.durations = [];
    this.compositions = [];
    this.keyframes = [];
    this.chunkStarts = [];
    this.chunkCounts = [];
    this.time = 0;
    this.firstTime = null;
    this.firstShown = Infinity; // when the earliest picture or sound appears, on this track's clock
  }

  async open() {
    let moov;
    for (let box = await this.reader.box(), first = true; ; box = await this.reader.box(), first = false) {
      if (!box || (first && box.type !== 'ftyp')) throw new Mp4Error('unsupported');
      if (box.type === 'mdat') throw new Mp4Error('unsupported');
      if (box.type === 'moov') { moov = box.body; break; }
    }
    if (children(moov).some((c) => c.type === 'pssh')) throw new Mp4Error('protected');
    const trak = need(child(moov, 'trak'));
    this.tkhd = need(child(trak, 'tkhd')).slice();
    this.mdhd = need(child(trak, 'mdia', 'mdhd')).slice();
    this.mdia = need(child(trak, 'mdia'));
    this.kind = typeAt(need(child(this.mdia, 'hdlr')), 8);
    this.timescale = u32(this.mdhd, this.mdhd[0] === 1 ? 20 : 12);
    this.stsd = need(children(need(child(this.mdia, 'minf', 'stbl'))).find((c) => c.type === 'stsd')).whole;
    if (/^enc/.test(typeAt(this.stsd, 20))) throw new Mp4Error('protected');
    const trex = need(child(moov, 'mvex', 'trex'));
    this.defaults = { duration: u32(trex, 12), size: u32(trex, 16), flags: u32(trex, 20) };

    // Sound usually starts with a few priming samples that an edit list tells the player to skip.
    this.skip = 0;
    const elst = child(trak, 'edts', 'elst');
    if (elst) {
      const wide = elst[0] === 1;
      for (let i = 0, at = 8; i < u32(elst, 4); i++, at += wide ? 20 : 12) {
        const mediaTime = wide ? (i32(elst, at + 8) < 0 ? -1 : u64(elst, at + 8)) : i32(elst, at + 4);
        if (mediaTime >= 0) { this.skip = mediaTime; break; }
      }
    }
    await this.nextFragment();
    if (!this.fragment) throw new Mp4Error('unsupported');
  }

  /** Loads the next moof + mdat pair into this.fragment (null at the end). */
  async nextFragment() {
    this.fragment = null;
    let moof = null;
    for (let box = await this.reader.box(); box; box = await this.reader.box()) {
      if (box.type === 'moof') moof = box;
      else if (box.type === 'mdat' && moof) {
        const traf = need(child(moof.body, 'traf'));
        const tfdt = child(traf, 'tfdt');
        const time = tfdt ? (tfdt[0] === 1 ? u64(tfdt, 4) : u32(tfdt, 4)) : this.time;
        this.fragment = { moof, mdat: box, traf, time, seconds: time / this.timescale };
        return;
      }
    }
  }

  /** Records the samples of the current fragment, whose data was written at `offset` in the output. */
  index(offset) {
    const { moof, mdat, traf, time } = this.fragment;
    const tfhd = need(child(traf, 'tfhd'));
    const flags = u32(tfhd, 0) & 0xffffff;
    let at = 8;
    let base = moof.start;
    let { duration, size, flags: sampleFlags } = this.defaults;
    if (flags & 0x1) { base = u64(tfhd, at); at += 8; }
    if (flags & 0x2) at += 4;
    if (flags & 0x8) { duration = u32(tfhd, at); at += 4; }
    if (flags & 0x10) { size = u32(tfhd, at); at += 4; }
    if (flags & 0x20) sampleFlags = u32(tfhd, at);

    if (this.firstTime === null) this.firstTime = this.time = time;
    // A gap in the recording: hold the previous sample, so picture and sound stay together.
    if (time > this.time) {
      this.durations[this.durations.length - 1] += time - this.time;
      this.time = time;
    }

    let data = 0;
    for (const { type, body: run } of children(traf)) {
      if (type !== 'trun') continue;
      const has = u32(run, 0) & 0xffffff;
      const count = u32(run, 4);
      let p = 8;
      if (has & 0x1) { data = base + i32(run, p) - mdat.bodyStart; p += 4; }
      let firstFlags = null;
      if (has & 0x4) { firstFlags = u32(run, p); p += 4; }
      const start = data;
      for (let i = 0; i < count; i++) {
        const d = has & 0x100 ? u32(run, p) : duration;
        if (has & 0x100) p += 4;
        const s = has & 0x200 ? u32(run, p) : size;
        if (has & 0x200) p += 4;
        const f = has & 0x400 ? u32(run, p) : i === 0 && firstFlags !== null ? firstFlags : sampleFlags;
        if (has & 0x400) p += 4;
        const shift = has & 0x800 ? i32(run, p) : 0;
        this.compositions.push(shift);
        this.firstShown = Math.min(this.firstShown, this.time - this.firstTime + shift);
        if (has & 0x800) p += 4;
        this.durations.push(d);
        this.sizes.push(s);
        if (!(f & 0x10000)) this.keyframes.push(this.sizes.length);
        this.time += d;
        data += s;
      }
      if (start < 0 || data > mdat.body.length) throw new Mp4Error('damaged');
      if (count) {
        this.chunkStarts.push(offset + start);
        this.chunkCounts.push(count);
      }
    }
  }
}

// --- output ---------------------------------------------------------------
function join(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

function words(values) {
  const out = new Uint8Array(values.length * 4);
  const view = new DataView(out.buffer);
  values.forEach((v, i) => view.setUint32(i * 4, v >>> 0));
  return out;
}

const wide = (value) => [Math.floor(value / 2 ** 32), value % 2 ** 32];
const text = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const box = (type, ...parts) => {
  const body = join(parts);
  return join([words([body.length + 8]), text(type), body]);
};

/** [a, a, b] -> [[2, a], [1, b]] */
function runs(values) {
  const out = [];
  for (const v of values) {
    const last = out.at(-1);
    if (last && last[1] === v) last[0]++;
    else out.push([1, v]);
  }
  return out;
}

const MOVIE_SCALE = 1000;

function setDuration(header, value, v0, v1) {
  const view = new DataView(header.buffer, header.byteOffset, header.length);
  if (header[0] === 1) {
    const [hi, lo] = wide(value);
    view.setUint32(v1, hi);
    view.setUint32(v1 + 4, lo);
  } else view.setUint32(v0, Math.min(value, 0xffffffff));
}

function trackBox(track, movieStart, large) {
  const mediaDuration = track.time - track.firstTime;
  // Frames stored out of order make the first one appear a little after 0: wait that long, then
  // start exactly on it, because some players stumble over an edit that begins before any frame.
  const start = Math.max(track.skip, track.firstShown);
  const wait = (track.firstTime + start - track.skip) / track.timescale - movieStart;
  const delay = Math.round(wait * MOVIE_SCALE);
  const shown = Math.round(((mediaDuration - start) / track.timescale) * MOVIE_SCALE);
  track.movieDuration = delay + shown;

  const { tkhd, mdhd } = track;
  tkhd[3] = 7; // enabled, in movie, in preview
  new DataView(tkhd.buffer, tkhd.byteOffset).setUint32(tkhd[0] === 1 ? 20 : 12, track.id);
  setDuration(tkhd, track.movieDuration, 20, 28);
  setDuration(mdhd, mediaDuration, 16, 24);

  const edits = [];
  if (delay > 0) edits.push([delay, 0xffffffff, 0x10000]);
  edits.push([shown, start, 0x10000]);

  const durations = runs(track.durations);
  const compositions = runs(track.compositions);
  const chunks = [];
  track.chunkCounts.forEach((n, i) => { if (chunks.at(-1)?.[1] !== n) chunks.push([i + 1, n, 1]); });
  const tables = [
    track.stsd,
    box('stts', words([0, durations.length, ...durations.flat()])),
    ...(compositions.some(([, v]) => v !== 0)
      ? [box('ctts', words([compositions.some(([, v]) => v < 0) ? 0x1000000 : 0, compositions.length, ...compositions.flat()]))] : []),
    ...(track.keyframes.length < track.sizes.length ? [box('stss', words([0, track.keyframes.length]), words(track.keyframes))] : []),
    box('stsc', words([0, chunks.length, ...chunks.flat()])),
    box('stsz', words([0, 0, track.sizes.length]), words(track.sizes)),
    large
      ? box('co64', words([0, track.chunkStarts.length, ...track.chunkStarts.flatMap(wide)]))
      : box('stco', words([0, track.chunkStarts.length]), words(track.chunkStarts))
  ];
  const minf = children(need(child(track.mdia, 'minf'))).map((c) => (c.type === 'stbl' ? box('stbl', ...tables) : c.whole));
  const mdia = children(track.mdia).map((c) => (c.type === 'mdhd' ? box('mdhd', mdhd) : c.type === 'minf' ? box('minf', ...minf) : c.whole));
  return box('trak', box('tkhd', tkhd), box('edts', box('elst', words([0, edits.length, ...edits.flat()]))), box('mdia', ...mdia));
}

/**
 * Joins fragmented MP4 inputs into one MP4.
 * @param {AsyncIterable<Uint8Array>[]} inputs one stream per input, e.g. picture and sound
 * @param {{ write(data: Uint8Array): Promise<void>, writeAt(position: number, data: Uint8Array): Promise<void> }} output
 */
export async function joinMp4(inputs, output) {
  const tracks = inputs.map((chunks, i) => new Track(chunks, i + 1));
  await Promise.all(tracks.map((t) => t.open()));

  const ftyp = box('ftyp', text('isom'), words([0x200]), text('isomiso2avc1mp41'));
  const mdatAt = ftyp.length;
  // 16 bytes for the data box header: enough for a 64-bit length, if the file turns out to need it.
  await output.write(join([ftyp, new Uint8Array(16)]));
  const dataAt = mdatAt + 16;
  let position = dataAt;

  for (;;) {
    // Always continue with the stream that is behind, so picture and sound lie next to each other.
    const next = tracks.filter((t) => t.fragment).sort((a, b) => a.fragment.seconds - b.fragment.seconds)[0];
    if (!next) break;
    const data = next.fragment.mdat.body;
    next.index(position);
    await output.write(data);
    position += data.length;
    await next.nextFragment();
  }

  const large = position > 0xffffffff;
  const movieStart = Math.min(...tracks.map((t) => t.firstTime / t.timescale));
  const traks = tracks.map((t) => trackBox(t, movieStart, large));
  const mvhd = box('mvhd', words([
    0, 0, 0, MOVIE_SCALE, Math.max(...tracks.map((t) => t.movieDuration)), 0x10000, 0x1000000, 0, 0,
    0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000, 0, 0, 0, 0, 0, 0, tracks.length + 1
  ]));
  await output.write(box('moov', mvhd, ...traks));

  const length = position - dataAt;
  await output.writeAt(mdatAt, large
    ? join([words([1]), text('mdat'), words(wide(length + 16))])
    : join([words([8]), text('free'), words([length + 8]), text('mdat')]));
}
