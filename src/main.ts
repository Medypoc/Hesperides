/** Точка входа: связывает симуляцию, отображение, ввод и платформу. */
import RAPIER from '@dimforge/rapier3d-compat';
import './style.css';
import { Game, DT } from './sim/game';
import { loadGame, newGame, newTrial } from './sim/state';
import { Podium } from './render/podium';
import { View } from './render/view';
import { MODES, Quality, probe, type Mode } from './render/quality';
import { Input, type Action } from './input/input';
import { Sound } from './platform/audio';
import { DIALS, type Dial } from './platform/music';
import * as storage from './platform/storage';
import { Hud, Toasts } from './ui/hud';
import { Screens } from './ui/screens';
import { Console } from './ui/console';
import { PadNav } from './ui/padnav';
import { loadPortraits } from './ui/paint';
import { idle } from './sim/vehicle';
import { rule } from './sim/rules';
import { CFG, famOf } from './sim/data';
import { LANDS, type Gate } from './sim/lands';

const say = (t: string) => { const e = document.getElementById('loadline'); if (e) e.textContent = t; };
const breathe = () => new Promise((r) => setTimeout(r, 20));

async function boot() {
  const canvas = document.getElementById('view') as HTMLCanvasElement, hudEl = document.getElementById('hud')!;
  await RAPIER.init(); say('Прокладываем дороги…'); await breathe();
  const trial = storage.pref('coast') === 'new'; storage.slot(trial); const kept0 = loadGame(await storage.load()), mine = kept0 && (kept0.coast === 'new') === trial ? kept0 : null, state = mine ?? (trial ? newTrial(1921) : { ...newGame(1921), intro: 0 }), g = new Game(RAPIER, state);
  if (trial && !mine) g.fog.all();
  say('Высаживаем лес…'); await breathe();
  loadPortraits();
  const card = probe(), mark = card.soft ? 's' : 'g', kept = storage.pref('gfxAuto') ?? '', asked = storage.pref('gfx') as Mode | null;
  const quality = new Quality(asked && asked in MODES ? asked : 'auto', card.soft, kept[0] === mark && kept.length === 2 ? +kept[1]! : null, (i) => storage.pref('gfxAuto', mark + i));
  let view: View;
  try { view = new View(canvas, g, quality); } catch (e) { say('Не удалось включить WebGL. Проверьте, что в браузере работает аппаратное ускорение.'); throw e; }
  const podium = new Podium(); podium.soft = card.soft; const sound = new Sound(), toasts = new Toasts(), hud = new Hud(g, view); let savedOk = true, stopped = false;
  // В 0.27 у музыки были четыре ступени: переводим их в проценты.
  for (const d of Object.keys(DIALS) as Dial[]) { const kept = storage.pref(`vol.${d}`) ?? (d === 'music' ? { off: '0', low: '55', mid: '80', high: '100' }[storage.pref('music') ?? ''] : null); if (kept && isFinite(+kept)) sound.tune(d, +kept); }
  const save = () => { if (!stopped) void storage.save(g.snapshot()).then((ok) => { savedOk = ok; }); };
  const screens = new Screens(g, hud, {
    play: () => { sound.start(); reel(false); screens.close(); hudEl.hidden = false; canvas.focus(); view.faceCar(); grab(); },
    fresh: () => { stopped = true; void storage.save({ ...(trial ? newTrial(1921) : { ...newGame(1921), intro: 0 }), rules: g.state.rules }).then(() => location.reload()); },
    /** Другая карта первого региона: нынешнюю игру сохраняем, у той своё сохранение. */ swap: () => { void storage.save(g.snapshot()).then(() => { stopped = true; storage.pref('coast', trial ? 'old' : 'new'); location.reload(); }); },
    sound: (n) => sound.ui(n), mute: () => sound.toggle(), muted: () => sound.muted, savedOk: () => savedOk, podium, soft: card.soft,
    mellow: (on?: boolean) => { if (on !== undefined) { view.mellow(on); storage.pref('soft', on ? '1' : '0'); } return storage.pref('soft') !== '0'; },
    tune: (d: Dial, v?: number) => { const n = sound.tune(d, v); if (v !== undefined) storage.pref(`vol.${d}`, `${n}`); return n; },
    gfx: (m?: Mode) => { if (m) { quality.set(m); storage.pref('gfx', m); } return { mode: quality.mode, fps: quality.fps }; },
  });
  /** Команда консоли выполнена: город показывает новые числа, а уехавшим из города и в другую локацию консоль больше не нужна. Переезд начинаем сразу: кадр, увидев `leaving`, до событий не дойдёт. */
  const term = new Console(g, () => { if (screens.open === 'town') { if (g.mode === 'town') screens.show('town'); else { screens.close(); term.hide(); } } sound.ui('coin'); if (g.leaving) { term.hide(); tunnel(); } });
  /** Заставка в меню. Картинку вместо неё показываем там, где живая сцена шла бы рывками. */
  let slow = 0, seen = 0, still0 = card.soft || matchMedia('(prefers-reduced-motion: reduce)').matches; const reel = (on: boolean) => { let ok = false; try { ok = view.film(on && !still0); } catch (e) { console.warn(e); still0 = true; } document.body.classList.toggle('reel', ok && seen > 0.2); if (!ok) seen = slow = 0; return ok; };
  const film = (dt: number) => { if (!reel(true)) return; view.render(1, dt); seen += dt; /* Две секунды подряд медленнее 25 кадров: дальше только картинка. */ if (seen > 3) { slow = dt > 0.04 ? slow + dt : Math.max(0, slow - dt * 2); if (slow > 2) { still0 = true; reel(false); } } };
  const grab = () => { if (view.chase && !input.pad && !term.open && !screens.open && g.mode === 'drive') input.lock(); };
  /** Когда Esc закрыл экран и когда снятый захват открыл паузу. */ let shut = -1e4, paused = -1e4;
  const act = (a: Action) => {
    if (term.open) { if (a === 'console' || a === 'menu') { if (a === 'menu') shut = performance.now(); term.hide(); } return; }
    if (a === 'console') { if (veil || g.leaving || halted || (screens.open && screens.open !== 'town')) return; input.clear(); term.show(); return; }
    if (a.startsWith('opt') && screens.open) return screens.key(+a[3]! - 1);
    if (a === 'interact' && screens.open === 'loot') return screens.key(0);
    if (a === 'mute') { toasts.add(sound.toggle() ? 'Звук выключен' : 'Звук включён'); return; }
    if (screens.open === 'title') return;
    // Один Esc делает одно дело: закрыл экран или открыл паузу, но не то и другое сразу.
    if (a === 'menu') { if (performance.now() - paused < 300) return; if (screens.open) shut = performance.now(); return screens.escape(); }
    if (a === 'map') { if (screens.open === 'map') screens.escape(); else if (!screens.open) screens.show('map'); return; }
    if (a === 'skills') { if (screens.open === 'skills') screens.escape(); else if (!screens.open || screens.open === 'town') screens.show('skills'); return; }
    if (a === 'journal') { if (screens.open === 'journal') screens.escape(); else if (!screens.open || screens.open === 'town') screens.show('journal'); return; }
    if (a === 'trunk') { if (screens.open === 'trunk') screens.escape(); else if (!screens.open) { g.prologue.seen('trunk'); screens.show('trunk'); } return; }
    if (screens.open) return;
    if (a === 'lights') g.weather.toggle(); else if (a === 'bribe') g.collectors.bribe(); else if (a === 'interact') g.interact(); else if (a === 'repair') g.fieldRepair(); else if (a === 'reload') g.swapNow(); else if (a === 'view') { view.chase = !view.chase; view.faceCar(); storage.pref('cam', view.chase ? 'chase' : 'top'); if (view.chase) grab(); else input.unlock(); }
  };
  const input = new Input(canvas, act, () => { if (term.open || screens.open || g.mode !== 'drive' || performance.now() - shut < 1500) return; paused = performance.now(); screens.show('menu'); }, () => grab());
  const pad = input.gp, nav = new PadNav(pad, screens, g, (a) => podium.spin(a)); let hold = 0, face: string | null = 'title';
  input.flip = () => { nav.rest(); screens.flip(); };
  addEventListener('gamepadconnected', () => { if (!input.pad) toasts.add('Геймпад подключён. Нажмите на нём любую кнопку', 'good'); });
  addEventListener('gamepaddisconnected', () => { if (!input.pad || pad.poll() || pad.live) return; input.drop(); toasts.add('Геймпад отключён', 'bad'); if (!screens.open && g.mode === 'drive') screens.show('menu'); });
  /** Экран открылся или закрылся: зажатые кнопки остаются прежнему экрану. */
  const turnover = () => { if (screens.open === face) return; face = screens.open; pad.swallow(); hold = press = 0; };
  /** Камера с геймпада ходит по кругу: ближе, дальше, сверху. */
  const orbit = () => { if (view.chase && view.zoom < 90) { view.zoom = 110; return; } act('view'); view.zoom = 64; };
  /** Захват врага правым стиком: камера и орудие держатся на нём, пока он жив и рядом. */
  let press = 0, flick = false; const grip = () => { const had = !!g.sight.lock, on = g.sight.toggle(view.chase ? view.camYaw : Math.atan2(g.aim.x - g.player.pos.x, g.aim.z - g.player.pos.z)); flick = true; if (had || on) sound.ui('click'); };
  /** Без захвата камера только слегка доводит прицел до врага рядом с ним: пока игрок стреляет или сам ведёт прицел. */
  const guide = (dt: number, look: { yaw: number; pitch: number }) => {
    const L = g.sight.point, P = CFG.lock.pull; if (L) { view.follow(L, dt, 7); return true; } const fire = pad.held('RB') || pad.held('LB'), moved = !!(look.yaw || look.pitch); if (!fire && !moved) return false;
    const m = g.sight.near(view.camYaw, P.cone); if (m) view.follow(m.seg ? m.v.toWorld(m.seg.at) : m.v.pos, dt, (fire ? P.fire : P.look) * (1 - 0.7 * Math.hypot(pad.right.x, pad.right.y)), fire); return false;
  };
  /** Кнопки геймпада в дороге. Газ, руль и огонь читает Input. */
  const padDrive = (dt: number) => {
    if (pad.hit('X')) act(g.busy ? 'interact' : 'reload'); else if (pad.hit('Y')) act('repair'); else if (pad.hit('View')) act('map'); else if (pad.hit('Menu')) act('menu'); else if (pad.hit('Up')) act('lights'); else if (pad.hit('Right')) act('trunk'); else if (pad.hit('Left')) act('journal'); else if (pad.hit('Down')) act('skills');
    // Правый стик: нажал и отпустил, враг в захвате. Держишь, камера ходит по кругу.
    if (pad.held('R3')) { const was = press; press += dt; if (was < 0.5 && press >= 0.5) orbit(); } else { if (press > 0 && press < 0.5) grip(); press = 0; }
    if (g.sight.lock) { const x = pad.right.x; if (Math.abs(x) > 0.7 && !flick) { flick = true; g.sight.next(-Math.sign(x)); } else if (Math.abs(x) < 0.3) flick = false; }
    // Подкуп стоит денег, поэтому кнопку надо подержать.
    const was = hold; hold = pad.held('X') ? hold + dt : 0; if (was < 0.6 && hold >= 0.6) act('bribe');
  };
  /** Прицел на враге: камера с геймпада поворачивается медленнее, чтобы его не проскочить. */
  const sticky = () => (g.hostiles().some((n) => { const q = view.project(n.v.pos); return q.on && Math.hypot(q.x - innerWidth / 2, q.y - innerHeight / 2) < innerHeight * 0.07; }) ? 0.5 : 1);
  view.thunder = (far) => sound.thunder(far); view.mellow(storage.pref('soft') !== '0'); view.chase = storage.pref('cam') !== 'top'; canvas.addEventListener('pointerdown', grab);
  addEventListener('resize', () => view.resize()); addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { sound.sleep(document.hidden); if (document.hidden) { save(); if (!screens.open && g.mode === 'drive') screens.show('menu'); } });

  /** Тоннель: пока соседняя локация строится, экран закрыт. */
  const FADE = 450; let veil = false;
  const tunnel = () => {
    const t = g.leaving; if (!t) return; if (g.dark) { blast(t, g.dark); return; } input.clear(); hudEl.hidden = true; const dark = document.getElementById('dark')!; dark.innerHTML = `<b>${t.name}</b><span>${LANDS[t.to].name}</span>`; dark.hidden = false; dark.style.opacity = '0'; veil = true; void dark.offsetWidth; dark.style.opacity = '1';
    // Сначала экран темнеет, потом строится земля: сборка занимает кадр надолго, и затемнение не должно застыть на середине.
    setTimeout(() => { try { g.cross(t); view.move(); hud.unfold(); view.render(1, 0); } catch (e) { dark.style.opacity = ''; crash(e); return; } dark.style.opacity = '0'; setTimeout(() => { dark.hidden = true; dark.style.opacity = ''; veil = false; last = performance.now(); acc = 0; hudEl.hidden = false; }, FADE); }, FADE + 60);
  };
  /** Взрыв в тоннеле: экран гаснет сразу, в темноте по одной появляются надписи, потом медленно проступает другая сторона. */
  const blast = (t: Gate, words: string[]) => {
    const STEP = 1700, WAKE = 2200, dark = document.getElementById('dark')!; input.clear(); hudEl.hidden = true; veil = true; sound.play({ type: 'boom', pos: g.player.pos, size: 2.4 }, g.player.pos); sound.hush(true);
    dark.innerHTML = words.map(() => '<i></i>').join(''); dark.classList.add('blast'); dark.style.transition = 'none'; dark.style.opacity = '1'; dark.hidden = false;
    const lines = [...dark.querySelectorAll('i')]; lines.forEach((l, i) => { l.textContent = words[i]!; setTimeout(() => l.classList.add('on'), 900 + i * STEP); });
    const done = () => { dark.classList.remove('blast'); dark.style.opacity = ''; dark.style.transition = ''; };
    setTimeout(() => {
      try { g.cross(t); view.move(); hud.unfold(); view.render(1, 0); } catch (e) { done(); crash(e); return; }
      sound.hush(false); void dark.offsetWidth; dark.style.transition = `opacity ${WAKE}ms ease-in`; dark.style.opacity = '0';
      setTimeout(() => { dark.hidden = true; done(); veil = false; last = performance.now(); acc = 0; hudEl.hidden = false; }, WAKE);
    }, 900 + words.length * STEP);
  };
  let last = performance.now(), acc = 0, controls = idle(), halted = false, was = false, left = false, still = 0;
  /** Ошибка в кадре: вместо застывшей картинки говорим, что случилось, и предлагаем вернуться к последнему сохранению. */
  /** Срыв с обрыва: экран на миг гаснет, пока лебёдка тянет машину. */
  const blink = () => { const dark = document.getElementById('dark')!; dark.textContent = ''; dark.hidden = false; dark.style.transition = 'none'; dark.style.opacity = '1'; void dark.offsetWidth; dark.style.transition = ''; dark.style.opacity = '0'; setTimeout(() => { if (veil) return; dark.hidden = true; dark.style.opacity = ''; }, FADE + 40); };
  const crash = (e: unknown) => {
    halted = stopped = true; input.halt(); console.error(e); const dark = document.getElementById('dark')!, why = e instanceof Error ? `${e.message} ${(e.stack ?? '').split('\n').slice(1, 4).join(' ').replace(/\s+/g, ' ')}` : String(e);
    dark.innerHTML = '<b>Игра остановилась из-за ошибки</b><span>Последнее сохранение цело, оно сделано не больше 15 секунд назад.</span><button class="btn main">Продолжить с сохранения</button><small></small>'; dark.querySelector('small')!.textContent = `Если это повторится, пришлите эту строку: ${why.slice(0, 260)}`; dark.querySelector('button')!.onclick = () => location.reload(); dark.hidden = false;
  };
  const frame = (now: number) => {
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now;
    try { advance(dt); } catch (e) { crash(e); }
    if (!halted) requestAnimationFrame(frame);
  };
  function advance(dt: number) {
    const fresh = input.poll(); if (g.leaving || veil) { pad.swallow(); return; }
    turnover(); if (term.open) pad.swallow(); else if (input.pad) { if (pad.any) sound.wake(); if (fresh && screens.open) pad.swallow(); if (screens.open) nav.step(dt); else if (g.mode === 'drive') padDrive(dt); if (!screens.open) nav.rest(); turnover(); }
    view.zoom = Math.min(125, Math.max(42, view.zoom + input.wheel * 6)); input.wheel = 0;
    const running = !term.open && !screens.open && g.mode === 'drive', look = input.turn(dt); if (running && !was) { grab(); if (left) view.faceCar(); left = false; } if (!running && was) { input.unlock(); quality.rest(); still = 0; } if (g.mode === 'town') { left = true; view.shake = 0; } was = running; if (!input.pad) g.sight.lock = null; if (running && view.chase) { const k = input.pad && (look.yaw || look.pitch) ? sticky() : 1; if (!(input.pad && guide(dt, look))) view.turn(look.yaw * k, look.pitch * k); }
    controls = running ? input.read((x, y) => (view.chase ? view.aim(0, 0) : view.aim(x, y))) : { ...idle(), aim: g.aim };
    if (running) { controls.eye = view.eye(); quality.frame(dt); const pace = rule(g.state, 'speed'), most = Math.ceil(6 * Math.max(1, pace)); acc += dt * pace; let n = 0; while (acc >= DT && n++ < most && g.mode === 'drive') { g.step(controls); acc -= DT; } if (n >= most) acc = 0; }
    for (const e of g.drain()) {
      sound.play(e, g.player.pos);
      switch (e.type) {
        case 'toast': toasts.add(e.text, e.tone); break;
        case 'hit': hud.pop(e); view.dent(e); view.fx.burst(e.pos, e.crit ? 14 : e.weak ? 4 : 7, e.crit ? 0xffe08a : e.weak ? 0xcfe0e0 : 0xffc65c, e.crit ? 9 : 6, 0.22, 0.35); if (e.own) view.shake = Math.min(1.3, view.shake + e.dmg * 0.035); break;
        case 'shot': {
          e.pos = { x: e.pos.x - e.dir.x * 0.4, y: e.pos.y - 0.12, z: e.pos.z - e.dir.z * 0.4 }; // Орудия нарисованы мельче, чем считает стрельба: вспышка стоит у среза ствола.
          const big = { mg: 0.6, hmg: 0.95, shotgun: 1.4, cannon: 1.7, rocket: 1.5, harpoon: 0.8, flamer: 0.5, mine: 1 }[famOf(e.gun)]; view.fx.add(e.pos.x, e.pos.y, e.pos.z, { color: famOf(e.gun) === 'flamer' ? 0xff9a3a : 0xffe08a, size: big, life: 0.09 });
          if (big > 1) { for (let i = 0; i < 6; i++) view.fx.smoke(e.pos.x + e.dir.x * i * 0.4 * (famOf(e.gun) === 'rocket' ? -1 : 1), e.pos.y, e.pos.z + e.dir.z * i * 0.4 * (famOf(e.gun) === 'rocket' ? -1 : 1), false, 0.6); if (e.own) view.shake = Math.max(view.shake, famOf(e.gun) === 'cannon' ? 0.45 : 0.3); }
          break;
        }
        case 'dirt': view.fx.burst(e.pos, e.big ? 14 : 3, 0x8f7a58, e.big ? 7 : 3.5, e.big ? 0.6 : 0.25, 0.5, 12, 1.5); break;
        case 'boom': view.fx.boom(e.pos, e.size); view.shake = Math.min(1.5, view.shake + e.size * 0.7); break;
        case 'crash': view.fx.burst(e.pos, 8, 0xffc65c, 7, 0.25, 0.4); view.shake = Math.min(1.3, view.shake + e.power * 0.05); break;
        case 'stomp': view.shake = Math.min(1.4, view.shake + Math.max(0, 1 - Math.hypot(e.pos.x - g.player.pos.x, e.pos.z - g.player.pos.z) / 130) * 0.8); view.fx.burst(e.pos, 16, 0x6b5236, 8, 0.8, 0.7, 12, 1.8); break;
        case 'say': hud.say(e); break;
        case 'break': view.smash(e.i); view.fx.chips(e.pos, e.vel, e.kind); break;
        case 'model': view.dirty = true; break;
        case 'save': save(); break;
        case 'defeat': view.shake = 0; screens.lose(e.text); break;
        case 'ending': input.clear(); screens.show('ending'); break;
        case 'gate': tunnel(); break;
        case 'clear': view.smash(e.i); break;
        case 'fall': blink(); view.faceCar(); break;
      }
    }
    if (!screens.open || screens.open === 'town') { if (g.mode === 'dialog') { input.clear(); screens.show('dialog'); } else if (g.mode === 'loot') { input.clear(); screens.show('loot'); } else if (g.mode === 'town' && screens.open !== 'town') { input.clear(); screens.show('town'); } }
    hudEl.hidden = screens.open === 'title' || g.mode === 'town'; document.body.classList.toggle('driving', running);
    sound.step(g, controls.throttle); if (screens.open !== 'title') sound.music?.step(dt, g, !running);
    // Город и заставка закрывают дорогу целиком, а под остальными окнами она стоит: хватает пары кадров в секунду.
    podium.step(dt); if (screens.open === 'town') { /* город закрывает дорогу целиком */ } else if (running) view.render(Math.min(1, acc / DT), dt); else if (screens.open === 'title') film(dt); else if ((still -= dt) <= 0) { still = 0.4; view.render(1, 0); }
    hud.all = input.info || (running && pad.held('L3'));
    const on = g.sight.point, spot = on && view.project(on); if (spot?.on) hud.frame(dt, spot.x, spot.y); else if (view.chase) hud.frame(dt, innerWidth / 2, innerHeight / 2); else hud.frame(dt, (input.nx * 0.5 + 0.5) * innerWidth, (-input.ny * 0.5 + 0.5) * innerHeight);
  }
  view.compile(); view.render(1, 0); screens.show('title');
  // Доступ из консоли для проверки и настройки баланса.
  Object.assign(window, { hesperida: { g, view, sound, screens, podium, quality, input, advance, stop: () => { halted = true; } } });
  requestAnimationFrame(frame);
}
boot().catch((e) => { console.error(e); say(`Не удалось запустить: ${e instanceof Error ? e.message : e}`); });
