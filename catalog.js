// 合併目錄。k：sfx 音效 / amb 環境長音 / music 長曲；g 主題。新項目一律接在最後，檔名代號才不會位移
const THEME = { '合成器浪潮': '電子', 'House 浩室': '電子', 'Techno 鐵克諾': '電子', 'Trance 出神': '電子', 'Drum & Bass': '電子', 'Dubstep 迴響貝斯': '電子', '賽博龐克': '電子', '晶片音樂': '電子', 'Lo-fi 嘻哈': 'Lo-fi', '爵士': '爵士', 'Bossa Nova': '爵士', '藍調': '爵士', '諜報': '爵士', '鋼琴獨奏': '抒情', 'R&B 節奏藍調': '抒情', '民謠': '抒情', '環境音樂': '寧靜', '冥想': '寧靜', '搖籃曲': '寧靜', '恐怖配樂': '恐怖', '史詩管弦': '史詩電影', '後搖滾': '流行搖滾', '搖滾': '流行搖滾', '重金屬': '流行搖滾', '放克': '流行搖滾', 'Disco 迪斯可': '流行搖滾', 'Trap 陷阱': '流行搖滾', '鄉村': '流行搖滾', '古典室內樂': '古典', '圓舞曲': '古典', '巴洛克': '古典', '管風琴': '古典', '進行曲': '古典', '中國風': '東方', '武俠戰曲': '東方', '日式和風': '東方', '日本祭典': '東方', '聖誕': '歡樂搞笑', '馬戲': '歡樂搞笑' };
function buildCatalog(SFX, AMB, MUSIC, MORE) {
  const out = MUSIC.map(m => ({ k: 'music', g: THEME[m.y] || '世界', n: m.n, y: m.y, d: m.d, tg: m.tg, m: m.m })), amb = a => ({ k: 'amb', g: '環境長音', n: a[0], y: '環境長音', d: a[1], tg: a[2], l: a[3], o: a[4] });
  out.push(...AMB.map(amb));
  for (const y in SFX) for (const s of SFX[y]) out.push({ k: 'sfx', g: y, n: s[0], y, d: s[1], tg: s[2], l: s[3], o: s[4] });
  if (MORE) { out.push(...MORE.MUSIC.map(m => ({ k: 'music', g: m.g, n: m.n, y: m.y, d: m.d, tg: m.tg, m: m.m }))); out.push(...MORE.AMB.map(amb)); }
  // 鼓組統一收斂：寧靜／抒情／唯美不用鼓；其餘調小；段落前的過門敲擊全部拿掉
  for (const o of out) if (o.m) { const m = o.m = { ...o.m }; delete m.fill; if (/寧靜|抒情|唯美|讀書專注/.test(o.g) && !/R&B/.test(o.y)) delete m.dr; else m.dg = +((m.dg || .5) * (/電子|流行|搞笑/.test(o.g) ? .6 : .55)).toFixed(3); m.p = m.p.map(x => x[3] && x[3].dk ? [x[0], x[1], x[2], { ...x[3], dk: +(x[3].dk * .5).toFixed(3) }] : x); }
  for (const o of out) if (o.m) { o.m = o.g === 'Lo-fi' || o.m.pno ? lofi(o.m) : { ...o.m, p: calm(o) }; }
  return out;
}
// 不吵鬧：撥弦、破音、鋸齒電子音一律換成柔和樂器；只有曲名或曲風就是吉他／民謠的才留（已改柔）木吉他
const SOFT = {
  pizz: { bass: 'upright', mel: 'clarinet', _: 'felt' }, clean: { mel: 'clarinet', _: 'epiano' }, mutegt: { _: 'epiano' }, dist: { bass: 'cello', _: 'strings' }, chug: { _: 'cello' }, lead: { _: 'violin' }, banjo: { mel: 'clarinet', _: 'felt' }, uke: { _: 'felt' }, mando: { _: 'harp' }, slap: { _: 'bass' }, hpsi: { _: 'piano' }, guitar: { _: 'felt' }, nylon: { _: 'felt' },
  plk: { _: 'epiano' }, dx: { _: 'epiano' }, stab: { _: 'epiano' }, super: { mel: 'glide', _: 'warm' }, saw: { _: 'glide' }, sqlead: { _: 'glide' }, acid: { _: 'sub' }, wob: { _: 'sub' }, reese: { _: 'sub' }, sbass: { _: 'sub' }, s808: { _: 'sub' }
};
const ZH = { pizz: '弦樂撥奏', clean: '電吉他', banjo: '斑鳩琴', uke: '烏克麗麗', mando: '曼陀林', hpsi: '大鍵琴', guitar: '木吉他', nylon: '尼龍吉他', plk: '合成撥奏', dx: '數位電鋼琴', super: '超級鋸齒波', saw: '合成主音', sqlead: '方波主音', reese: '合成低音', felt: '柔音鋼琴', clarinet: '單簧管', flute: '長笛', epiano: '柔音電鋼琴', harp: '豎琴', piano: '鋼琴', glide: '柔和合成器', warm: '溫暖音墊', violin: '小提琴', upright: '低音提琴', sub: '低音' };
function calm(o) {
  const keep = /吉他|民謠/.test(o.y + o.n), mel = o.m.p.filter(x => x[1] === 'mel').map(x => x[0]);
  return o.m.p.map(x => { const t = SOFT[x[0]]; if (!t || keep && /^(guitar|nylon)$/.test(x[0])) return x; let to = keep && x[0] === 'uke' ? 'nylon' : t[x[1]] || t._; if (x[1] === 'mel' && to === 'clarinet' && mel.includes('clarinet')) to = 'flute'; if (ZH[x[0]] && ZH[to]) for (const k of ['d', 'tg']) o[k] = o[k].split(ZH[x[0]]).join(ZH[to]); return [to, ...x.slice(1)]; });
}
// Lo-fi：整首只有一台鋼琴，中段讓一樣樂器輕聲獨奏；不鋪弦樂、不疊第二台鋼琴
function lofi(m) {
  const h = [...m.n].reduce((a, c) => a * 31 + c.charCodeAt(0) >>> 0, 7), lead = (m.p.find(x => x[1] === 'mel') || ['softp'])[0], l2 = (m.p.find(x => x[1] === 'mel' && /cello|clarinet/.test(x[0])) || [h % 2 ? 'cello' : 'clarinet'])[0], jz = /爵士/.test(m.n), r = { ...m, form: ['IABACABO', 'IAABCABO', 'IABCABAO', 'IABACBAO'][h % 4], sb: { I: 4, O: 4 }, soft: 4800, hu: .012 };
  if (m.bpm > 76) r.form = r.form.replace('O', r.form.endsWith('AO') ? 'BO' : 'AO');
  r.p = [['softp', 'lo', 'x', { o: 73, g: .4, rv: .3, lead: /grand|softp/.test(lead) ? lead : 'softp', solo: 'C' }], [l2, 'mel', ['x-------x---x---|x---------------|x-----x-x-------|................', 'x-----------x---|x-------x-------|..x---x---------|................'][h % 2], { o: l2 === 'cello' ? 57 : 64, g: .15, s: 'C', rv: .45 }]];
  delete r.dr; if (!m.pno && (jz || !m.bed && h % 3 === 0)) { r.dr = [['AB', { bds: 'x.........x.....', br: '....g.......g...' }]]; r.dg = .06; }
  return r;
}
if (typeof module !== 'undefined') module.exports = buildCatalog;
