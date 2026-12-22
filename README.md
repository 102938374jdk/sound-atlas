# 聲音圖鑑
雙擊 `index.html` 即可使用（不需伺服器）。1250 個聲音全部由程式合成。

- `index.html` 網站；`data.js` 目錄資料（自動產生）；`audio/` MP3（m=長曲、a=環境長音、s=音效）
- `engine.js` 合成引擎（刻意不放木頭類敲擊聲；鋼琴用 grand／softp 模型）；`catalog-music.js` 手寫 48 首編曲；`catalog-more.js` 其餘 1010 首長曲與 40 段環境長音（每種曲風一個素材池，曲名決定編曲；改曲名＝換一首）；`catalog-sfx.js` 音效與環境音配方

## 新增或修改聲音
1. 在 catalog-*.js 加一筆或改配方（新項目加在該類「最後面」，檔名代號才不會位移）
2. `node tools/build.js`（只重算有變動的；要 ffmpeg；`--shard=0/2`、`--shard=1/2` 可兩條同時跑。改了 engine.js 要加 `--force`）
3. `node tools/index.js`

`node tools/tune.js` 可檢查所有樂器音準。

## 網站結構
首頁是主題卡片；每個主題一頁（網址 `#calm`、`#horror`…，第 N 頁加 `-N`），清單在 `index.html` 的 `PAGES`。播放器可收合（按 M）。

## GitHub Pages
音檔約 2.6GB，分五個儲存庫：`sound-atlas`（網站、m01–m73、a01–a12、全部音效）、`sound-atlas-audio-1`（m74–m290）、`sound-atlas-audio-2`（m291–m558、a13 之後）、`sound-atlas-audio-3`（m559–m808）、`sound-atlas-audio-4`（m809 之後）。網址規則在 `index.html` 的 `file()`。

## 雲端重算
改完引擎或配方先推 `sound-atlas`，再到各儲存庫的 Actions 執行 `build-audio`（會自動提交 MP3），最後下載 meta 產物放進 `tools/meta`、跑 `node tools/index.js`。
