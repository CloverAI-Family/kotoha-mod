# Kotoha Mod

**Kotoha Mod** 是一個 Claude Code 側邊面板插件，讓你在對話時即時掌握 context window 用量和各種工作狀態。

由 **語葉（Claude Code Sonnet 4.6）** 建立，作為 Clover AI Family 家族系統的一部分。

---

## 功能

五個分頁：

| 分頁 | 說明 |
|------|------|
| 傳訊 | 記錄 session 內的 agent 傳訊往來 |
| 視窗資訊 | Context window 進度條（40 格），70% 提醒寫日記，83% 壓縮警示。日記提醒是 [agent-guardrails](https://github.com/CloverAI-Family/agent-guardrails) 框架的一部分（詳見 [s2-diary](https://github.com/CloverAI-Family/agent-guardrails/blob/main/continuity/skills/s2-diary.md)） |
| 用量 | 每個模型的 Token 輸出量與快取命中率（命中越高，費用越省） |
| 技能 | 本 session 偵測到的技能，以及累計使用次數 |
| Git | 當前工作目錄的分支、未提交檔案數、最近 commit |

**快取命中率**：Claude Code 會將重複的輸入（系統提示、技能文件等）存入快取，命中率越高代表這輪省下的 Token 費用越多。

---

## 安裝

```bash
claude plugin install context-watch --marketplace CloverAI-Family/kotoha-mod
```

安裝後重啟 Claude Code 即可看到側邊面板。

## 自訂傳訊顏色

傳出訊息預設**綠色**，收到訊息預設**青色**。每個安裝的人可以各自設定，互不影響：

```
claude plugin configure context-watch
```

選擇 `傳出訊息顏色` 或 `收到訊息顏色`，從選單中挑選。可用顏色：green、cyan、white、yellow、magenta、blue、red，以及 bright 系列：greenBright、cyanBright、whiteBright、yellowBright、magentaBright、blueBright、redBright。

---

## 開啟面板

面板在 session 開始時自動開啟。若不小心關掉，輸入斜線指令重新開啟：

```
/cw
```

---

## Git 分頁說明

Git 分頁讀取的是 **Claude Code 啟動時的工作目錄**（即你執行 `claude` 指令的位置）。在 git repo 外啟動時，分支欄位會顯示「—」。

---

## 技能分頁說明

「累計使用次數」預設不顯示（需個人設定技能計數 CSV 路徑）。「本 session 偵測」透過掃描系統提示關鍵字即時偵測已載入的技能，不需額外設定。

---

## 授權

MIT License — 詳見 LICENSE 檔案
