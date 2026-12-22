// 合併目錄。k：sfx 音效 / amb 環境長音 / music 長曲；g 主題。新項目一律接在最後，檔名代號才不會位移
const THEME = { '合成器浪潮': '電子', 'House 浩室': '電子', 'Techno 鐵克諾': '電子', 'Trance 出神': '電子', 'Drum & Bass': '電子', 'Dubstep 迴響貝斯': '電子', '賽博龐克': '電子', '晶片音樂': '電子', 'Lo-fi 嘻哈': 'Lo-fi', '爵士': '爵士', 'Bossa Nova': '爵士', '藍調': '爵士', '諜報': '爵士', '鋼琴獨奏': '抒情', 'R&B 節奏藍調': '抒情', '民謠': '抒情', '環境音樂': '寧靜', '冥想': '寧靜', '搖籃曲': '寧靜', '恐怖配樂': '恐怖', '史詩管弦': '史詩電影', '後搖滾': '流行搖滾', '搖滾': '流行搖滾', '重金屬': '流行搖滾', '放克': '流行搖滾', 'Disco 迪斯可': '流行搖滾', 'Trap 陷阱': '流行搖滾', '鄉村': '流行搖滾', '古典室內樂': '古典', '圓舞曲': '古典', '巴洛克': '古典', '管風琴': '古典', '進行曲': '古典', '中國風': '東方', '武俠戰曲': '東方', '日式和風': '東方', '日本祭典': '東方', '聖誕': '歡樂搞笑', '馬戲': '歡樂搞笑' };
function buildCatalog(SFX, AMB, MUSIC, MORE) {
  const out = MUSIC.map(m => ({ k: 'music', g: THEME[m.y] || '世界', n: m.n, y: m.y, d: m.d, tg: m.tg, m: m.m })), amb = a => ({ k: 'amb', g: '環境長音', n: a[0], y: '環境長音', d: a[1], tg: a[2], l: a[3], o: a[4] });
  out.push(...AMB.map(amb));
  for (const y in SFX) for (const s of SFX[y]) out.push({ k: 'sfx', g: y, n: s[0], y, d: s[1], tg: s[2], l: s[3], o: s[4] });
  if (MORE) { out.push(...MORE.MUSIC.map(m => ({ k: 'music', g: m.g, n: m.n, y: m.y, d: m.d, tg: m.tg, m: m.m }))); out.push(...MORE.AMB.map(amb)); }
  // 鼓組統一收斂：寧靜／抒情／唯美不用鼓；其餘調小；段落前的過門敲擊全部拿掉
  for (const o of out) if (o.m) { const m = o.m = { ...o.m }; delete m.fill; if (/寧靜|抒情|唯美/.test(o.g) && !/R&B/.test(o.y)) delete m.dr; else m.dg = +((m.dg || .5) * (/電子|流行|搞笑/.test(o.g) ? .6 : .55)).toFixed(3); m.p = m.p.map(x => x[3] && x[3].dk ? [x[0], x[1], x[2], { ...x[3], dk: +(x[3].dk * .5).toFixed(3) }] : x); }
  return out;
}
if (typeof module !== 'undefined') module.exports = buildCatalog;
