// ==========================================================================
// BetterMoodle - what a Google Drive stream list offers for download
// ==========================================================================

// Only Google may name the addresses this extension downloads from.
const HOSTS = /(^|\.)(googlevideo|googleusercontent|googleapis|google|youtube)\.com$/;

function usable(url) {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === 'https:' && HOSTS.test(hostname);
  } catch (_) {
    return false;
  }
}

function read(list, wanted) {
  return (Array.isArray(list) ? list : []).flatMap((stream) => {
    const meta = stream?.transcodeMetadata || {};
    const mime = String(meta.mimeType || '');
    if (!usable(stream?.url) || !wanted.test(mime)) return [];
    return [{
      url: stream.url,
      size: Number(meta.contentLength) || 0,
      width: Number(meta.width) || 0,
      height: Number(meta.height) || 0,
      codec: String(meta.videoCodecString || /avc1|av01|vp9/.exec(mime)?.[0] || '')
    }];
  });
}

/**
 * One choice per picture size, best first: { height, inputs: [{ url, size }], size, silent }.
 * One input is a finished file with sound; two are picture and sound, to be joined.
 */
export function videoOptions(streams) {
  const complete = read(streams?.progressiveTranscodes, /^video\/mp4/);
  const pictures = read(streams?.adaptiveTranscodes, /^video\/mp4/);
  const sound = read(streams?.adaptiveTranscodes, /^audio\/mp4/).sort((a, b) => b.size - a.size)[0];

  const options = new Map();
  const offer = (stream, inputs, silent = false) => {
    if (options.has(stream.height)) return;
    options.set(stream.height, {
      height: stream.height,
      inputs: inputs.map(({ url, size }) => ({ url, size })),
      size: inputs.every((i) => i.size) ? inputs.reduce((n, i) => n + i.size, 0) : 0,
      silent
    });
  };
  // Google states only the size of the header for these, so their size has to be asked for.
  complete.forEach((c) => offer(c, [{ ...c, size: 0 }]));
  // H.264 first: the newer codecs do not play everywhere.
  pictures.sort((a, b) => Number(b.codec.startsWith('avc1')) - Number(a.codec.startsWith('avc1')));
  // Without a sound stream, a finished file (which may have sound) wins over a silent picture.
  if (sound) pictures.forEach((p) => offer(p, [p, sound]));
  else if (!complete.length) pictures.forEach((p) => offer(p, [p], true));
  return [...options.values()].sort((a, b) => b.height - a.height);
}

/** True if the player got streams at all, even ones this extension cannot save. */
export const hasStreams = (streams) => Boolean(streams?.progressiveTranscodes?.length || streams?.adaptiveTranscodes?.length);

/** A name every system accepts, always ending in .mp4. */
export function fileName(title) {
  const name = String(title || '')
    .replace(/\.(mp4|mkv|mov|avi|webm|m4v|wmv)$/i, '')
    .replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e<>:"/\\|?*~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
    .replace(/^\.+|[. ]+$/g, '');
  return `${name && !/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(name) ? name : 'video'}.mp4`;
}
