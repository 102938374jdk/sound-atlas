// 檔名代號：m01 長曲、a01 環境、s001 音效
module.exports = cat => { const c = {}; return cat.map(x => { c[x.k] = (c[x.k] || 0) + 1; return x.k[0].replace('a', 'a') + String(c[x.k]).padStart(x.k === 'sfx' ? 3 : 2, '0'); }); };
