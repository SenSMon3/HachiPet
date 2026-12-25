// 使用仓库中的两套清单，模拟图片解码和 WebGL 纹理，离线验证连续换装。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from './load.mjs';

const { loadSkin, skinSwitcher } = await load('skins.js');
let requests = 0, decoded = 0, uploads = 0, brokenImage = false, failAt = -1;
globalThis.fetch = async path => {
  requests++;
  const cfg = JSON.parse(readFileSync(new URL('../web/' + path, import.meta.url), 'utf8'));
  return { ok: true, json: async () => cfg };
};
globalThis.Image = class {
  set src(path) {
    decoded++;
    queueMicrotask(() => brokenImage && path.endsWith('/sit.png') ? this.onerror() : this.onload());
  }
};
const live = new Set();
const gl = {
  texture() {
    if (uploads === failAt) throw new Error('模拟上传失败');
    const texture = { id: ++uploads };
    live.add(texture);
    return texture;
  },
  g: { deleteTexture(t) { assert.ok(live.delete(t), '同一张贴图只能释放一次'); } },
};
let cfg = await loadSkin(gl, null);
const applied = [], errors = [];
const skin = skinSwitcher(gl, cfg, next => {
  assert.ok(Object.values(cfg.tex).every(t => live.has(t)), '新皮肤就绪前保留原贴图');
  cfg = next;
  applied.push(cfg.skin);
}, error => errors.push(error));
const check = name => {
  assert.equal(cfg.skin, name);
  assert.deepEqual(live, new Set(Object.values(cfg.tex)), '只保留当前皮肤的完整贴图');
};

await skin('anime');
await skin('未知');
assert.deepEqual([requests, decoded, uploads], [1, 12, 12]);
const canceled = skin('tang');
await skin('anime');
await canceled;
assert.equal(uploads, 12);
assert.deepEqual(applied, []);
check('anime');
console.log('  过 重新选择当前皮肤不读取资源，撤销换装不上传贴图');

const pending = skin('tang');
assert.equal(skin('tang'), pending);
await skin('anime');
assert.equal(skin('tang'), pending);
await pending;
assert.equal(requests, 3);
assert.equal(uploads, 23);
assert.deepEqual(applied, ['tang']);
check('tang');
console.log('  过 连点共用一次加载，最后选择生效');

brokenImage = true;
const obsolete = skin('anime');
await skin('tang');
await obsolete;
assert.equal(errors.length, 0);
await skin('anime');
assert.match(errors[0].message, /缺图/);
assert.equal(uploads, 23);
check('tang');
brokenImage = false;
failAt = uploads + 3;
await skin('anime');
assert.match(errors[1].message, /上传失败/);
assert.deepEqual(applied, ['tang']);
check('tang');
failAt = -1;
await skin('未知');
assert.deepEqual(applied, ['tang', 'anime']);
check('anime');
console.log('  过 忽略已撤销的错误，缺图或上传失败可重试，未知名称回到原版');
