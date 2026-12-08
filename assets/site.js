import { SlatePlayer, Stage, paintSkin, loadTexture, loadWings } from './player.js';

const EMOTE_ORDER = ['Hi', 'Ta da!', 'Take The L', 'Breakdance Flare', 'cool sit', 'T-Pose', 'Amongus'];

const url = p => encodeURI(p);
const skin = paintSkin();
const $ = id => document.getElementById(id);

/* ---------------------------------------------------------------- Kleinkram */
const nav = $('nav');
addEventListener('scroll', () => nav.classList.toggle('scrolled', scrollY > 8), { passive: true });

const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -10% 0px' });
document.querySelectorAll('.reveal').forEach(el => io.observe(el));

// Server-Swap: Screenshots durchschalten
(() => {
  const tabs = [...document.querySelectorAll('#swap-tabs button')];
  const imgs = [...document.querySelectorAll('#swap-shots img')];
  if (!tabs.length) return;
  let i = 0, timer;
  const show = n => {
    i = n;
    tabs.forEach((t, k) => t.setAttribute('aria-pressed', String(k === n)));
    imgs.forEach((im, k) => im.classList.toggle('on', k === n));
  };
  const auto = () => { clearInterval(timer); timer = setInterval(() => show((i + 1) % tabs.length), 4200); };
  tabs.forEach((t, k) => t.addEventListener('click', () => { show(k); auto(); }));
  show(0); auto();
})();

// Code einlösen (zurzeit deaktiviert)
(() => {
  const f = $('redeem-form');
  if (!f) return;
  const input = f.querySelector('input');
  input.addEventListener('input', () => {
    const raw = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
    input.value = raw.replace(/(.{4})(?=.)/g, '$1-');
  });
  f.addEventListener('submit', e => { e.preventDefault(); });
})();

/* ---------------------------------------------------------------- 3D */
const capeTex = new Map();
const wingData = new Map();
let CAPES = [], WINGS = [];
const getCape = id => {
  if (!capeTex.has(id)) capeTex.set(id, loadTexture(url(CAPES.find(c => c.id === id).file)));
  return capeTex.get(id);
};
const wearCape = async (player, id) => {
  if (!id) { player.setCape(null); return; }
  const c = CAPES.find(x => x.id === id);
  player.setCape(await getCape(id), c.frames, c.fps);
};
const getWings = id => {
  if (!wingData.has(id)) { const w = WINGS.find(x => x.id === id); wingData.set(id, loadWings(url(w.model), url(w.texture))); }
  return wingData.get(id);
};
const nameOf = (list, id) => (list.find(x => x.id === id) || {}).name || id;

function makeStage(el, opts) {
  const stage = new Stage(el.querySelector('canvas'), opts);
  const player = new SlatePlayer(skin);
  stage.setPlayer(player);
  return { stage, player };
}

const hero = makeStage($('hero-stage'), { yaw: 2.6, autoRotate: 0.35, distance: 92, target: 17 });
const cos = makeStage($('cos-stage'), { yaw: 2.7, autoRotate: 0.18, distance: 104, target: 17 });
const state = { cape: 'aurora', wings: 'seraph' };

async function applyCosmetics() {
  await wearCape(cos.player, state.cape);
  if (state.wings) { const w = await getWings(state.wings); cos.player.setWings(w.model, w.texture); }
  else cos.player.setWings(null);
  $('cos-kind').textContent = state.wings && state.cape ? 'Cape + Wings' : state.wings ? 'Wings' : state.cape ? 'Cape' : 'Ohne Cosmetics';
  $('cos-name').textContent = [state.cape && nameOf(CAPES, state.cape), state.wings && nameOf(WINGS, state.wings)].filter(Boolean).join(' · ') || 'Standard';
  document.querySelectorAll('#cape-tiles .tile').forEach(t => t.setAttribute('aria-pressed', String(t.dataset.id === state.cape)));
  document.querySelectorAll('#wing-tiles .tile').forEach(t => t.setAttribute('aria-pressed', String(t.dataset.id === state.wings)));
}

function tile(item, parent, onClick) {
  const b = document.createElement('button');
  b.className = 'tile'; b.type = 'button'; b.dataset.id = item.id;
  b.innerHTML = `<div class="ph">·</div><span></span><small></small>`;
  b.querySelector('span').textContent = item.name;
  b.querySelector('small').textContent = item.kind || '3D · Flügelschlag';
  b.addEventListener('click', onClick);
  parent.appendChild(b);
  return b;
}

// Vorschaubilder mit eigenem Renderer (Rückansicht)
async function thumbnails() {
  const c = document.createElement('canvas');
  c.width = 240; c.height = 300;
  c.style.cssText = 'position:fixed;left:-9999px;top:0;width:240px;height:300px';
  document.body.appendChild(c);
  const st = new Stage(c, { yaw: Math.PI - 0.5, autoRotate: 0, distance: 74, target: 16.5, interactive: false, animate: false, pitch: 0.12 });
  const p = new SlatePlayer(skin);
  st.setPlayer(p);
  st.resize();
  const shots = {};
  for (const cape of CAPES) {
    await wearCape(p, cape.id); p.setWings(null);
    shots['c:' + cape.id] = st.snapshot(0);
  }
  p.setCape(null);
  st.distance = 84; st.target = 18;
  for (const w of WINGS) {
    const d = await getWings(w.id); p.setWings(d.model, d.texture);
    shots['w:' + w.id] = st.snapshot(0);
  }
  st.renderer.dispose(); c.remove();
  return shots;
}

fetch('assets/cosmetics/cosmetics.json').then(r => r.json()).then(async data => {
  CAPES = data.capes; WINGS = data.wings;
  // Hero: Aurora (animiert) + Seraph
  wearCape(hero.player, 'aurora');
  getWings('seraph').then(w => hero.player.setWings(w.model, w.texture));
  $('hero-caption').textContent = 'Aurora · Seraph — ziehen zum Drehen';

  CAPES.forEach(c => tile(c, $('cape-tiles'), () => { state.cape = state.cape === c.id ? null : c.id; applyCosmetics(); }));
  WINGS.forEach(w => tile(w, $('wing-tiles'), () => { state.wings = state.wings === w.id ? null : w.id; applyCosmetics(); }));
  applyCosmetics();
  const shots = await thumbnails();
  document.querySelectorAll('#cape-tiles .tile').forEach(t => { t.querySelector('.ph').outerHTML = `<img alt="" src="${shots['c:' + t.dataset.id]}">`; });
  document.querySelectorAll('#wing-tiles .tile').forEach(t => { t.querySelector('.ph').outerHTML = `<img alt="" src="${shots['w:' + t.dataset.id]}">`; });
}).catch(e => console.warn('Cosmetics', e));

// Emotes
const emo = makeStage($('emo-stage'), { yaw: 0.45, autoRotate: 0, distance: 100, target: 15 });
fetch('assets/emotes/emotes.json').then(r => r.json()).then(data => {
  const list = $('emote-list');
  const names = EMOTE_ORDER.filter(n => data[n]).concat(Object.keys(data).filter(n => !EMOTE_ORDER.includes(n)));
  const buttons = [];
  const play = name => {
    const e = data[name];
    emo.player.playEmote(e, performance.now());
    $('emo-name').textContent = name;
    $('emo-author').textContent = 'von ' + e.author;
    buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.name === name)));
    current = e;
  };
  let current = null;
  for (const name of names) {
    const e = data[name];
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.name = name;
    const secs = (Math.min(e.length, 110) / 20).toFixed(1).replace('.', ',');
    const loop = e.loop === 'loop' || e.loop === 'return';
    b.innerHTML = `<span></span><small></small><em>${loop ? 'Schleife' : secs + ' s'}</em>`;
    b.querySelector('span').textContent = name;
    b.querySelector('small').textContent = (e.description ? e.description + ' · ' : '') + 'von ' + e.author;
    b.addEventListener('click', () => play(name));
    li.appendChild(b); list.appendChild(li); buttons.push(b);
  }
  play('Hi');
  // Fortschrittsbalken
  const bar = $('emo-progress');
  const tick = () => {
    if (current) {
      const t = (performance.now() - emo.player.emoteStart) / 50;
      const loop = current.loop === 'loop' || current.loop === 'return';
      const len = loop ? (current.end || current.length) : Math.min(current.length, 110) + 18;
      const f = loop ? Math.min(1, t / len) : (t % len) / len;
      bar.style.width = (f * 100).toFixed(1) + '%';
    }
    requestAnimationFrame(tick);
  };
  tick();
}).catch(e => console.warn('Emotes', e));
