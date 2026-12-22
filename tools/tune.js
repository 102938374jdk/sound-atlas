// 樂器音準檢查：以自相關量測基頻，列出偏差超過 12 音分者
const E = require('../engine.js')([]), SR = E.SR, skip = new Set(['gender']), bad = [];
for (const ins of E.instruments) for (const m of [45, 60, 72]) {
  if (skip.has(ins)) continue; const b = E.note(ins, m, .9), f0 = 440 * 2 ** ((m - 69) / 12), a = SR * .3 | 0, N = 6000; let best = -1, bl = 0; const P = SR / f0, ac = l => { let s = 0, e = 0, g = 0; for (let i = a; i < a + N; i++) { const x = b[i] || 0, y = b[i + l] || 0; s += x * y; e += x * x; g += y * y; } return s / Math.sqrt(e * g || 1); };
  const k = Math.max(1, Math.round(1500 / P)); // 用多個週期提高解析度
  const lo = Math.floor(P * k * .965), hi = Math.ceil(P * k * 1.035), v = []; for (let l = lo; l <= hi; l++) { const r = ac(l); v.push(r); if (r > best) { best = r; bl = v.length - 1; } }
  const y0 = v[bl - 1] ?? best, y2 = v[bl + 1] ?? best, d = (y0 - y2) / (2 * (y0 - 2 * best + y2) || 1), c = -1200 * Math.log2((lo + bl + d) / k / P); if (Math.abs(c) > 12 || best < .5) bad.push(`${ins}@${m} ${c.toFixed(0)}音分 r=${best.toFixed(2)}`);
}
console.log(E.instruments.length + ' 種樂器', bad.length ? bad.join('\n') : '全部在 12 音分內');
