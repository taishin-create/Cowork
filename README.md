# Talent Hub — プロトタイプ

組織・評価AXプラットフォームのプロトタイプ。**フェーズ1**として以下2機能をモックデータで実装している。

- **1on1バックナンバー**: 面談記録のAIサマリ・人別アーカイブ・キーワードトレンド
- **Geppoビューアー**: Geppoのコンディションサーベイ回答を人別タブで時系列閲覧

## 構成

- フロント: Vanilla JavaScript + ES Modules（ビルドなし）
- データ永続化: ブラウザ localStorage
- AI要約: Claude API（Vercel Functions 経由でプロキシ）

```
.
├── src/                 # 静的ファイル（Vercel公開ルート）
│   ├── index.html
│   ├── css/style.css
│   └── js/              # モジュール群
│       ├── app.js               # ルーター
│       ├── store.js             # 1on1ストア
│       ├── ui.js                # 1on1 UI
│       ├── mock.js              # 1on1モック
│       ├── claude.js            # Claude API クライアント
│       ├── geppo-store.js       # Geppoストア
│       ├── geppo-ui.js          # Geppo UI
│       └── geppo-mock.js        # Geppoモック
├── api/
│   └── summarize.py     # Vercel Function: /api/summarize
├── docs/                # 要件・設計書（Vercel非公開）
├── server.py            # ローカル開発用サーバー
├── vercel.json
└── .vercelignore
```

## ローカル起動

```bash
python3 server.py
# → http://localhost:8787
```

## デプロイ

Vercel に Git 連携でデプロイされる。`vercel.json` の `outputDirectory: "src"` により、`docs/` と `Geppo/` は配信対象外。

`/api/summarize` を使うには Vercel 環境変数 `ANTHROPIC_API_KEY` を設定する（フロントの設定画面からの個別入力でも可）。

## ルーティング

| Hash | 内容 |
|------|------|
| `#/inbox` | 1on1 未処理トレイ |
| `#/person/:empId` | 人別ビュー（1on1タブ） |
| `#/person/:empId/geppo` | 人別ビュー（Geppoタブ） |
| `#/geppo` | Geppo人別カード一覧 |
| `#/geppo/alerts` | Geppoアラート一覧 |
| `#/settings` | API キー設定など |

## 注意

本プロトタイプのモックデータは架空の人物・組織情報。実データは扱わない。
