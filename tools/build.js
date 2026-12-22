// 建置：node tools/build.js <起> <迄>   只重算配方有變的項目；--force 全部重算
// 產出 audio/<代號>.mp3 與 tools/meta/<代號>.json（長度、波形、段落、品質數據），再由 tools/index.js 併成 data.js
const fs = require('fs'), path = require('path'), { spawn } = require('child_process'), root = path.join(__dirname, '..'), r = f => require(path.join(root, f));
const { SFX, AMB } = r('catalog-sfx.js'), cat = r('catalog.js')(SFX, AMB, r('catalog-music.js'), r('catalog-more.js')), E = r('engine.js')(cat), id = r('tools/id.js')(cat);
const a = +process.argv[2] || 0, z = Math.min(+process.argv[3] || cat.length, cat.length), force = process.argv.includes('--force');
for (const d of ['audio', 'tools/meta']) fs.mkdirSync(path.join(root, d), { recursive: true });
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const mp3 = (L, R, f, br) => new Promise((ok, no) => { const p = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'wav', '-i', 'pipe:0', '-threads', '1', '-c:a', 'libmp3lame', '-b:a', br, '-joint_stereo', '1', f], { stdio: ['pipe', 'inherit', 'inherit'] }); p.on('close', c => c ? no(Error('ffmpeg ' + c)) : ok()); p.stdin.end(Buffer.from(E.wav(L, R))); });
(async () => {
  const [sk, sn] = (process.argv.find(x => /^--shard=/.test(x)) || '--shard=0/1').slice(8).split('/').map(Number); // 分工：--shard=0/2
  // --repo=0～4：只算放在該儲存庫的音檔（0 主站、其餘音檔庫），給雲端建置用
  const only = (process.argv.find(x => /^--repo=/.test(x)) || '').slice(7), where = d => { const n = +d.slice(1); return d[0] === 's' || (d[0] === 'a' ? n <= 12 : n <= 73) ? '0' : d[0] === 'm' && n <= 290 ? '1' : d[0] !== 'm' || n <= 558 ? '2' : n <= 808 ? '3' : '4'; };
  for (let i = a; i < z; i++) {
    if (i % sn !== sk) continue;
    if (only && where(id[i]) !== only) continue;
    const it = cat[i], mf = path.join(root, 'tools/meta', id[i] + '.json'), out = path.join(root, 'audio', id[i] + '.mp3'), src = JSON.stringify(it.k === 'sfx' ? [2, it.l, it.o] : it.m ? [5, it.m] : [it.l, it.o, it.m]);
    if (!force && fs.existsSync(mf) && fs.existsSync(out) && JSON.parse(fs.readFileSync(mf)).src === src) continue;
    const t0 = Date.now(); let o; try { o = E.render(i); } catch (e) { console.log('錯誤', id[i], it.n, e.message); continue; }
    const { L, R, sections } = o, n = L.length; let p = 0, s = 0, bad = 0, hf = 0, sl = 0, sr = 0, clip = 0;
    for (let j = 1; j < n; j++) { const x = L[j], y = R[j]; if (x !== x || y !== y) bad++; const m = Math.max(Math.abs(x), Math.abs(y)); if (m > p) p = m; if (m > .93) clip++; sl += x * x; sr += y * y; hf += (x - L[j - 1]) ** 2; } s = sl + sr;
    let q = 0, mq = 0; for (let j = 0; j < n; j += 441) { let m = 0; for (let k = j; k < Math.min(n, j + 441); k += 4) m = Math.max(m, Math.abs(L[k]), Math.abs(R[k])); q = m < .003 ? q + 1 : 0; mq = Math.max(mq, q); }
    const pk = E.peaks(L, R, it.k === 'sfx' ? 48 : 160).map(x => B64[Math.min(63, x * 66 | 0)]).join('');
    await mp3(L, R, out, it.k === 'sfx' ? '128k' : it.k === 'amb' ? '96k' : i < 200 ? '112k' : '96k');
    const meta = { dur: +(n / E.SR).toFixed(2), pk, sec: sections.map(x => [x[0], +x[1].toFixed(1)]), qa: { peak: +p.toFixed(2), rms: +Math.sqrt(s / 2 / n).toFixed(3), bright: Math.round(Math.sqrt(hf / sl) * E.SR / 6.283), bal: +(10 * Math.log10(sl / sr)).toFixed(1), clip: +(clip / n * 100).toFixed(2), sil: mq / 100, bad }, src };
    fs.writeFileSync(mf, JSON.stringify(meta)); console.log(id[i], it.n, meta.dur + 's', JSON.stringify(meta.qa), Date.now() - t0 + 'ms');
  }
  console.log('完成', a, z);
})();
