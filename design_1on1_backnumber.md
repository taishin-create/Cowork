# 設計書：1on1バックナンバー機能

**プロダクト**: Talent Hub（組織・評価AX）  
**機能名**: 1on1バックナンバー  
**作成日**: 2026-05-26  
**ステータス**: Draft v1.0  
**対応要件書**: `requirements_1on1_backnumber.md` v2.0

---

## 1. システム構成

### 1.1 全体アーキテクチャ

```
[外部ツール]                [Talent Hub]
                      ┌──────────────────────────┐
Zoom ──── Webhook ────→│                          │
Google Meet ─ API ───→│  Webhook Receiver        │
Notta ──── Webhook ──→│  (ingestion endpoint)    │
                      │         ↓                │
                      │  Transcript Queue        │
                      │  (ルーティング判定)       │
                      │         ↓                │
                      │  Draft Store             │
                      │  (未処理トレイ)           │
                      │         ↓（記録者が確認） │
                      │  Claude API Call         │
                      │  (サマリ生成)             │
                      │         ↓                │
                      │  OneOnOneRecord (DB)     │
                      │         ↓                │
                      │  Frontend (Next.js)      │
                      └──────────────────────────┘
```

### 1.2 技術スタック

| レイヤー | 採用技術 | 理由 |
|----------|----------|------|
| フロントエンド | Next.js (App Router) | Vercel デプロイ済み環境と統一 |
| バックエンド | Next.js API Routes | フロントと同一リポジトリで管理可能 |
| データベース | PostgreSQL | 全文検索（pg_trgm）・JSONB対応 |
| AI | Claude API（claude-sonnet-4-6） | コスト・性能バランス。日本語精度が高い |
| 認証 | 既存 Talent Hub 認証機構を流用 | ロール情報はここから取得 |
| Webhook受信 | Next.js API Route（/api/webhook/[source]） | 各ツールのWebhookを統一エンドポイントで受信 |

---

## 2. 外部ツール連携設計

### 2.1 連携優先順位（Q-13 設計判断）

3ツールを以下の順序でリリースする。理由は連携の技術的難易度と社内利用頻度のバランスによる。

| 優先度 | ツール | 理由 |
|--------|--------|------|
| 1st | **Zoom** | Webhook APIが成熟しており、トランスクリプト取得が最も安定。企業利用率も高い |
| 2nd | **Notta** | 専用文字起こしツールとして品質が高く、API設計がシンプル |
| 3rd | **Google Meet** | Google Workspace管理者権限が必要で、OAuth設定が複雑。機能制限あり |

> **設計判断**: Phase 1は3ツール同時リリースを目標とするが、Zoom を先行開発のベースラインとする。Google Meet の連携が遅延した場合はZoom+Notta でリリースし、Google Meet を追加する。

### 2.2 各ツールの連携方式

#### Zoom

```
1. Zoom App で Webhook を設定（Event: recording.transcript_completed）
2. POST /api/webhook/zoom を受信
3. Zoom API で transcript ファイルをダウンロード
4. ホスト email をユーザーマスターと照合
5. Draft レコードを生成し、未処理トレイへ
```

| 項目 | 内容 |
|------|------|
| 認証 | Webhook Secret Token（HMAC-SHA256で検証） |
| 取得データ | host_email, participant_emails, start_time, duration, transcript_download_url |
| 注意点 | 文字起こし機能は Zoom の有料プランが必要 |

#### Notta

```
1. Notta Webhook を設定（Event: transcription.completed）
2. POST /api/webhook/notta を受信
3. Notta API で transcript テキストを取得
4. 作成者 email をユーザーマスターと照合
5. Draft レコードを生成し、未処理トレイへ
```

| 項目 | 内容 |
|------|------|
| 認証 | API Key（Authorization ヘッダー） |
| 取得データ | owner_email, participants, created_at, transcript_text |
| 注意点 | Notta の共有設定によっては参加者情報が取れない場合あり |

#### Google Meet

```
1. Google Workspace Admin で Meet の書き起こし保存を有効化
2. 書き起こしは Google Drive に自動保存される
3. Google Drive Webhook（Push Notifications）で変更を検知
4. Drive API で transcript ファイルを取得
5. ミーティング開催者 email をユーザーマスターと照合
6. Draft レコードを生成し、未処理トレイへ
```

| 項目 | 内容 |
|------|------|
| 認証 | Google OAuth 2.0（Service Account） |
| 取得データ | organizer_email, participants, start_time, transcript（Google Docs形式） |
| 注意点 | Google Workspace Business Standard 以上が必要 |

### 2.3 ルーティング判定ロジック

```
受信トランスクリプト
      ↓
ホスト/作成者のメールアドレスを取得
      ↓
Talent Hubユーザーマスターと照合
      ↓（一致した場合）
そのユーザーのロールを確認
      ├─ レコーダー権限あり（マネージャー/役員/人事）→ そのユーザーの未処理トレイへ
      └─ レコーダー権限なし（一般従業員がホストだった場合）→ 人事ロールの未処理トレイへ
      ↓（一致しない場合）
人事ロールの未処理トレイへ（フォールバック）
```

---

## 3. Claude API 設計

### 3.1 使用モデル

`claude-sonnet-4-6`（claude-sonnet-4-6）

- 日本語の文章理解・要約精度が高い
- コスト・レイテンシのバランスが良い
- 30秒以内の応答目標に対して十分なスループット

### 3.2 AIサマリ固定テンプレート（Q-11 設計判断）

査定・FB面談での活用を主眼に、以下の4セクションで固定する。

| セクション | 用途 | 出力形式 |
|------------|------|----------|
| 【主なトピック】 | 何を話したか | 箇条書き（3〜5項目） |
| 【本人の状況・コンディション】 | 気になった言動・状態 | 箇条書き（1〜3項目）。特になければ「特記なし」 |
| 【成長・取り組み】 | 能力開発・挑戦・実績 | 箇条書き（1〜3項目）。特になければ「特記なし」 |
| 【次回フォローポイント】 | 次の面談で確認すること | 箇条書き（1〜3項目）。なければ省略可 |

> **設計判断**: 「本人の感情・心理状態」を独立セクションとせず「状況・コンディション」に統合した。理由は、感情の読み取り精度が低い場合に誤解を招くリスクがあるため、客観的な状況記述に留める方が安全と判断。

### 3.3 プロンプト設計

#### System Prompt

```
あなたは人事担当者のアシスタントです。
1on1面談の文字起こしテキストを読み、マネージャーや人事が査定・フィードバック面談の準備に使えるサマリを生成してください。

以下のルールに従ってください。
- 必ず日本語で出力する
- 事実・発言内容に基づいて書く。推測や評価は加えない
- 各セクションは箇条書きで簡潔に（1項目1〜2文）
- 特記事項がない場合は「特記なし」と記載する
- 出力は必ず指定のJSON形式で返す

出力形式:
{
  "topics": ["トピック1", "トピック2", ...],
  "condition": ["状況・コンディション1", ...],
  "growth": ["成長・取り組み1", ...],
  "followups": ["フォローポイント1", ...],
  "keywords": ["キーワード1", "キーワード2", ...]  // 3〜5件
}
```

#### User Prompt テンプレート

```
以下は {{meeting_date}} に実施した面談の文字起こしです。
面談種別: {{meeting_type}}

---
{{transcript}}
---

上記の文字起こしをもとに、サマリを生成してください。
```

### 3.4 API 呼び出し仕様

```typescript
const response = await anthropic.messages.create({
  model: "claude-sonnet-4-6",
  max_tokens: 1024,
  system: SYSTEM_PROMPT,
  messages: [
    { role: "user", content: userPrompt }
  ]
});
```

- **max_tokens**: 1,024（サマリ出力は十分）
- **タイムアウト**: 30秒
- **エラー時**: リトライ最大2回。失敗時は手動入力モードにフォールバック
- **文字起こしが長い場合**: 20,000文字（約10,000トークン）まではSonnetのコンテキスト内。超過分はトランケートしてAPIに送信し、注記を付与する

---

## 4. データベース設計

### 4.1 テーブル定義

#### one_on_one_records

```sql
CREATE TABLE one_on_one_records (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_user_id   UUID NOT NULL REFERENCES users(id),
  recorder_user_id  UUID NOT NULL REFERENCES users(id),
  meeting_type      TEXT NOT NULL CHECK (meeting_type IN ('manager_1on1', 'yomoyama', 'diagonal', 'other')),
  meeting_date      DATE NOT NULL,
  source            TEXT NOT NULL CHECK (source IN ('zoom', 'google_meet', 'notta', 'manual')),
  status            TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  transcript        TEXT,                          -- 文字起こし原文（最大20,000文字）
  summary_topics    TEXT[],                        -- 【主なトピック】
  summary_condition TEXT[],                        -- 【本人の状況・コンディション】
  summary_growth    TEXT[],                        -- 【成長・取り組み】
  summary_followups TEXT[],                        -- 【次回フォローポイント】
  memo              TEXT,                          -- 手書きメモ
  memo_updated_by   UUID REFERENCES users(id),
  memo_updated_at   TIMESTAMPTZ,
  tags              TEXT[] NOT NULL DEFAULT '{}',  -- キーワードタグ
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at        TIMESTAMPTZ                    -- 論理削除
);

-- インデックス
CREATE INDEX idx_oor_subject_date ON one_on_one_records(subject_user_id, meeting_date DESC)
  WHERE deleted_at IS NULL AND status = 'published';
CREATE INDEX idx_oor_recorder ON one_on_one_records(recorder_user_id)
  WHERE deleted_at IS NULL;
CREATE INDEX idx_oor_status ON one_on_one_records(status)
  WHERE deleted_at IS NULL;
CREATE INDEX idx_oor_tags ON one_on_one_records USING GIN(tags);

-- 全文検索用インデックス（サマリ本文）
CREATE INDEX idx_oor_fts ON one_on_one_records
  USING GIN(to_tsvector('japanese',
    coalesce(array_to_string(summary_topics, ' '), '') || ' ' ||
    coalesce(array_to_string(summary_condition, ' '), '') || ' ' ||
    coalesce(array_to_string(summary_growth, ' '), '') || ' ' ||
    coalesce(array_to_string(summary_followups, ' '), '')
  ));
```

#### audit_logs

```sql
CREATE TABLE audit_logs (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  record_id         UUID REFERENCES one_on_one_records(id),
  operator_user_id  UUID NOT NULL REFERENCES users(id),
  action            TEXT NOT NULL CHECK (action IN ('create', 'update', 'delete', 'view', 'publish')),
  diff              JSONB,   -- 変更前後の差分（update時のみ）
  operated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_al_record ON audit_logs(record_id, operated_at DESC);
CREATE INDEX idx_al_operator ON audit_logs(operator_user_id, operated_at DESC);
```

#### recorder_permissions（マネージャーの手動付与権限）

```sql
CREATE TABLE recorder_permissions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recorder_id     UUID NOT NULL REFERENCES users(id),  -- 閲覧を許可されたマネージャー
  subject_id      UUID NOT NULL REFERENCES users(id),  -- 閲覧できる従業員
  granted_by      UUID NOT NULL REFERENCES users(id),  -- 権限を付与した管理者
  granted_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at      TIMESTAMPTZ,                         -- 剥奪日時（NULLは有効）
  UNIQUE(recorder_id, subject_id)
);
```

### 4.2 権限チェック設計

すべてのデータアクセスは以下のヘルパー関数を通して行い、APIレベルで制御する。

```typescript
function canViewRecord(
  currentUser: User,
  record: OneOnOneRecord
): boolean {
  // 従業員本人は閲覧不可
  if (currentUser.id === record.subjectUserId) return false;

  // 役員・人事ロールは全員閲覧可
  if (['executive', 'hr'].includes(currentUser.role)) return true;

  // マネージャーは手動付与された従業員の記録のみ
  if (currentUser.role === 'manager') {
    return hasRecorderPermission(currentUser.id, record.subjectUserId);
  }

  return false;
}
```

---

## 5. 画面・コンポーネント設計

### 5.1 ルーティング構成

```
/1on1                          # メインビュー（対象者セレクタ付き）
/1on1/[userId]                 # 特定従業員のアーカイブ
/1on1/inbox                    # 未処理トレイ
/1on1/inbox/[draftId]          # 確認・登録画面
/1on1/[userId]/[recordId]      # レコード詳細
/employees/[userId]            # 従業員プロフィール（タブ：1on1履歴）
```

### 5.2 主要コンポーネント

| コンポーネント | 役割 |
|----------------|------|
| `PersonSelector` | 対象従業員を選択するドロップダウン（権限範囲内の従業員のみ表示） |
| `KeywordTrend` | 人別／全体俯瞰のトレンドタグ表示。集計期間切り替え付き |
| `RecordTimeline` | 月別グルーピング付きの時系列一覧 |
| `RecordCard` | 1件のサマリカード（展開/折りたたみ、文字起こし表示） |
| `SearchBar` | キーワード検索＋絞り込みフィルター |
| `InboxList` | 未処理ドラフト一覧 |
| `DraftReviewForm` | 確認・登録画面（対象者指定→AIサマリ生成→編集→公開） |
| `SummaryEditor` | AIサマリの4セクション編集UI |
| `MemoField` | 手書きメモ欄（保存者・更新日時付き） |

---

## 6. キーワードトレンド集計設計

### 6.1 人別トレンド

```sql
-- 特定従業員の直近N日間の頻出タグ上位5件
SELECT tag, COUNT(*) as count
FROM one_on_one_records,
     UNNEST(tags) AS tag
WHERE subject_user_id = :userId
  AND meeting_date >= CURRENT_DATE - INTERVAL ':days days'
  AND status = 'published'
  AND deleted_at IS NULL
GROUP BY tag
ORDER BY count DESC
LIMIT 5;
```

### 6.2 全体俯瞰トレンド

```sql
-- 閲覧権限範囲内の全従業員の頻出タグ上位5件
SELECT tag, COUNT(*) as count
FROM one_on_one_records,
     UNNEST(tags) AS tag
WHERE subject_user_id = ANY(:accessibleUserIds)  -- 権限フィルター
  AND meeting_date >= CURRENT_DATE - INTERVAL ':days days'
  AND status = 'published'
  AND deleted_at IS NULL
GROUP BY tag
ORDER BY count DESC
LIMIT 5;
```

---

## 7. API エンドポイント設計

| メソッド | エンドポイント | 説明 |
|----------|----------------|------|
| POST | `/api/webhook/zoom` | Zoom Webhookの受信 |
| POST | `/api/webhook/notta` | Notta Webhookの受信 |
| POST | `/api/webhook/google-meet` | Google Meet変更通知の受信 |
| GET | `/api/1on1/records?subjectId=&page=` | レコード一覧取得（権限フィルター込み） |
| POST | `/api/1on1/records` | レコード手動作成（ドラフト） |
| GET | `/api/1on1/records/[id]` | レコード詳細取得 |
| PATCH | `/api/1on1/records/[id]` | レコード更新（サマリ編集・メモ更新） |
| DELETE | `/api/1on1/records/[id]` | レコード論理削除 |
| POST | `/api/1on1/records/[id]/publish` | ドラフトを公開 |
| POST | `/api/1on1/ai/summarize` | Claude APIでサマリ生成 |
| GET | `/api/1on1/inbox` | 未処理ドラフト一覧取得 |
| GET | `/api/1on1/trends?subjectId=&scope=&days=` | キーワードトレンド取得 |
| GET | `/api/1on1/search?q=&subjectId=&type=&from=&to=` | 全文検索 |

---

## 8. 設計判断の記録

| # | 判断内容 | 選択 | 理由 |
|---|----------|------|------|
| D-01 | サマリのDB保存形式 | TEXT[]（セクション別配列）vs TEXT（単一文字列） | **TEXT[]を選択**。セクション別に分けて格納することで、将来的なセクション単位の検索・分析が可能になるため |
| D-02 | 外部連携の優先順位 | Zoom → Notta → Google Meet | Zoomが最も企業導入率が高くAPIが安定。Google MeetはWorkspace管理者権限が必要で設定が複雑なため後回し |
| D-03 | Claude モデル選定 | claude-sonnet-4-6 | 日本語精度・コスト・レイテンシのバランスで最適。Opusはコスト過多、Haikuは日本語品質が不十分 |
| D-04 | AIサマリテンプレートのセクション数 | 4セクション | 5以上にすると出力の粒度が細かくなりすぎて査定準備での読み込みに時間がかかる。4が最小有効構成 |
| D-05 | 全文検索の実装 | pg_trgm / tsvector | 外部検索エンジン（Elasticsearch等）は運用コストが高い。PostgreSQLの全文検索で当面は十分 |
| D-06 | ルーティング不一致時のフォールバック | 人事ロールの未処理トレイへ振り分け | 記録が迷子になるよりも、人事が一次受けして手動アサインする運用の方が安全 |

---

## 9. 残課題（設計フェーズ以降で対応）

| # | 内容 | 対応フェーズ |
|---|------|-------------|
| R-01 | Google Meet の具体的な Webhook 設定手順（Google Workspace管理者との調整が必要） | 実装フェーズ |
| R-02 | 未処理ドラフトの期限切れ通知の送信先・手段（メール / Slack / アプリ内通知） | 実装フェーズ |
| R-03 | Geppoとのコンディションダッシュボード統合設計 | フェーズ2 |
| R-04 | 組織図データ取込による権限自動付与の設計 | フェーズ2 |
