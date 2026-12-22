// 把 tools/meta 併成網站用的 data.js：node tools/index.js
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), r = f => require(path.join(root, f));
const { SFX, AMB } = r('catalog-sfx.js'), cat = r('catalog.js')(SFX, AMB, r('catalog-music.js'), r('catalog-more.js')), id = r('tools/id.js')(cat); let miss = [];
const rows = cat.map((c, i) => { const f = path.join(root, 'tools/meta', id[i] + '.json'); if (!fs.existsSync(f)) { miss.push(id[i]); return null; } const m = JSON.parse(fs.readFileSync(f)), o = { id: id[i], k: c.k, n: c.n, g: c.g, y: c.y, d: c.d, tg: c.tg, s: m.dur, pk: m.pk }; if (m.sec.length) o.sec = m.sec; if (c.m) o.bpm = c.m.bpm; return o; }).filter(Boolean);
fs.writeFileSync(path.join(root, 'data.js'), '// 由 tools/index.js 產生，請勿手改\nconst DATA = [\n' + rows.map(x => JSON.stringify(x)).join(',\n') + '\n];\n'); console.log(rows.length + ' 筆', miss.length ? '缺 ' + miss.join(' ') : '齊全');
