/** Длинные разговоры по ролям: реплики по одной, необязательные вопросы, потом выбор. Тексты лежат в поле talk у этапов в src/data/quests.json. */
import type { Game, Option, Said } from './game';
import { ACT1, CAST, CHARS, POIS, type Choice, type PoiId, type CharId, type FactionId, type Feel, type Say, type Script } from './data';
import { holds } from './state';

/** Больше ответов сразу не показываем, решение по отзыву: длинный список пугает. */
export const MOST = 4;

export class Talk {
  constructor(private g: Game) {}
  /** Имя и лицо говорящего: человек из бара, хозяин места или участник сюжета. */
  cast(id: string): { name: string; look?: string[] } {
    if (id === 'you') return { name: 'Вы' };
    return CAST[id] ?? CHARS[id as CharId] ?? (id in POIS ? { name: POIS[id as PoiId].who, look: POIS[id as PoiId].look } : { name: '' });
  }
  /** За какую фракцию человек. Пусто, если он сам по себе или его имени никто не знает. */
  side(id?: string): FactionId | null | undefined {
    if (!id || id === 'you') return undefined; if (id === 'captive') return 'bandits'; if (id.startsWith('post-')) return id.slice(5) as FactionId;
    return CHARS[id as CharId]?.faction ?? (id in POIS ? POIS[id as PoiId].faction : undefined) ?? (id in CAST || id in POIS ? null : undefined);
  }
  /** Проводит разговор. go двигает задание дальше, after срабатывает, когда игрок закрыл последнюю реплику. */
  play(S: Script, picks: Choice[] | undefined, go: (c?: Choice) => void, after: () => void = () => {}) {
    const g = this.g, log: Said[] = [], asked = new Set<number>(); let face = '', feel: Feel = 'normal', mine: Feel = 'normal', seen = 0, from = 0, bulk: number | undefined, ready = false, more = !!S.more;
    const put = ([who, text, , mood]: Say) => { log.push({ who, name: who ? this.cast(who).name : '', text }); if (who && who !== 'you') { face = who; feel = mood ?? 'normal'; } else if (who) mine = mood ?? 'normal'; };
    /** Светлой остаётся одна последняя строка. После пропуска светлое всё, что пропустили. */
    const show = (options: Option[]) => { const p = this.cast(face); if (log.length > seen) from = bulk ?? log.length - 1; bulk = undefined; seen = log.length; g.ask({ title: S.title, speaker: p.name, face: 'none', look: p.look, who: face, feel, mine, text: log.at(-1)?.text ?? '', log: [...log], fresh: from, options }); };
    /** За одно нажатие появляется одна строка: реплика или ремарка, решение по отзыву. Слова героя стоят на кнопке, поэтому они уже прочитаны и следующая строка идёт сразу за ними. */
    const run = (list: Say[], then: () => void) => {
      // Условие проверяем у каждой реплики в свою очередь: его мог изменить ответ посреди разговора.
      let i = 0; const ahead = () => { while (i < list.length && !holds(g.state, list[i]![2])) i++; return list[i]; }, person = (l?: Say) => l && l[0] && l[0] !== 'you' && l[0] !== '?' ? l[0] : '';
      const next = () => {
        const s = ahead(); if (s && s[0] !== '?') { put(s); i++; }
        const n = ahead();
        // Ремарка перед первыми словами человека описывает его самого, поэтому рядом уже его портрет.
        if (s && !s[0]) { const who = person(n); if (who && !log.some((l) => l.who === who)) { face = who; feel = 'normal'; } else if (!face) face = person(list.find((l) => person(l))); }
        if (!n) return then(); if (n[0] === '?') { i++; return fork(n[1], next); }
        show([{ label: n[0] === 'you' ? `«${n[1]}»` : 'Далее', hint: '', feel: n[0] === 'you' ? n[3] : undefined, run: n[0] === 'you' ? () => { put(n); i++; next(); } : next }, { label: 'Пропустить разговор', hint: '', kind: 'skip', run: () => { bulk = log.length; for (let l = ahead(); l && l[0] !== '?'; l = ahead()) { put(l); i++; } next(); } }]);
      };
      next();
    };
    /** Ответ героя посреди разговора. Пропуск его не проскакивает. */
    const fork = (name: string, then: () => void) => show(g.quests.pick(S.forks![name]!, (c, text) => { said(c); run(tail(c, text), then); }));
    /** Ремарка к ответу и то, что за ним следует. */
    const tail = (c: Choice, text: string): Say[] => [...(text ? [['', text] as Say] : []), ...(c.then ?? [])];
    const said = (c: Choice) => { if (/^«.*»$/.test(c.label)) put(['you', c.label.slice(1, -1).replace(/([^.?!…])$/, '$1.'), '', c.feel]); };
    const bye = () => show([{ label: 'Далее', hint: '', run: after }]);
    const chosen = (c: Choice, text: string) => {
      // Если дальнейшее зависит от ответа внутри продолжения, этап закрываем только после него.
      const late = !!c.then?.some(([who, f]) => who === '?' && S.forks![f]!.some((k) => k.mark)); said(c); if (!late) go(c);
      const end = () => { if (late) go(c); bye(); }; run(tail(c, text), end);
    };
    const open = () => {
      const out: Option[] = (S.ask ?? []).flatMap((q, i) => (asked.has(i) || !holds(g.state, q.if) ? [] : [{ label: `«${q.q}»`, hint: '', feel: q.feel, kind: 'ask' as const, run: () => { asked.add(i); put(['you', /[.?!…]$/.test(q.q) ? q.q : `${q.q}.`, '', q.feel]); run(q.a, open); } }]));
      const next: Option[] = more ? [{ label: 'Далее', hint: '', run: () => { more = false; run(S.more!, open); } }] : picks ? g.quests.pick(picks, chosen) : [{ label: 'Далее', hint: '', run: () => { go(); after(); } }];
      // Вопросы и решение не помещаются на один экран: сначала вопросы, потом решение. Лишний вопрос ждёт, пока зададут другой.
      if (out.length + next.length <= MOST) return show([...out, ...next]);
      if (!ready || !out.length) return show(!out.length ? next : [...out.slice(0, MOST - 1), next.length > 1 ? { label: 'Перейти к ответу', hint: '', run: () => { ready = true; open(); } } : next[0]!]);
      show([...next, ...(next.length < MOST ? [{ label: 'Спросить ещё', hint: '', kind: 'ask' as const, run: () => { ready = false; open(); } }] : [])]);
    };
    run(S.lines, open);
  }

  /** Короткий текст, в котором говорят несколько человек: строка `walt: слова` это реплика, остальные строки ремарки. Если имён нет, вернёт null. */
  parts(text: string): Say[] | null {
    const l = text.split('\n').map((t): Say => { const m = /^([a-z]+): (.+)$/.exec(t); return m && m[1]! in CAST ? [m[1]!, m[2]!] : ['', t]; }); return l.some(([who]) => who) ? l : null;
  }
  /** Показывает такой текст по одной реплике, у каждой своё лицо. Ответы появляются вместе с последней. */
  chorus(title: string, lines: Say[], options: Option[]) {
    const log: Said[] = []; let i = 0, face = lines.find(([who]) => who)![0];
    const next = () => {
      const [who, text] = lines[i++]!; log.push({ who, name: who ? this.cast(who).name : '', text }); if (who) face = who;
      const p = this.cast(face); this.g.ask({ title, speaker: p.name, face: 'none', look: p.look, who: face, text, log: [...log], fresh: log.length - 1, options: i < lines.length ? [{ label: 'Далее', hint: '', run: next }] : options });
    };
    next();
  }

  // ---------- попутчик ----------
  private hush = 60; private told = 0; private said: string[] = [];
  /** Амос едет рядом и говорит в дороге: о местах вокруг, о том, что случилось, и просто так. В прежней игре он молчит до главы «Предложение» и после тоннеля. */
  ride(dt: number) {
    const g = this.g, s = g.state, fresh = s.coast === 'new'; if (g.prologue.on || !holds(s, fresh ? 'a:hopes' : '!a:passage') || !fresh && !holds(s, 'offer:took|offer:own|offer:price') || g.hostiles().length || Math.abs(g.player.speed) < 4 || (this.hush -= dt) > 0) return;
    const all = fresh ? ACT1.ride.filter((l) => (!l.zone || l.zone === g.zone) && holds(s, l.if)) : CAST.amos!.road!.map((text): (typeof ACT1.ride)[number] => ({ text })), left = all.filter((l) => !this.said.includes(l.text)), close = left.filter((l) => l.zone || l.if), list = close.length ? close : left.length ? left : all;
    const text = fresh ? g.rng.pick(list).text : all[(s.day * 3 + this.told++) % all.length]!.text; this.said = [...this.said, text].slice(-Math.max(1, all.length - 2));
    this.hush = g.rng.range(75, 130); g.emit({ type: 'say', id: g.player.id, name: CAST.amos!.name, faction: 'player', text });
  }
}
