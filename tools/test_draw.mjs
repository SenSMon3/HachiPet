// 离线使用真实网格，逐顶点检查画布是否覆盖屏幕内的图像。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from './load.mjs';
const { canvasBox, noodleMesh, sitRows, shadowRows, zRows } = await load('draw.js');
const { Body } = await load('body.js'), { Brain } = await load('brain.js'), { Toy } = await load('toy.js');

let frames = 0;
for (const skin of ['anime', 'tang']) {
  const cfg = JSON.parse(readFileSync(new URL(`../web/art/${skin}/art.json`, import.meta.url), 'utf8'));
  const { sit, sleep, noodle: n } = cfg;
  for (const [W, H] of [[1366, 768], [1920, 1080], [3840, 2160]]) for (const size of [.75, 1, 1.4]) {
    const s = 150 * size / (sit.foot - sit.top), k = s * cfg.headRatio;
    const b = new Body({ nat: (n.foot - n.pit) * k, sitH: 150 * size, half: n.bodyW * k / 2, head: n.pit * k, side: n.headW * k * .62 });
    b.setWorld(W, H - 6);
    let previous = 0;
    function check(pose, meshes, minHeight = 0) {
      const label = `${skin} ×${size} ${W}×${H} ${pose}`;
      const [x, y, w, h] = canvasBox(W, H, minHeight, previous, meshes);
      assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && y + h === H, label);
      for (const rows of meshes) for (const row of rows) for (const [u, v] of row) {
        assert.ok(x <= Math.max(0, u) && x + w >= Math.min(W, u) && y <= Math.max(0, v), label);
      }
      frames++;
      previous = h;
      return h;
    }
    const restHeight = Math.ceil(sit.h * s * 1.6);
    const resting = c => [shadowRows(b, c.bodyW * s * 1.05), sitRows(b, c, s, 1)];
    const zs = zRows(b.F.x + sit.bodyW * s * .3, b.F.y - (sleep.foot - sleep.top) * s + 2, 1);
    assert.equal(check('坐姿', resting(sit), restHeight), restHeight);
    check('睡眠', [...resting(sleep), ...zs.map(([rows]) => rows)], restHeight);
    const toy = new Toy(cfg.toy, 118 * size / (cfg.toy.foot - cfg.toy.ring));
    for (const [x, y] of [[-20, 5], [W / 2, H / 2], [W + 5, H]]) {
      toy.show(x, y);
      check('逗猫棒', [...resting(sit), toy.rows()]);
    }

    const standing = c => [shadowRows(b, n.bodyW * k * 2), ...noodleMesh(b, c, k, cfg.fur)];
    const brain = new Brain({});
    b.startGrow();
    for (const seconds of [45, 600]) {
      b.goal = brain.length(b.grow.track, b.dim.nat, seconds);
      for (let i = 0; i < 5 * 240; i++) b.step(1 / 240);
      const h = check('工作', standing(n));
      assert.ok(h < H);
      if (W === 1920 && size === 1) console.log(`  ${skin} 1920×1080 默认大小，工作 ${seconds} 秒目标稳定后画布高 ${h}px`);
    }
    b.goal = b.grow.L = b.grow.track.max;
    b.step(1 / 240);
    assert.ok(b.grow.track.hanging(b.grow.L));
    check('倒挂', standing(cfg.hang));
    b.grab(b.H.x, b.H.y);
    b.drag(W / 3, H / 4);
    assert.equal(b.mode, 'held');
    for (let i = 0; i < 120; i++) {
      b.step(1 / 240);
      if (i % 12 === 0) check('拖拽', standing(n));
    }
  }
}

// 穿过分格线时立即扩展，轻微退回不重复分配，明显退回才缩小。
const heightAt = (top, previous) => canvasBox(800, 640, 0, previous, [[[[20, top], [40, top]]]])[3];
const low = heightAt(328, 0), high = heightAt(318, low);
assert.ok(high > low);
assert.equal(heightAt(328, high), high);
assert.ok(heightAt(400, high) < high);
console.log(`  过 ${frames} 帧双皮肤多尺寸网格覆盖及边界回缩`);
