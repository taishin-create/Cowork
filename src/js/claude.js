const SYSTEM_PROMPT = `あなたは人事担当者のアシスタントです。
1on1面談の文字起こしテキストを読み、マネージャーや人事が査定・フィードバック面談の準備に使えるサマリを生成してください。

ルール:
- 必ず日本語で出力する
- 事実・発言内容に基づいて書く。推測や評価は加えない
- 各セクションは箇条書きで簡潔に（1項目1〜2文）
- 特記事項がない場合は配列に "特記なし" の1要素を入れる
- 出力は必ず指定のJSON形式で返す。JSONのみを返し、前後に余分なテキストを入れない

出力形式:
{
  "topics": ["トピック1", "トピック2"],
  "condition": ["状況・コンディション1"],
  "growth": ["成長・取り組み1"],
  "followups": ["フォローポイント1"],
  "keywords": ["キーワード1", "キーワード2", "キーワード3"]
}`;

export async function generateSummary(transcript, meetingType, apiKey) {
  const typeLabels = {
    manager_1on1: '上長との定例',
    yomoyama: 'よもやま',
    diagonal: '斜めの壁打ち',
    other: 'その他'
  };

  const userPrompt = `以下は${typeLabels[meetingType] || meetingType}の面談の文字起こしです。
サマリを生成してください。

---
${transcript.slice(0, 15000)}
---`;

  const res = await fetch('/api/summarize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ system: SYSTEM_PROMPT, user: userPrompt, apiKey }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `APIエラー: ${res.status}`);
  }

  const data = await res.json();
  const text = data.content?.[0]?.text || '';

  // Extract JSON from response
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('サマリの解析に失敗しました');
  return JSON.parse(match[0]);
}
