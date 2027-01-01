# GitHub 公開前檢查

**狀態為本機研究版。專案擁有者正在準備 Riot 申請，已向模擬器作者詢問授權。尚未確認完整的公開發行權利。** 本文件記載官方規定與專案風險判讀。公開前請再核對當時的政策。這份清單不代表 Riot 或法律顧問的核准。

## 先讀官方規則

| 官方文件 | 與本專案的關係 |
| --- | --- |
| [TFT 開發者政策](https://developer.riotgames.com/docs/tft) | 服務玩家的工具即使不使用官方 API 也需要登記。鼓勵賽前學習及賽後分析，禁止依玩家當前對局提供動態建議、追蹤對手棋盤、替玩家做決策或繞過技巧考驗。 |
| [TFT Developer Relations 說明](https://support-developer.riotgames.com/hc/en-us/articles/22698732381587-Teamfight-Tactics) | 對手偵察、即時動態資訊、替玩家指定決策都列在不會核准的用途，載入畫面也有相關限制。 |
| [Riot 一般開發者政策](https://developer.riotgames.com/policies/general) | 產品與新功能要經 Developer Portal 登記和審核，另有官方指定的可見聲明、素材來源與品牌規範。不得用 Riot IP 開發遊戲，以及製作在外觀或功能上過度近似 Riot 產品的工具。 |
| [Riot Legal Jibber Jabber](https://www.riotgames.com/en/legal) | 有關非商業社群創作的有限許可、未授權遊戲與應用、商標、第三方權利和顯著聲明的要求。免費或開放原始碼不會自動取得遊戲素材再授權。 |

TFT 官方另有針對 Legends 及其增幅裝置勝率顯示的明文限制。本機的 100 場計數是使用者設定的兩個假設棋盤之間的模擬。前一條款並未直接處理這項功能，不能由此推論已獲允許。[TFT 官方政策](https://developer.riotgames.com/docs/tft)

## 本專案的風險判讀

最需審核的流程是「對戰截圖 → 自動估計雙方勝率 → 搜尋站位 → 套用候選」。手動貼圖、離線執行、沒有 API 金鑰或不顯示浮層，均無法保證這條流程可以在比賽中使用。即使只提供賽後模式，戰鬥重演的功能、呈現方式與內嵌圖像也需要 Riot 判定。沒有查到針對本工具的明確豁免。

## 發佈清單

- [ ] 在 [Developer Portal](https://developer.riotgames.com/) 登記真實產品、功能及預計發佈管道，送交審核。提交已結束對局的示例、操作影片或截圖，說明程式不讀取遊戲客戶端、沒有自動擷取。若功能改動，更新送審紀錄。
- [ ] 請 Riot 就離線多角色模擬、賽後雙方截圖、100 場估計、站位候選與 GitHub 原始碼／資產再散布分別確認。若有不允許功能，公開版本需調整或排除並重新審核。不能僅以更名或免責聲明解決。
- [ ] 對照 [一般政策](https://developer.riotgames.com/policies/general) 和 [法律聲明](https://www.riotgames.com/en/legal) 的當期英文原文，按規定帶入產品名稱，檢查所有語言下的位置與可見性。頁尾現在是研究版簡要聲明，公開前須完成此步。
- [ ] 核對每個來源的版號、著作權人、授權種類、修改與再散布權利。專案擁有者確認 TFT Lens 為其自製。其餘仍應核對 Riot 遊戲資料及圖像、tftsimulator、AlphaJCC、MetaTFT、玩家截圖與衍生資料。使用者看得到或程式能讀到某份檔案，不代表可以重新發佈。
- [ ] 由擁有權利者決定程式碼授權。未確認前不要替第三方程式、資料、品牌或圖像套用 MIT 等授權。README 封面採自製幾何圖形，避免以官方圖像作宣傳。
- [ ] 建立乾淨的發佈目錄並逐件核准檔案。排除上游 checkout、封存版本、測試截圖、玩家識別資訊、路徑、金鑰、快取和日誌。本版本的 public/index.html 內嵌數值，public/art.js 包含圖像，兩者都應檢查。連同提交歷史和 Pages / Actions 產物一起檢查。
- [ ] 完成 [安全檢查](../SECURITY.md)、五語切換、離線開檔、可重建性、測試與效能驗證。若未能提供可再散布的依賴，要在 README 說明缺少條件，不能聲稱只需 clone 就能直接建置。
- [ ] 正式發佈前取得專案擁有者的明確授權。沒有公開連結前，避免宣稱產品已上架或經 Riot 核准。

## 可交給 Developer Relations 的英文說明

> Hex Replay Lab is a local research prototype for reviewing completed matches and hypothetical boards. Users can enter their own positions or manually import a completed-match image. The tool runs a custom statistical combat model, shows a 100-trial estimate, and lets users compare candidate placements on demand. It neither reads the client nor captures the screen. We would like to confirm whether these features, the visual replay, and the proposed GitHub distribution of source and embedded resources are permitted, and which changes, asset permissions and disclosures are required before release.

送出前請確認這段描述和預計發行版本完全一致。
