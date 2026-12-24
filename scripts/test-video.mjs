#!/usr/bin/env node
// Tests the video joiner (extension/download/mp4.js) on streams made with ffmpeg.
// Usage: node scripts/test-video.mjs   (needs ffmpeg and ffprobe on the PATH)
//
// Makes the same kind of input a streaming player gets (fragmented MP4, picture and sound apart),
// joins it, and checks that every frame and every sound packet comes out unchanged, at the same time.

import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, openSync, readFileSync, writeSync, closeSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { joinMp4, Mp4Error } from '../extension/download/mp4.js';
import { fileName, hasStreams, videoOptions } from '../extension/download/streams.js';

// --- the choices offered for a stream list ---
const stream = (mimeType, height, contentLength, extra = {}) => ({
  url: `https://r1.googlevideo.com/videoplayback?id=${height || 'sound'}`, transcodeMetadata: { mimeType, height, contentLength: String(contentLength), ...extra }
});
const both = videoOptions({
  progressiveTranscodes: [stream('video/mp4', 360, 100)],
  adaptiveTranscodes: [
    stream('video/mp4', 360, 80), stream('video/mp4', 1080, 900, { videoCodecString: 'av01.0' }), stream('video/mp4', 1080, 1000, { videoCodecString: 'avc1.64' }),
    stream('video/webm', 1440, 5), stream('audio/webm', 0, 99), stream('audio/mp4', 0, 10), stream('audio/mp4', 0, 20)
  ]
});
assert.deepEqual(both.map((o) => [o.height, o.inputs.length, o.size]), [[1080, 2, 1020], [360, 1, 0]]);
assert.deepEqual(videoOptions({ adaptiveTranscodes: [stream('video/mp4', 720, 5)] }).map((o) => o.silent), [true]);
assert.deepEqual(videoOptions({ progressiveTranscodes: [{ ...stream('video/mp4', 360, 1), url: 'https://googlevideo.com.example.org/x' }] }), []);
assert.deepEqual(videoOptions(undefined), []);
assert.deepEqual([hasStreams(undefined), hasStreams({}), hasStreams({ adaptiveTranscodes: [{}] })], [false, false, true]);
assert.equal(fileName('3/4. óra: "VLAN"?.mkv'), '3 4. óra VLAN.mp4');
assert.equal(fileName('..\\..'), 'video.mp4');
assert.equal(fileName('CON'), 'video.mp4');

const dir = mkdtempSync(join(tmpdir(), 'bm-video-'));
const at = (name) => join(dir, name);
const ffmpeg = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: ['ignore', 'pipe', 'inherit'] });
const probe = (file, ...args) => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-of', 'json', ...args, file], { maxBuffer: 1 << 26 }));
// A hash of each packet's bytes.
const packets = (file, stream) => probe(file, '-select_streams', String(stream), '-show_entries', 'packet=data_hash', '-show_data_hash', 'md5').packets.map((p) => p.data_hash);

async function* chunks(file, size) {
  const data = readFileSync(file);
  for (let i = 0; i < data.length; i += size) yield new Uint8Array(data.subarray(i, i + size));
}

async function joined(name, inputs, size = 70_001) {
  const fd = openSync(at(name), 'w');
  let end = 0;
  const output = {
    async write(data) { writeSync(fd, data, 0, data.length, end); end += data.length; },
    async writeAt(position, data) { writeSync(fd, data, 0, data.length, position); }
  };
  try { await joinMp4(inputs.map((f) => chunks(at(f), size)), output); } finally { closeSync(fd); }
  return at(name);
}

const DASH = ['-movflags', '+dash+frag_keyframe+empty_moov+default_base_moof', '-frag_duration', '2000000'];
const PICTURE = ['-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=25:duration=12'];
const SOUND = ['-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100:duration=12'];
const X264 = ['-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-g', '50', '-bf', '2'];

try {
  ffmpeg(...PICTURE, ...X264, ...DASH, at('v.mp4'));
  ffmpeg(...SOUND, '-c:a', 'aac', ...DASH, at('a.m4a'));
  // The older form, where fragments give absolute file positions.
  ffmpeg(...PICTURE, ...X264, '-movflags', '+frag_keyframe+empty_moov', at('v-abs.mp4'));
  // Sound that starts half a second after the picture.
  ffmpeg('-itsoffset', '0.5', ...SOUND, '-c:a', 'aac', '-copyts', '-movflags', '+frag_keyframe+empty_moov+default_base_moof+frag_discont+delay_moov', '-frag_duration', '2000000', at('a-late.m4a'));
  ffmpeg(...PICTURE, ...X264, at('plain.mp4'));

  for (const [name, video, audio] of [['out.mp4', 'v.mp4', 'a.m4a'], ['out-abs.mp4', 'v-abs.mp4', 'a.m4a'], ['out-late.mp4', 'v.mp4', 'a-late.m4a']]) {
    const out = await joined(name, [video, audio]);
    const { streams, format } = probe(out, '-show_streams', '-show_format');
    assert.deepEqual(streams.map((s) => s.codec_name), ['h264', 'aac'], name);
    assert.equal(streams[0].nb_frames, '300', `${name}: frame count`);
    assert.ok(Math.abs(Number(format.duration) - (name === 'out-late.mp4' ? 12.5 : 12)) < 0.1, `${name}: duration ${format.duration}`);
    for (const [stream, source] of [[0, video], [1, audio]]) {
      const want = packets(at(source), 0);
      assert.ok(want.length > 200);
      assert.equal(packets(out, stream).join(), want.join(), `${name}: stream ${stream} data`);
    }
    // Decoding everything must not produce a single warning.
    const decoded = spawnSync('ffmpeg', ['-v', 'warning', '-xerror', '-i', out, '-f', 'null', '-']);
    assert.equal(decoded.status, 0, name);
    assert.equal(decoded.stderr.toString(), '', name);
    // Picture and sound must start as far apart as they did in the streams.
    const begins = (file, stream) => Math.min(...probe(file, '-select_streams', String(stream), '-show_entries', 'packet=pts_time', '-read_intervals', '%+#10').packets.map((p) => Number(p.pts_time)).filter((t) => t >= 0));
    assert.ok(Math.abs(begins(out, 0) - begins(at(video), 0)) < 0.002, `${name}: picture starts at ${begins(out, 0)}, not ${begins(at(video), 0)}`);
    // Jumping to the middle needs a correct index.
    const [frame] = probe(out, '-select_streams', 'v', '-show_entries', 'packet=pts_time,flags', '-read_intervals', '7%+#1').packets;
    assert.ok(frame.flags.startsWith('K') && Number(frame.pts_time) > 4 && Number(frame.pts_time) <= 7.1, `${name}: seek landed at ${frame.pts_time}`);
  }

  const start = (file, stream) => Number(probe(file, '-select_streams', String(stream), '-show_entries', 'packet=pts_time', '-read_intervals', '%+#3').packets.at(-1).pts_time);
  const lateBy = start(at('out-late.mp4'), 1) - start(at('out.mp4'), 1);
  assert.ok(Math.abs(lateBy - 0.5) < 0.03, `late sound must stay late, is ${lateBy}`);

  const single = await joined('single.mp4', ['v.mp4'], 1_000_003);
  assert.equal(probe(single, '-show_streams').streams.length, 1, 'a silent video has one stream');

  await assert.rejects(joined('x.mp4', ['plain.mp4']), Mp4Error, 'an ordinary MP4 is refused');
  await assert.rejects(joinMp4([(async function* () { yield new TextEncoder().encode('<!doctype html><title>Sign in</title>'); })()], {}), Mp4Error, 'a web page is refused');
  console.log('Video tests passed');
} finally {
  rmSync(dir, { recursive: true, force: true });
}
