// 模拟 Web Audio，不访问设备、不播放音频。
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const { sound } = await load('sound.js');
let created = 0, fetched = 0, resumes = 0, timers = 0, stopped = 0, nap, gain;
globalThis.fetch = async () => {
  fetched++;
  return { ok: true, arrayBuffer: async () => new ArrayBuffer(0) };
};
globalThis.setTimeout = fn => { nap = fn; return ++timers; };
globalThis.clearTimeout = () => {};
globalThis.AudioContext = class {
  constructor() { created++; this.state = 'running'; }
  createGain() { gain = { value: 1 }; return { gain, connect() {} }; }
  async decodeAudioData() { return { duration: 1 }; }
  createBufferSource() { return { connect() {}, start() {}, stop() { stopped++; } }; }
  async suspend() { this.state = 'suspended'; }
  async resume() { resumes++; this.state = 'running'; }
};

sound.on = false;
sound.init();
sound.hop();
assert.equal(sound.say('poke_a'), false);
assert.deepEqual([created, fetched, timers], [0, 0, 0]);
console.log('  过 静音启动与交互无需音频设备或语音请求');

const available = globalThis.AudioContext;
globalThis.AudioContext = class { constructor() { throw new Error('无音频设备'); } };
sound.on = true;
sound.init();
assert.equal(sound.on, false);
globalThis.AudioContext = available;
sound.on = true;
sound.init();
await new Promise(resolve => setImmediate(resolve));
assert.deepEqual([created, fetched, sound.loaded], [1, 10, 10]);
assert.equal(sound.say('panic_a', { own: 14 }), true);
const before = timers;
for (let i = 0; i < 100; i++) assert.equal(sound.say('panic_a', { own: 14 }), false);
assert.equal(timers, before);
console.log('  过 音频不可用时静默降级，可重试，重复触发不推迟休眠');

sound.on = false;
assert.deepEqual([stopped, gain.value], [1, 0]);
nap();
assert.equal(sound.state, 'suspended');
sound.init();
assert.equal(resumes, 0);
sound.on = true;
sound.init();
assert.equal(gain.value, 0.7);
assert.deepEqual([created, fetched, resumes], [1, 10, 1]);
assert.equal(sound.say('panic_a', { own: 14 }), false);
console.log('  过 静音停止当前台词，恢复声音复用解码结果并保留冷却');
