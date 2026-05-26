# 設計メモ：Geppoビューアー機能（プロトタイプ A案）

**対象**: [要件定義書 v2.0](./requirements_geppo_viewer.md) の **コア最小（人別Geppoタブ＋アラート一覧）**
**スコープ外**: 全社ダッシュボード／退職者処理／API連携／実通知

---

## 1. ファイル構成（追加・変更）

```
src/
├── index.html                  # 変更なし
├── css/
│   └── style.css               # ★追記（Geppo関連クラス）
└── js/
    ├── app.js                  # ★変更（ルーター・グローバルハンドラ拡張）
    ├── store.js                # 変更なし
    ├── ui.js                   # ★変更（サイドバー拡張、プロフィールヘッダー共通化）
    ├── mock.js                 # 変更なし
    ├── claude.js               # 変更なし
    ├── geppo-store.js          # ★新規（Geppoデータの永続化層）
    ├── geppo-mock.js           # ★新規（モックデータ生成）
    └── geppo-ui.js             # ★新規（Geppo UI 描画）
```

## 2. データモデル（localStorage キー）

| キー | 内容 |
|------|------|
| `th_geppo_responses` | 月次回答の配列。各要素は `GeppoResponse` |
| `th_geppo_alerts` | Geppo由来アラートの配列。各要素は `GeppoAlert` |

### GeppoResponse

```js
{
  id: 'gres-{empId}-{YYYY-MM}',
  subjectUserId: 'emp-1',
  targetYearMonth: '2026-05',         // YYYY-MM
  answeredAt: '2026-05-15',
  workScore: 'sunny',                  // sunny | cloudy | rainy
  relationScore: 'sunny',
  healthScore: 'cloudy',
  totalScore: 4.2,                     // 3軸の平均（晴3/曇2/雨1で換算）
  deviationScore: 55,
  freeComment: 'Q2目標達成に向けて…',  // 任意、null許容
  extraQuestions: [                    // 設問配列
    { questionId: 'eq-2026-05-01', questionText: '最近のチャレンジは？', answerText: '…' }
  ],
  geppoAlertStatus: 'none',            // none | triggered | in_progress | resolved
  importedAt: '2026-05-26T03:00:00Z',
}
```

### GeppoAlert

```js
{
  id: 'gal-{empId}-{YYYY-MM}',
  subjectUserId: 'emp-1',
  targetYearMonth: '2026-03',
  status: 'triggered',                 // triggered | in_progress | resolved
  consecutiveMonths: 1,
  scoreDelta: -0.5,                    // 前月比
  commentExcerpt: '新PJのリードで…',
  createdAt: '2026-03-20T03:00:00Z',
}
```

## 3. ルーティング追加

| Hash | 描画 |
|------|------|
| `#/person/:empId` | 既存：1on1履歴タブ |
| **`#/person/:empId/geppo`** | 新規：Geppoタブ（人別ビュー） |
| **`#/person/:empId/geppo?month=2026-05`** | 新規：Geppoタブ＋月度詳細パネル展開 |
| **`#/geppo/alerts`** | 新規：Geppoアラート一覧（全社） |

サイドバーには新たに「Geppo」セクションを設け、アラート一覧へのリンクを追加する。

## 4. 主要関数

### `geppo-store.js`

```js
geppoStore.getResponses(empId)               // 月次回答（新しい順）
geppoStore.getResponseByMonth(empId, ym)
geppoStore.getAlerts(empId?)                 // empId省略=全員
geppoStore.upsertResponse(response)
geppoStore.upsertAlert(alert)
geppoStore.seedIfEmpty()                     // mock 投入トリガー
```

### `geppo-ui.js`

```js
renderPersonGeppoView(empId, monthQuery?)    // タブ全体
renderGeppoSummaryCard(empId, responses)     // サマリカード（最上段）
renderGeppoTrendChart(responses)             // 折れ線（SVG, 12ヶ月）
renderGeppoHeatmap(responses, alerts)        // ヒートマップ（折りたたみ）
renderGeppoFreeCommentTimeline(responses)
renderGeppoExtraQuestionArchive(responses)
renderGeppoMonthDetail(empId, ym)            // 右スライドインパネル
renderGeppoAlertList()                       // アラート一覧画面
renderPersonHeader(empId, activeTab)         // 共通プロフィールヘッダー＋タブナビ
```

### 既存 `ui.js` の小改修

- `renderPersonView` 冒頭に `renderPersonHeader(empId, '1on1')` を呼び、タブナビを表示
- `renderSidebar` に「Geppo」セクション（アラート一覧リンク＋アラート件数バッジ）を追加

## 5. モックデータ仕様（geppo-mock.js）

既存4名 (emp-1〜emp-4) に対して **直近15ヶ月分** の回答を生成。

- **emp-1 田中 太郎**: 5月好調 → 3月にディップ（仕事⛅対人⛅健康🌧️、総合2.8、コメント「新PJのリードで…」）。3月にGeppoアラート発生
- **emp-2 鈴木 花子**: 安定して中上位。4月にUXリードの追加質問への回答あり
- **emp-3 佐藤 次郎**: ジリ貧傾向。最近2ヶ月でアラート2件（連続）
- **emp-4 山本 裕子**: 全体的に好調

追加質問は月によって設問が変わる（最大2問/月）。たまに同じ設問が3ヶ月後に再出題される。

## 6. アイコン・スコア換算

| 天気 | アイコン | 数値換算 |
|------|----------|----------|
| sunny | ☀️ | 3 |
| cloudy | ⛅ | 2 |
| rainy | 🌧️ | 1 |

総合スコアは「(work+relation+health)/3」を1〜3 → 1〜5にリスケール（Geppoの実値レンジに近づける近似）。

## 7. CSS スタイル方針

- 既存のカードベースのデザイン（白カード＋影＋ヘッダ）を踏襲
- ヒートマップは CSS Grid で12列×7行
- 折れ線グラフは Pure SVG（外部依存追加なし）
- スライドインパネルは既存にないので新規（`position: fixed; right: 0; transform: translateX(...)`）

## 8. プロトタイプの簡略化（要件書からの省略）

| 要件書 | プロトタイプでの扱い |
|---|---|
| 権限制御 | ハードコード：閲覧者を「人事」固定として全員閲覧可 |
| 通知 | 擬似トースト（Slack/メール送信は無し） |
| API連携 | モックデータで代替 |
| 全社ダッシュボード | 未実装（B案で追加予定） |
| 退職者処理 | 未実装 |
| 監査ログ | 未実装（コンソールログでの簡易記録のみ） |
| 検索ハイライト | 未実装（フィルタのみ） |

## 9. 設計判断の記録

- **タブ実装**：既存の `renderPersonView` を壊さず、共通の `renderPersonHeader` を抜き出してタブナビを共通化。Hash ベースで `/geppo` サブパスを使うことでルーティングが直感的になる
- **折れ線グラフはSVG手書き**：Chart.js 等を入れると依存が増えるため。総合スコア折れ線は座標計算が単純（12ヶ月×1系列）なので外部ライブラリ不要
- **モックデータの「変化」演出**：要件書の核心は「変化に気づく」こと。モックデータでは emp-1 と emp-3 に明確な変化（ディップ・連続悪化）を仕込み、サマリカード・アラート一覧で動作が確認できるようにする
