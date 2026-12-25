export const SKINS = ['anime', 'tang'];           // 原版 / 糖猫
const normalize = skin => SKINS.includes(skin) ? skin : SKINS[0];
const image = (skin, n) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(`缺图 ${skin}/${n}`)); i.src = `art/${skin}/${n}.png`; });

async function readSkin(skin) {
  const response = await fetch(`art/${skin}/art.json`);
  if (!response.ok) throw new Error(`缺少皮肤配置 ${skin}`);
  const cfg = await response.json();
  const imgs = await Promise.all(cfg.images.map(n => image(skin, n)));
  return { cfg, skin, imgs };
}

// 先读完一整套，再上传贴图。中途失败只清理新建的资源。
function upload(gl, { cfg, skin, imgs }) {
  const tex = {};
  try {
    for (const [i, name] of cfg.images.entries()) {
      const texture = gl.texture(imgs[i]);
      if (!texture) throw new Error(`无法创建贴图 ${skin}/${name}`);
      tex[name] = texture;
    }
    return { ...cfg, skin, tex };
  } catch (error) {
    dropSkin(gl, { tex });
    throw error;
  }
}

export async function loadSkin(gl, skin) { return upload(gl, await readSkin(normalize(skin))); }
export function dropSkin(gl, cfg) { for (const t of Object.values(cfg.tex)) gl.g.deleteTexture(t); }

export function skinSwitcher(gl, current, apply, onError) {
  const pending = new Map();
  let wanted = current.skin;
  async function request(skin) {
    let next;
    try {
      const data = await readSkin(skin);
      if (wanted !== skin) return;  // 读图期间又选回了原皮肤，跳过整套 GPU 上传
      next = upload(gl, data);
    } catch (error) {
      if (wanted === skin) onError(error);
      return;
    } finally {
      pending.delete(skin);
    }
    const old = current;
    current = next;
    apply(next);
    dropSkin(gl, old);
  }
  return name => {
    wanted = normalize(name);
    if (wanted === current.skin) return Promise.resolve();
    if (!pending.has(wanted)) pending.set(wanted, request(wanted));
    return pending.get(wanted);
  };
}
