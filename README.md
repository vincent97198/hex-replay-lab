![Hex Replay Lab — Move one hex. Replay 100 fights.](docs/cover.svg)

# Hex Replay Lab

**換一格站位，第一個倒下的人會不會變？** 試著把同一場對戰重播兩次。先固定暴擊和索敵，再把主坦往左移一格。看第一波技能打到了誰，接著用 100 場隨機模擬檢查這個差異有多穩定。

An offline, unofficial **post-game analysis** tool for Teamfight Tactics. Rebuild a past fight, change a single variable, and compare the outcome across 100 simulated battles. [English quick start](#english-quick-start)

**目前為本機研究版，尚未獲 Riot 核准公開發行。** 僅供已結束對局的復盤與假設陣容練習。請勿在進行中的對局使用截圖分析、即時勝率或站位建議。[發佈前要處理的事項](docs/RELEASE.md)

[快速開始](#快速開始) · [測試數據](#測試數據) · [Cloudflare Pages](#cloudflare-pages) · [AI 維護規範](AGENTS.md) · [安全性](SECURITY.md)

## 快速開始

本儲存庫包含已建置的靜態網站。開啟 `public/index.html`，並將 `public/art.js` 保留在同一資料夾。瀏覽器會在本機完成模擬，不需 API 金鑰。

1. 從空棋盤開始。選「匯入站位」，把下面三行貼進文字框。也能直接拖入已結束對局的 MetaTFT 雙方棋盤截圖。
2. 在預覽點格子核對角色、星級與裝備。按「套用雙方站位」，等棋盤上方的進度跑到 **100/100**。
3. 按「開戰」，到「戰鬥統計」點首次施法或陣亡時間。在同一組種子下只移動一個角色，再比較結果。

```text
A1 Jhin 2 IE,GS
D4 Kobuko 3
D5 Evelynn 3
```

A–G 由左至右，1–4 排屬於上方，5–8 排屬於下方。示例用來熟悉操作，並非強度推薦。想把有趣的盤面留到明天，離開前先按「複製站位」。站位碼保存兩隊的棋子、格子、星級、手動裝備、開場召喚物位置與瑟菈紛的型態設定，種子另行複製。

**手機放置**　按「放置角色」，滑動清單找人，點頭像再點棋格。可以連續加人、復原或切換裝備庫，按「完成」返回。橫放手機會左右並排。

**裝備分類**　普通與光明裝依坦克、效用、靈活、物理攻擊、魔法攻擊、法力和鬥士排列，普通頁另有組件。用「全部分類」選單直接選組，搜尋則跨分頁找名稱、舊稱、Riot ID 或效果。紋章、神器各自一頁。特性頁可設定古風卷軸、海灘流行樂樂器及巴德號角。額外頁收錄輔助裝與棋手道具。

## 可以試什麼

| 想回答的問題 | 操作 |
| --- | --- |
| 坦克有沒有擋到第一波技能？ | 從「索敵與尋路」跳到換目標的時間，按左右鍵逐幀查看。 |
| 這一場只是剛好暴擊嗎？ | 鎖住尋路種子，只重擲暴擊。也能反過來試，或一起重擲。 |
| 聚光格應該留給誰？ | 兩位經紀人啟用各隊右下角的固定聚光格。上隊 A1、下隊 G8。只有開場站在金框內的棋子會獲得加成，空格無效。 |
| 召喚物能換位嗎？ | 三位搖滾樂成員召喚地獄神像。開場時可直接拖曳神像、銳空分身或虛空蟲，也能點羈絆欄的「移動召喚物」。 |
| 如何多放一個前排？ | 角色庫第一格的訓練假人能調星、穿裝、帶徽章，不佔人口。它不會自行移動、普攻或施法。 |
| 想降低抽樣誤差？ | 自動跑完 100 場後可按「模擬 1,000 場」。每場重抽暴擊、索敵與尋路種子，雙敗計入總場次。可隨時停止，變更站位後重新估計。 |
| 瑟菈紛變身有什麼差別？ | 在羈絆欄切換型態，或依累計三星人數自動變身。用相同種子對照每次施法和命中。 |
| 主力能不能多放一輪技能？ | 改星級或拖移一件裝備，對照第一次施法、施法總數和存活時間。 |
| 有哪些站位值得比較？ | 點「搜尋站位」再開始。固定對手，用相同種子比較候選，再用另一批種子複驗。 |

- **編輯**　拖入角色，或先點角色再點格子。跨半場即換隊。拖出棋盤移除棋子或卸下單件裝備，按 Ctrl+Z 復原。
- **星級**　點棋子頭上的星星循環切換，或在棋子上直接滾動滾輪。棋盤下方的按鈕能一次把該隊一星升至二星，保留三星。角色庫可預選新增星級，四費以上最多二星。
- **語言**　繁體中文、简体中文、English、日本語、한국어。預設依瀏覽器的語言偏好順序選擇，無支援的語言時使用英文。手動指定後會記住選擇，切回「自動」可重新跟隨系統。切換語言會保留盤面。部分名稱為社群譯法。
- **隱私**　辨識與模擬都在瀏覽器執行。頁面不擷取螢幕、不讀取遊戲客戶端、不上傳截圖。只記住語言偏好。

假人的 650 基礎生命取自 [Riot 19.1](https://teamfighttactics.leagueoflegends.com/zh-tw/news/game-updates/teamfight-tactics-patch-19-1/)，雙防 30 沿用 [13.24 公告](https://teamfighttactics.leagueoflegends.com/zh-tw/news/game-updates/teamfight-tactics-patch-13-24-notes/) 的數值。假人使用本機代號 `TrainingDummy` 和自製靶心圖示。生命每星乘 1.8、同距離依坦克優先及固定聚光格為本機模型設定。

## 加時規則

第 30 秒起，棋盤上方會顯示加時層數與當下倍率。傷害、攻速及一般移速提高，治療與新護盾最低剩 30%。第 45 秒兩邊仍有人存活，或兩隊同時全滅，兩邊都不計勝場。第 38 秒起免控採社群觀測值。[實測戰例、倍率與來源](docs/overtime.md)

## 測試數據

本機版本以 S19／19.2b 為基礎，收錄 **94 種角色配置、49 項羈絆、143 件裝備與道具**。角色配置包含不同型態。94 組兩星空裝單場檢查記錄了 343 次施法、5,259 筆正傷害命中。[逐角色實測](docs/champions.md) · [角色資料來源與版本差異](docs/champion-patch.md) · [電子舞曲與技能驗證](docs/combat-v14.md)

快速搜尋採分輪篩選與配對複驗。在同一組九對八測例中，上方快速搜尋含複驗的總模擬量由 1,334 場降至 879 場。另一組測例的新候選少贏 3 場。運算量與結果都會隨陣容改變。[搜尋基準與限制](docs/search.md)

100 場是模型估計，接近五五波時上下浮動幾個百分點很常見。部分彈道、施法時間、衝刺與同時觸發順序仍由本機模型推估。不要把模擬結果當作官方實戰勝率或最佳站位保證。

## English quick start

Open `public/index.html` alongside its local `art.js` file, then import the sample above. The language follows your browser preferences by default. A manual selection persists until you choose **Auto**. You can paste a board code or drop a screenshot of a completed match. Check the preview before applying it. On phones, tap **Place champions** to put the board and unit tray on one screen. Tap a portrait, then a hex. With two Managers, the spotlight is fixed at A1 for the upper team and G8 for the lower team. Drag opening summons on their own half or add a Training Dummy from the unit tray. Use the trait panel to choose Seraphine’s form or keep automatic progression. The opening estimate runs 100 fights automatically once both teams are present. Select **Run 1,000** for a fresh sample. Position search runs only when requested. Keep seeds fixed for a controlled comparison, or reroll one source of randomness at a time. Overtime starts at 30 seconds. Both sides lose if neither has won by 45 seconds or the last units fall simultaneously.

For offline study and post-game review only. No client integration, live scouting, or real-time play recommendations. This local build has not been approved for public distribution.

## Cloudflare Pages

從 Cloudflare 的 **Workers & Pages** 連接這個 GitHub 儲存庫，選 Pages 的 Git 整合。只發佈網站資料夾。建立部署前請先確認預期的公開範圍、Riot 審核及素材使用條件。GitHub 私人儲存庫不會自動保護網站或預覽網址。禁止搜尋引擎索引也無法限制存取。

| 欄位 | 設定 |
| --- | --- |
| Production branch | `main` |
| Framework preset | None |
| Root directory | 保留空白，使用儲存庫根目錄 |
| Build command | `node src/build.cjs` |
| Build output directory | `public` |
| Node.js | 22 或 24。無外部套件和金鑰需求。 |

若只需提供已經建置的版本，Build command 也可填 `exit 0`。有變更原始碼時請使用上方建置指令。部署後用無痕視窗檢查正式網址、匯入上方的三行範例並確認出現 100/100。Riot 的 Product URL 應填能供審核人員瀏覽的正式網站，依要求另做所有權驗證。

[Cloudflare 靜態 HTML](https://developers.cloudflare.com/pages/framework-guides/deploy-anything/) · [GitHub 整合](https://developers.cloudflare.com/pages/configuration/git-integration/github-integration/) · [預覽存取權](https://developers.cloudflare.com/pages/configuration/preview-deployments/)

## Riot Data Dragon

v17 把 [Riot 的 TFT 靜態資料](https://developer.riotgames.com/docs/tft#data-dragon) 和戰鬥模型分開維護。開啟「機制核對」可查看資料版本。Data Dragon 16.24.1 提供名稱、圖示、費用與稀有度。技能、裝備效果、羈絆門檻、索敵和加時沿用 19.2b 模型。資料版本更新不代表戰鬥平衡已同步。

| 支援項目 | 可依正式 ID 直接對應 | 例外 |
| --- | ---: | --- |
| 英雄 | 94 / 94 | 阿卡莉兩種配置另加 TD、K/DA 標記。瑟菈紛兩張變身圖沿用本機版。 |
| 裝備 | 140 / 143 | 不世之才徽章核對名稱後借用官方暫用項目的名稱和圖示。經紀人、超流行徽章沿用原有資料。 |
| 羈絆 | 49 / 49 | 顯示名稱可以隨語言變換，戰鬥條件仍用既有代號。 |

輸入支援繁中、英文、簡中、日文、韓文、舊名、俗稱和 Riot ID。新版 `TFT19:` 站位碼使用 Riot ID，仍能讀入舊碼。可在角色或裝備庫搜尋 `DA_19_Ahri` 或 `DA_TitansResolve_Radiant`。JSON 的 `riotId`、`itemIds` 若和舊欄位衝突，匯入會標出行號。

網站先顯示本機縮圖。已核對相同的 134 張會直接使用，其餘 150 張從 Riot 圖片 CDN 匿名載入，失敗時保留原圖。直接開啟本機 HTML 不會請求外部圖片。站位、截圖和模擬資料都留在本機。

### Updating official data

The weekly GitHub Actions check has read-only access. Run the same check manually in **Actions → Check Riot TFT data** or use the commands below. No API key is required. The normal site build reads only files in the repository.

```sh
node scripts/riot-data.cjs
node scripts/riot-data.cjs --ci
```

The first command reports changes since the pinned release. The CI command exits with 1 on differences or fallback warnings and 2 on retrieval or validation errors. Review all five locales and any changed IDs, image paths, tiers and prices. To pin an approved version, replace the example version below. The optional icon command checks HTTP headers and updates the list of matching local images. It does not download or replace the artwork.

```sh
node scripts/riot-data.cjs --write --version 16.24.1
node scripts/riot-icons.cjs --write
node src/build.cjs
node --test "src/*.test.cjs"
```

Review `src/riot/catalog.json` and `src/riot/bundled.json` before committing. Maintain the connection to local combat keys in `src/riot/ids.json`. A new entry in the upstream catalog does not enable an unimplemented champion, trait or item. Keep the legacy dictionaries and unit profiles for compatibility and offline use.

## Build and test

Use Node.js 22 or 24. Run the following commands in the repository root. No package installation is needed.

```sh
node src/build.cjs
node --test "src/*.test.cjs"
```

The site uses local scripts and bundled fallback images. Hosted pages can also load images directly from Riot Data Dragon. The build regenerates the page and its script hashes in `public/_headers`. Keep the versioned thumbnail bundle in `public/art.js`. The deployment repository omits upstream working trees, personal screenshots, raw match fixtures and historical calibration traces. The bundled tests use synthetic boards. Historical reports in `docs/` refer to a separate research workspace.

## Contributing

**AI agents and maintainers** should read [AGENTS.md](AGENTS.md) before editing, then follow the [security checklist](SECURITY.md) and [release checklist](docs/RELEASE.md). Keep all languages, the local build and the test suite in sync. Share reproducible cases with board codes and seeds, without player names, secrets or private screenshots.

Hex Replay Lab is an independent fan project. Riot Games does not endorse or sponsor it. Opinions and model results are the authors’ own. Riot Games and its associated properties are trademarks or registered trademarks of Riot Games, Inc. Assets remain the property of their respective owners. This repository does not grant rights to redistribute them. [Riot general policies](https://developer.riotgames.com/policies/general) · [TFT policies](https://developer.riotgames.com/docs/tft) · [Legal Jibber Jabber](https://www.riotgames.com/en/legal)
