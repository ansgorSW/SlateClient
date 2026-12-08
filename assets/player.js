// Slate – Spieler-Renderer für die Website.
// Minecraft-Spielermodell (Classic, 64×64), Capes, 3D-Wings (Block-Modell-JSON wie im Client)
// und Emotes (aus .emotecraft exportiert, siehe assets/emotes.json).
// Intern wird im Minecraft-Modellraum gerechnet (Pixel, Y nach unten, vorne = -Z);
// die Gruppe `mc` dreht das um 180° um X in den three.js-Raum.
import * as THREE from 'three';

const TICK = 20; // Minecraft-Ticks pro Sekunde

/* ---------------------------------------------------------------- Skin */

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** Eigener Slate-Skin (keine Mojang-Assets): dunkler Hoodie, graue Hose, lila Logo. */
export function paintSkin() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const rand = rng(7);
  const px = (x, y, col, jitter = 0.05) => {
    const f = 1 + (rand() * 2 - 1) * jitter;
    const [r, gg, b] = col;
    g.fillStyle = `rgb(${Math.min(255, r * f) | 0},${Math.min(255, gg * f) | 0},${Math.min(255, b * f) | 0})`;
    g.fillRect(x, y, 1, 1);
  };
  const rect = (x, y, w, h, col, j) => { for (let i = 0; i < w; i++) for (let k = 0; k < h; k++) px(x + i, y + k, col, j); };
  // Flächen eines Teils: (u,v,w,h,d) → Seitenflächen zeilenweise färben
  const part = (u, v, w, h, d, rowCol, topCol, botCol) => {
    rect(u + d, v, w, d, topCol);
    rect(u + d + w, v, w, d, botCol);
    for (let row = 0; row < h; row++) {
      const col = rowCol(row);
      rect(u, v + d + row, d * 2 + w * 2, 1, col);
    }
  };
  const skin = [214, 170, 136], skinD = [190, 146, 114];
  const hair = [52, 38, 30], hairL = [70, 52, 40];
  const hood = [38, 40, 46], hoodL = [50, 53, 60], hoodD = [28, 29, 34];
  const pants = [62, 66, 76], shoe = [26, 27, 30], sole = [210, 210, 214];

  // Kopf
  part(0, 0, 8, 8, 8, r => (r < 2 ? hair : skin), hair, skinD);
  rect(0, 8, 8, 5, hair); rect(24, 8, 8, 6, hair); rect(16, 8, 8, 5, hair); // Seiten + Hinterkopf
  rect(0, 13, 2, 1, hair); rect(22, 13, 2, 1, hair);
  rect(8, 8, 8, 2, hair); px(8, 10, hair); px(15, 10, hair); px(9, 10, hairL);
  // Gesicht (Front: x 8..15, y 8..15)
  rect(9, 12, 2, 1, [240, 240, 240], 0); rect(13, 12, 2, 1, [240, 240, 240], 0);
  px(10, 12, [70, 60, 120], 0); px(13, 12, [70, 60, 120], 0);
  rect(9, 11, 2, 1, hairL, 0.02); rect(13, 11, 2, 1, hairL, 0.02);
  rect(11, 14, 2, 1, [160, 110, 90], 0.02);
  px(10, 15, skinD); px(13, 15, skinD);
  // Haare-Lage (Hat, 32..63 × 0..15): nur ein paar Strähnen oben vorne
  for (let i = 0; i < 8; i++) if (rand() > 0.45) px(40 + i, 8, hair);
  rect(40, 0, 8, 8, hair, 0.08);

  // Körper (16,16) w8 h12 d4
  part(16, 16, 8, 12, 4, r => (r === 11 ? hoodD : hood), hoodL, hoodD);
  rect(20, 20, 8, 1, hoodL); // Kragen
  px(22, 21, [190, 190, 196], 0); px(25, 21, [190, 190, 196], 0); px(22, 22, [190, 190, 196], 0); px(25, 22, [190, 190, 196], 0); // Kordeln
  // Logo (Berge) auf der Brust
  const lil = [182, 156, 255], lilD = [132, 102, 230];
  px(23, 25, lil, 0); px(24, 25, lil, 0); px(22, 26, lilD, 0); px(23, 26, lil, 0); px(24, 26, lil, 0); px(25, 26, lilD, 0);
  rect(21, 29, 8, 2, hoodD); // Bund
  rect(17, 21, 3, 1, hoodL); rect(29, 21, 3, 1, hoodL);

  // Arme (rechts 40,16 / links 32,48) w4 h12 d4
  const arm = r => (r < 9 ? hood : r === 9 ? hoodD : skin);
  part(40, 16, 4, 12, 4, arm, hoodL, skinD);
  part(32, 48, 4, 12, 4, arm, hoodL, skinD);
  // Beine (rechts 0,16 / links 16,48)
  const leg = r => (r < 10 ? pants : r === 10 ? shoe : r === 11 ? sole : pants);
  part(0, 16, 4, 12, 4, leg, hoodD, shoe);
  part(16, 48, 4, 12, 4, leg, hoodD, shoe);
  rect(0, 30, 16, 1, shoe); rect(16, 62, 16, 1, shoe);
  rect(0, 31, 16, 1, sole, 0.01); rect(16, 63, 16, 1, sole, 0.01);
  return c;
}

/* ---------------------------------------------------------------- Geometrie */

function nearest(tex) {
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Minecraft-Box mit Standard-UV-Layout. Koordinaten im MC-Modellraum (Pixel). */
function boxGeometry(u, v, w, h, d, x0, y0, z0, inflate, texW, texH) {
  const X0 = x0 - inflate, Y0 = y0 - inflate, Z0 = z0 - inflate;
  const X1 = x0 + w + inflate, Y1 = y0 + h + inflate, Z1 = z0 + d + inflate;
  const cx = (X0 + X1) / 2, cy = (Y0 + Y1) / 2, cz = (Z0 + Z1) / 2;
  // [TL, TR, BR, BL] von außen gesehen + UV-Rechteck (u, v, w, h)
  const faces = [
    [[X0, Y0, Z0], [X1, Y0, Z0], [X1, Y1, Z0], [X0, Y1, Z0], [u + d, v + d, w, h]], // vorne (-Z)
    [[X1, Y0, Z1], [X0, Y0, Z1], [X0, Y1, Z1], [X1, Y1, Z1], [u + 2 * d + w, v + d, w, h]], // hinten
    [[X0, Y0, Z1], [X0, Y0, Z0], [X0, Y1, Z0], [X0, Y1, Z1], [u, v + d, d, h]], // rechts (-X)
    [[X1, Y0, Z0], [X1, Y0, Z1], [X1, Y1, Z1], [X1, Y1, Z0], [u + d + w, v + d, d, h]], // links (+X)
    [[X0, Y0, Z1], [X1, Y0, Z1], [X1, Y0, Z0], [X0, Y0, Z0], [u + d, v, w, d]], // oben
    [[X0, Y1, Z0], [X1, Y1, Z0], [X1, Y1, Z1], [X0, Y1, Z1], [u + d + w, v, w, d]], // unten
  ];
  const pos = [], uv = [], nor = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), out = new THREE.Vector3();
  for (const [TL, TR, BR, BL, [fu, fv, fw, fh]] of faces) {
    const u0 = fu / texW, u1 = (fu + fw) / texW, v0 = 1 - fv / texH, v1 = 1 - (fv + fh) / texH;
    const corners = [[TL, u0, v0], [TR, u1, v0], [BR, u1, v1], [BL, u0, v1]];
    let tris = [[0, 3, 2], [0, 2, 1]];
    a.fromArray(TL); b.fromArray(BL); c.fromArray(BR);
    n.subVectors(b, a).cross(c.clone().sub(a)).normalize();
    out.set((TL[0] + BR[0]) / 2 - cx, (TL[1] + BR[1]) / 2 - cy, (TL[2] + BR[2]) / 2 - cz);
    if (n.dot(out) < 0) { tris = [[0, 2, 3], [0, 1, 2]]; n.negate(); }
    for (const t of tris) for (const i of t) {
      const [p, uu, vv] = corners[i];
      pos.push(...p); uv.push(uu, vv); nor.push(n.x, n.y, n.z);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return geo;
}

/* ---------------------------------------------------------------- Wings (Port von SlateWingModel) */

function rotVec([x, y, z], axis, deg) {
  const r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  if (axis === 'x') return [x, y * c - z * s, y * s + z * c];
  if (axis === 'z') return [x * c - y * s, x * s + y * c, z];
  return [x * c + z * s, y, -x * s + z * c];
}

export function parseWingModel(json) {
  const [texW, texH] = json.texture_size || [16, 16];
  const quads = [];
  let minX = Infinity, maxX = -Infinity;
  for (const el of json.elements || []) {
    minX = Math.min(minX, el.from[0], el.to[0]);
    maxX = Math.max(maxX, el.from[0], el.to[0]);
  }
  const mirrorPair = Number.isFinite(minX) ? !(minX < 8) || !(maxX > 8) : true;
  for (const el of json.elements || []) {
    const [x0, y0, z0] = el.from, [x1, y1, z1] = el.to;
    for (const [side, face] of Object.entries(el.faces || {})) {
      if (!face || !face.uv) continue;
      const [u0, v0, u1, v1] = face.uv.map((n, i) => n / (i % 2 ? texH : texW));
      let pts;
      switch (side) {
        case 'north': pts = [[x1, y1, z0], [x1, y0, z0], [x0, y0, z0], [x0, y1, z0]]; break;
        case 'south': pts = [[x0, y1, z1], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1]]; break;
        case 'west': pts = [[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]]; break;
        case 'east': pts = [[x1, y1, z1], [x1, y0, z1], [x1, y0, z0], [x1, y1, z0]]; break;
        case 'up': pts = [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]]; break;
        default: pts = [[x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1]];
      }
      const tex = [[u0, v0], [u0, v1], [u1, v1], [u1, v0]];
      if (Math.abs(z1 - z0) < 1e-4 && (side === 'north' || side === 'south')) {
        const off = side === 'north' ? -0.08 : 0.08;
        pts = pts.map(([x, y, z]) => [x, y, z + off]);
      }
      const rot = el.rotation;
      if (rot) {
        const o = rot.origin || [0, 0, 0];
        const apply = (axis, deg) => {
          pts = pts.map(p => {
            const t = rotVec([p[0] - o[0], p[1] - o[1], p[2] - o[2]], axis, deg);
            return [t[0] + o[0], t[1] + o[1], t[2] + o[2]];
          });
        };
        if (Number.isFinite(rot.angle)) apply((rot.axis || 'y').toLowerCase(), rot.angle);
        else for (const ax of ['x', 'y', 'z']) if (rot[ax]) apply(ax, rot[ax]);
      }
      quads.push({ pts: pts.map(([x, y, z]) => [x - 8, y - 8, z - 8]), tex });
    }
  }
  let minZ = Infinity;
  for (const q of quads) for (const p of q.pts) minZ = Math.min(minZ, p[2]);
  return { quads, mirrorPair, backOffset: Math.max(0, 2.5 - (Number.isFinite(minZ) ? minZ : 0)) };
}

function wingGeometry(model, mirrorX) {
  const pos = [], uv = [];
  for (const q of model.quads) {
    const p = q.pts.map(([x, y, z]) => [mirrorX ? -x : x, y, z]);
    for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...p[i]); uv.push(q.tex[i][0], 1 - q.tex[i][1]); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

/* ---------------------------------------------------------------- Emotes */

const EASE = (() => {
  const inF = {
    SINE: t => 1 - Math.cos(t * Math.PI / 2),
    QUAD: t => t * t,
    CUBIC: t => t * t * t,
    QUART: t => t ** 4,
    QUINT: t => t ** 5,
    EXPO: t => (t === 0 ? 0 : 2 ** (10 * t - 10)),
    CIRC: t => 1 - Math.sqrt(1 - t * t),
    BACK: t => 2.70158 * t ** 3 - 1.70158 * t * t,
    ELASTIC: t => (t === 0 || t === 1 ? t : -(2 ** (10 * t - 10)) * Math.sin((t * 10 - 10.75) * (2 * Math.PI / 3))),
    BOUNCE: t => 1 - bounceOut(1 - t),
  };
  function bounceOut(t) {
    const n = 7.5625, d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
    return n * (t -= 2.625 / d) * t + 0.984375;
  }
  return name => {
    if (!name || name === 'LINEAR') return t => t;
    if (name === 'CONSTANT' || name === 'STEP') return () => 0;
    const m = /^EASE_(IN_OUT|IN|OUT)_(\w+)$/.exec(name);
    const f = m && inF[m[2]];
    if (!f) return t => t;
    if (m[1] === 'IN') return f;
    if (m[1] === 'OUT') return t => 1 - f(1 - t);
    return t => (t < 0.5 ? f(t * 2) / 2 : 1 - f((1 - t) * 2) / 2);
  };
})();

function sample(frames, t) {
  if (!frames || frames.length === 0) return 0;
  let acc = 0;
  for (const [len, a, b, ease] of frames) {
    if (t <= acc + len) {
      const f = len <= 0 ? 1 : (t - acc) / len;
      return a + (b - a) * EASE(ease)(Math.min(1, Math.max(0, f)));
    }
    acc += len;
  }
  return frames[frames.length - 1][2];
}

/** Effektiven Tick für eine Emote berechnen (Schleifen, lange Posen kürzen). */
function emoteTick(emote, ticks) {
  const MAX = 110;
  const loop = emote.loop === 'loop' || emote.loop === 'return';
  if (loop) {
    const begin = emote.loop === 'return' ? (emote.begin || 0) : 0;
    const end = emote.end || emote.length;
    if (ticks <= end) return { t: ticks, w: Math.min(1, ticks / 4) };
    return { t: begin + ((ticks - end) % Math.max(1, end - begin)), w: 1 };
  }
  const len = Math.min(emote.length, MAX);
  const cycle = len + 18;
  const t = ticks % cycle;
  let w = 1;
  if (emote.length > MAX) w = t > len - 12 ? Math.max(0, (len - t) / 12) : Math.min(1, t / 4);
  if (t > len) w = 0;
  return { t: Math.min(t, len), w };
}

/* ---------------------------------------------------------------- Spieler */

export class SlatePlayer {
  constructor(skinCanvas) {
    this.skinTex = nearest(new THREE.CanvasTexture(skinCanvas));
    this.base = new THREE.MeshLambertMaterial({ map: this.skinTex });
    this.over = new THREE.MeshLambertMaterial({ map: this.skinTex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide });
    this.root = new THREE.Group();
    this.mc = new THREE.Group();
    this.mc.rotation.x = Math.PI;
    this.mc.position.y = 24;
    this.root.add(this.mc);

    const group = (x, y, z, parent) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.order = 'ZYX'; parent.add(g); return g; };
    const mesh = (geo, mat, parent) => { const m = new THREE.Mesh(geo, mat); parent.add(m); return m; };
    const box = (u, v, w, h, d, x, y, z, inf, parent, mat) => mesh(boxGeometry(u, v, w, h, d, x, y, z, inf, 64, 64), mat, parent);

    // "body" = ganzer Spieler (Drehpunkt in Hüfthöhe)
    this.body = group(0, 12, 0, this.mc);
    const inner = group(0, -12, 0, this.body);
    this.torso = group(0, 0, 0, inner);
    box(16, 16, 8, 12, 4, -4, 0, -2, 0, this.torso, this.base);
    box(16, 32, 8, 12, 4, -4, 0, -2, 0.25, this.torso, this.over);
    this.head = group(0, 0, 0, this.torso);
    box(0, 0, 8, 8, 8, -4, -8, -4, 0, this.head, this.base);
    box(32, 0, 8, 8, 8, -4, -8, -4, 0.5, this.head, this.over);
    this.rightArm = group(-5, 2, 0, this.torso);
    box(40, 16, 4, 12, 4, -3, -2, -2, 0, this.rightArm, this.base);
    box(40, 32, 4, 12, 4, -3, -2, -2, 0.25, this.rightArm, this.over);
    this.leftArm = group(5, 2, 0, this.torso);
    box(32, 48, 4, 12, 4, -1, -2, -2, 0, this.leftArm, this.base);
    box(48, 48, 4, 12, 4, -1, -2, -2, 0.25, this.leftArm, this.over);
    this.rightLeg = group(-1.9, 12, 0, inner);
    box(0, 16, 4, 12, 4, -2, 0, -2, 0, this.rightLeg, this.base);
    box(0, 32, 4, 12, 4, -2, 0, -2, 0.25, this.rightLeg, this.over);
    this.leftLeg = group(1.9, 12, 0, inner);
    box(16, 48, 4, 12, 4, -2, 0, -2, 0, this.leftLeg, this.base);
    box(0, 48, 4, 12, 4, -2, 0, -2, 0.25, this.leftLeg, this.over);

    this.bones = { body: this.body, torso: this.torso, head: this.head, right_arm: this.rightArm, left_arm: this.leftArm, right_leg: this.rightLeg, left_leg: this.leftLeg };
    this.rest = {};
    for (const [k, g] of Object.entries(this.bones)) this.rest[k] = g.position.clone();

    this.capePivot = group(0, 0, 2, this.torso);
    this.capeMesh = null;
    this.wingRoot = new THREE.Group();
    this.torso.add(this.wingRoot);
    this.wingSides = [];
    this.emote = null;
    this.emoteStart = 0;
  }

  /** texture: Cape-Textur; frames/fps für animierte Capes (Bilder untereinander). */
  setCape(texture, frames = 1, fps = 0) {
    if (this.capeMesh) { this.capePivot.remove(this.capeMesh); this.capeMesh.geometry.dispose(); this.capeMesh = null; }
    this.capeAnim = null;
    if (!texture) return;
    if (frames > 1) {
      texture = texture.clone();
      texture.repeat.set(1, 1 / frames);
      texture.needsUpdate = true;
      this.capeAnim = { texture, frames, fps: fps || 8 };
    }
    // 64×32-Layout (HD-Capes werden gleichmäßig skaliert): Box 10×16×1 bei (0,0)
    const geo = boxGeometry(0, 0, 10, 16, 1, -5, 0, -1, 0, 64, 32);
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: texture, transparent: true, alphaTest: 0.1 }));
    m.rotation.y = Math.PI; // Außenseite (1,1)-(11,17) zeigt nach hinten
    this.capeMesh = m;
    this.capePivot.add(m);
  }

  setWings(model, texture) {
    for (const s of this.wingSides) { this.wingRoot.remove(s.obj); s.obj.geometry.dispose(); }
    this.wingSides = [];
    this.wingModel = model;
    if (!model) return;
    const mat = new THREE.MeshLambertMaterial({ map: texture, transparent: true, alphaTest: 0.1, side: THREE.DoubleSide });
    const sides = model.mirrorPair ? [1, -1] : [0];
    for (const side of sides) {
      const obj = new THREE.Mesh(wingGeometry(model, side < 0), mat);
      obj.matrixAutoUpdate = false;
      this.wingRoot.add(obj);
      this.wingSides.push({ side, obj });
    }
  }

  playEmote(emote, now) { this.emote = emote; this.emoteStart = now; }

  update(now) {
    const sec = now / 1000;
    for (const [k, g] of Object.entries(this.bones)) { g.position.copy(this.rest[k]); g.rotation.set(0, 0, 0); }
    // Ruhepose (wie Vanilla: leichtes Atmen der Arme)
    const tk = sec * TICK;
    this.rightArm.rotation.z = Math.cos(tk * 0.09) * 0.05 + 0.05;
    this.leftArm.rotation.z = -(Math.cos(tk * 0.09) * 0.05 + 0.05);
    this.rightArm.rotation.x = Math.sin(tk * 0.067) * 0.05;
    this.leftArm.rotation.x = -Math.sin(tk * 0.067) * 0.05;

    let lean = 0;
    if (this.emote) {
      const { t, w } = emoteTick(this.emote, (now - this.emoteStart) / 1000 * TICK);
      for (const [name, b] of Object.entries(this.emote.bones)) {
        const g = this.bones[name];
        if (!g) continue;
        const rx = sample(b.rot.x, t), ry = sample(b.rot.y, t), rz = sample(b.rot.z, t);
        g.rotation.x = g.rotation.x * (1 - w) + rx * w;
        g.rotation.y = g.rotation.y * (1 - w) + ry * w;
        g.rotation.z = g.rotation.z * (1 - w) + rz * w;
        g.position.x += sample(b.pos.x, t) * w;
        g.position.y -= sample(b.pos.y, t) * w;
        g.position.z += sample(b.pos.z, t) * w;
      }
      lean = this.torso.rotation.x + this.body.rotation.x;
    }
    // Cape schwingt leicht und folgt dem Oberkörper
    this.capePivot.rotation.x = 0.12 + Math.sin(sec * 1.3) * 0.035 + Math.max(0, -lean) * 0.6;

    if (this.capeAnim) {
      const { texture, frames, fps } = this.capeAnim;
      const f = Math.floor(sec * fps) % frames;
      texture.offset.y = 1 - (f + 1) / frames; // Bild f von oben
    }

    // Wings wie im Client: scale(1,-1,-1) · rotY 180 · translate z · pro Seite …
    // Flügelschlag: leichtes Öffnen/Schließen (Y) plus Heben (Z).
    if (this.wingModel) {
      const beat = Math.sin(sec * 2.6);
      const flap = Math.sin(sec * 1.7) * 8;
      const deg = THREE.MathUtils.degToRad;
      const base = new THREE.Matrix4().makeScale(1, -1, -1)
        .multiply(new THREE.Matrix4().makeRotationY(Math.PI))
        .multiply(new THREE.Matrix4().makeTranslation(0, 0, this.wingModel.backOffset));
      for (const { side, obj } of this.wingSides) {
        const m = base.clone();
        if (side !== 0) {
          m.multiply(new THREE.Matrix4().makeTranslation(side * 0.8, 0, 0))
            .multiply(new THREE.Matrix4().makeRotationY(deg(side * (-14 + beat * 16))))
            .multiply(new THREE.Matrix4().makeRotationZ(deg(side * (3 + flap * 0.45 + beat * 4))))
            .multiply(new THREE.Matrix4().makeRotationX(deg(-5)));
        }
        obj.matrix.copy(m);
        obj.matrixWorldNeedsUpdate = true;
      }
    }
  }
}

/* ---------------------------------------------------------------- Laden */

const texLoader = new THREE.TextureLoader();
export const loadTexture = url => new Promise((ok, fail) => texLoader.load(url, t => ok(nearest(t)), undefined, fail));

export async function loadWings(jsonUrl, pngUrl) {
  const [json, tex] = await Promise.all([fetch(jsonUrl).then(r => r.json()), loadTexture(pngUrl)]);
  return { model: parseWingModel(json), texture: tex };
}

/* ---------------------------------------------------------------- Bühne */

/** Kleine Bühne: Renderer, Licht, weicher Bodenschatten, Drehen per Ziehen. */
export class Stage {
  constructor(canvas, { yaw = 0.5, autoRotate = 0.25, distance = 62, target = 16, fov = 30, interactive = true, animate = true, pitch = 0.08 } = {}) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(fov, 1, 1, 500);
    this.distance = distance; this.target = target; this.pitch = pitch;
    this.yaw = yaw; this.autoRotate = autoRotate; this.dragging = false;

    this.scene.add(new THREE.HemisphereLight(0xf2f0ff, 0x2a2730, 2.1));
    const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(30, 60, 50); this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xb9a4ff, 1.1); rim.position.set(-40, 30, -60); this.scene.add(rim);

    // Bodenschatten
    const sc = document.createElement('canvas'); sc.width = sc.height = 128;
    const sg = sc.getContext('2d');
    const grd = sg.createRadialGradient(64, 64, 4, 64, 64, 62);
    grd.addColorStop(0, 'rgba(0,0,0,0.55)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
    sg.fillStyle = grd; sg.fillRect(0, 0, 128, 128);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.05;
    this.scene.add(shadow);

    this.player = null;
    this.visible = true;
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas);
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; }).observe(canvas);
    if (interactive) this.bindDrag();
    this.last = performance.now();
    this.loop = this.loop.bind(this);
    if (animate) requestAnimationFrame(this.loop);
  }

  /** Einzelbild als data-URL (für Vorschaubilder). */
  snapshot(now = 0, type = 'image/webp') { this.render(now); return this.canvas.toDataURL(type, 0.9); }

  setPlayer(p) { if (this.player) this.scene.remove(this.player.root); this.player = p; this.scene.add(p.root); }

  bindDrag() {
    const c = this.canvas;
    let lx = 0, ly = 0;
    c.style.touchAction = 'pan-y';
    c.addEventListener('pointerdown', e => { this.dragging = true; lx = e.clientX; ly = e.clientY; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', e => {
      if (!this.dragging) return;
      this.yaw -= (e.clientX - lx) * 0.01;
      this.pitch = Math.max(-0.35, Math.min(0.6, this.pitch + (e.clientY - ly) * 0.005));
      lx = e.clientX; ly = e.clientY;
    });
    const up = () => { this.dragging = false; };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  }

  resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render(now) {
    if (this.player) this.player.update(now);
    const d = this.distance * Math.max(1, Math.min(1.7, 0.7 / this.camera.aspect));
    this.camera.position.set(Math.sin(this.yaw) * Math.cos(this.pitch) * d, this.target + Math.sin(this.pitch) * d, Math.cos(this.yaw) * Math.cos(this.pitch) * d);
    this.camera.lookAt(0, this.target, 0);
    this.renderer.render(this.scene, this.camera);
  }

  loop(now) {
    const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    if (!this.dragging) this.yaw += this.autoRotate * dt;
    if (this.visible) this.render(now);
    requestAnimationFrame(this.loop);
  }
}
