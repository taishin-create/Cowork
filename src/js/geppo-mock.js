import { geppoStore } from './geppo-store.js';

const WEATHER_VALUE = { sunny: 3, cloudy: 2, rainy: 1 };

function toTotalScore(work, relation, health) {
  const avg = (WEATHER_VALUE[work] + WEATHER_VALUE[relation] + WEATHER_VALUE[health]) / 3;
  // 1〜3 → 1.5〜4.5 にリスケール（Geppo実値レンジ近似）
  return Math.round((1.5 + (avg - 1) * 1.5) * 10) / 10;
}

function toDeviationScore(totalScore) {
  // 簡易：3.0=50, +0.1ごとに+1
  return Math.round(50 + (totalScore - 3.0) * 10);
}

function genResponse(empId, ym, answeredDay, weather, freeComment, extraQuestions, alertStatus = 'none') {
  const total = toTotalScore(weather[0], weather[1], weather[2]);
  return {
    id: `gres-${empId}-${ym}`,
    subjectUserId: empId,
    targetYearMonth: ym,
    answeredAt: `${ym}-${String(answeredDay).padStart(2, '0')}`,
    workScore: weather[0],
    relationScore: weather[1],
    healthScore: weather[2],
    totalScore: total,
    deviationScore: toDeviationScore(total),
    freeComment,
    extraQuestions: extraQuestions || [],
    geppoAlertStatus: alertStatus,
    importedAt: new Date().toISOString(),
  };
}

function genAlert(empId, ym, consecutiveMonths, scoreDelta, commentExcerpt, status = 'triggered') {
  return {
    id: `gal-${empId}-${ym}`,
    subjectUserId: empId,
    targetYearMonth: ym,
    status,
    consecutiveMonths,
    scoreDelta,
    commentExcerpt,
    createdAt: `${ym}-20T03:00:00Z`,
  };
}

// 15ヶ月分の月度キー（2025-03 〜 2026-05）
const MONTHS = [
  '2025-03', '2025-04', '2025-05', '2025-06', '2025-07', '2025-08',
  '2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02',
  '2026-03', '2026-04', '2026-05',
];

// 設問プール（月によって変わる）
const QUESTIONS = {
  '2025-03': [{ id: 'eq-2025-03-01', text: '今期の振り返りで最も成長を感じた点は？' }],
  '2025-06': [{ id: 'eq-2025-06-01', text: '夏に向けて取り組みたい新しいテーマは？' }],
  '2025-09': [{ id: 'eq-2025-09-01', text: '最近のチャレンジは何ですか？' }],
  '2025-12': [{ id: 'eq-2025-12-01', text: '今期の目標達成度を自己評価すると？' }],
  '2026-03': [{ id: 'eq-2025-09-01', text: '最近のチャレンジは何ですか？' }],
  '2026-04': [{ id: 'eq-2026-04-01', text: 'チーム内で困っていることはありますか？' }],
};

export function seedGeppoIfEmpty() {
  if (geppoStore.getAllResponses().length > 0) return;

  const responses = [];
  const alerts = [];

  // ── emp-1 田中 太郎：5月好調、3月にディップ ────────────────
  const tanakaProfile = {
    // ym: [work, relation, health, comment, hasAlert]
    '2025-03': ['sunny', 'sunny', 'sunny', 'Q1終わりで達成感がある。次の挑戦が楽しみ。', false],
    '2025-04': ['sunny', 'sunny', 'sunny', null, false],
    '2025-05': ['sunny', 'sunny', 'sunny', '新Q入りでチームのキックオフ。雰囲気が良い。', false],
    '2025-06': ['sunny', 'sunny', 'cloudy', '夏に向けてアーキテクチャ刷新の話が出ている。期待半分・不安半分。', false],
    '2025-07': ['sunny', 'sunny', 'sunny', null, false],
    '2025-08': ['sunny', 'cloudy', 'sunny', null, false],
    '2025-09': ['sunny', 'sunny', 'sunny', '社外研修への興味が高まっている。', false],
    '2025-10': ['sunny', 'sunny', 'sunny', null, false],
    '2025-11': ['sunny', 'sunny', 'sunny', 'Q3順調。Q4目標について上司と認識合わせ済み。', false],
    '2025-12': ['sunny', 'sunny', 'sunny', '今期目標は120%達成見込み。', false],
    '2026-01': ['sunny', 'sunny', 'cloudy', '新PJの引き継ぎで残業気味。', false],
    '2026-02': ['cloudy', 'cloudy', 'cloudy', '新PJのリードを任されたが、メンバー間の調整で苦戦している。', false],
    '2026-03': ['cloudy', 'cloudy', 'rainy', '新PJのリードでメンバー間の調整に悩んでいる。今月は寝不足が続いた。健康面も心配。', true],
    '2026-04': ['sunny', 'sunny', 'cloudy', 'PJ調整が落ち着いてきた。健康面はまだ完全回復ではない。', false],
    '2026-05': ['sunny', 'sunny', 'cloudy', 'Q2目標達成に向けてチームで連携が取れている。新メンバーのオンボーディングも順調。', false],
  };
  Object.entries(tanakaProfile).forEach(([ym, [w, r, h, c, hasAlert]]) => {
    const qs = QUESTIONS[ym] ? QUESTIONS[ym].map(q => ({
      questionId: q.id,
      questionText: q.text,
      answerText: extraAnswerForTanaka(ym, q.id),
    })) : [];
    const status = hasAlert ? 'triggered' : 'none';
    responses.push(genResponse('emp-1', ym, 15, [w, r, h], c, qs, status));
    if (hasAlert) {
      alerts.push(genAlert('emp-1', ym, 1, -1.2,
        '新PJのリードでメンバー間の調整に悩んでいる。今月は寝不足が続いた…', 'resolved'));
    }
  });

  // ── emp-2 鈴木 花子：安定して中上位 ────────────────
  const suzukiProfile = {
    '2025-03': ['sunny', 'sunny', 'sunny', null, false],
    '2025-04': ['sunny', 'sunny', 'cloudy', '新プロジェクトのリサーチが楽しい。', false],
    '2025-05': ['sunny', 'sunny', 'sunny', null, false],
    '2025-06': ['sunny', 'sunny', 'sunny', 'ユーザーリサーチの企画が通った。', false],
    '2025-07': ['sunny', 'cloudy', 'sunny', null, false],
    '2025-08': ['sunny', 'sunny', 'sunny', null, false],
    '2025-09': ['sunny', 'sunny', 'sunny', null, false],
    '2025-10': ['sunny', 'sunny', 'sunny', 'デザインシステムのプロトタイプ完成。', false],
    '2025-11': ['sunny', 'sunny', 'cloudy', null, false],
    '2025-12': ['sunny', 'sunny', 'sunny', '年末年始でリフレッシュできた。', false],
    '2026-01': ['sunny', 'sunny', 'sunny', null, false],
    '2026-02': ['sunny', 'sunny', 'sunny', null, false],
    '2026-03': ['sunny', 'sunny', 'sunny', null, false],
    '2026-04': ['sunny', 'sunny', 'sunny', 'UXリードへのキャリアパスを上司と相談。前向きに進んでいる。', false],
    '2026-05': ['sunny', 'sunny', 'sunny', null, false],
  };
  Object.entries(suzukiProfile).forEach(([ym, [w, r, h, c, hasAlert]]) => {
    const qs = QUESTIONS[ym] ? QUESTIONS[ym].map(q => ({
      questionId: q.id,
      questionText: q.text,
      answerText: extraAnswerForSuzuki(ym, q.id),
    })) : [];
    responses.push(genResponse('emp-2', ym, 16, [w, r, h], c, qs));
  });

  // ── emp-3 佐藤 次郎：ジリ貧→直近2ヶ月で連続アラート ────────
  const satoProfile = {
    '2025-03': ['sunny', 'sunny', 'sunny', null, false],
    '2025-04': ['sunny', 'sunny', 'cloudy', null, false],
    '2025-05': ['sunny', 'sunny', 'cloudy', null, false],
    '2025-06': ['cloudy', 'sunny', 'cloudy', '営業目標の見直しが入って戸惑い。', false],
    '2025-07': ['cloudy', 'cloudy', 'cloudy', null, false],
    '2025-08': ['sunny', 'sunny', 'cloudy', '大型案件の打診が来た。集中したい。', false],
    '2025-09': ['cloudy', 'sunny', 'cloudy', null, false],
    '2025-10': ['cloudy', 'cloudy', 'cloudy', '失注続きで疲弊している。', false],
    '2025-11': ['sunny', 'cloudy', 'cloudy', null, false],
    '2025-12': ['cloudy', 'cloudy', 'rainy', '体調がすぐれない。年末休めると嬉しい。', false],
    '2026-01': ['cloudy', 'cloudy', 'rainy', null, false],
    '2026-02': ['cloudy', 'cloudy', 'rainy', '案件のプレッシャーで眠れない日が増えている。', false],
    '2026-03': ['rainy', 'cloudy', 'rainy', 'Q2目標達成が見えない。チームに迷惑をかけている気がする。', false],
    '2026-04': ['rainy', 'rainy', 'rainy', '休みを取りたいが、取れる雰囲気ではない。誰に相談していいかわからない。', true],
    '2026-05': ['rainy', 'rainy', 'rainy', '先月から状況が改善していない。', true],
  };
  Object.entries(satoProfile).forEach(([ym, [w, r, h, c, hasAlert]]) => {
    const status = hasAlert ? 'triggered' : 'none';
    responses.push(genResponse('emp-3', ym, 17, [w, r, h], c, [], status));
  });
  alerts.push(genAlert('emp-3', '2026-04', 1, -0.8,
    '休みを取りたいが、取れる雰囲気ではない…', 'in_progress'));
  alerts.push(genAlert('emp-3', '2026-05', 2, 0,
    '先月から状況が改善していない。', 'triggered'));

  // ── emp-4 山本 裕子：全体的に好調 ────────────────
  const yamamotoProfile = {
    '2025-03': ['sunny', 'sunny', 'sunny', null, false],
    '2025-04': ['sunny', 'sunny', 'sunny', '新メンバー受け入れで活気がある。', false],
    '2025-05': ['sunny', 'sunny', 'sunny', null, false],
    '2025-06': ['sunny', 'sunny', 'sunny', null, false],
    '2025-07': ['sunny', 'cloudy', 'sunny', null, false],
    '2025-08': ['sunny', 'sunny', 'sunny', null, false],
    '2025-09': ['sunny', 'sunny', 'sunny', 'マーケPJの成果が出始めている。', false],
    '2025-10': ['sunny', 'sunny', 'sunny', null, false],
    '2025-11': ['sunny', 'sunny', 'cloudy', null, false],
    '2025-12': ['sunny', 'sunny', 'sunny', '年間目標達成。来期も同じテーマで走りたい。', false],
    '2026-01': ['sunny', 'sunny', 'sunny', null, false],
    '2026-02': ['sunny', 'sunny', 'sunny', null, false],
    '2026-03': ['sunny', 'sunny', 'sunny', null, false],
    '2026-04': ['sunny', 'sunny', 'sunny', null, false],
    '2026-05': ['sunny', 'sunny', 'sunny', null, false],
  };
  Object.entries(yamamotoProfile).forEach(([ym, [w, r, h, c, hasAlert]]) => {
    responses.push(genResponse('emp-4', ym, 18, [w, r, h], c, []));
  });

  geppoStore.saveResponses(responses);
  geppoStore.saveAlerts(alerts);
}

function extraAnswerForTanaka(ym, qid) {
  const map = {
    '2025-03': '今期はチームのフロントエンド設計を任されたこと。レビューでも建設的なFBができた。',
    '2025-06': 'マイクロサービス化の調査と、それに合わせた社内勉強会の主催。',
    '2025-09': 'マイクロサービス化の調査を始めた。社外コミュニティへの参加も増やしたい。',
    '2025-12': '90%達成。来期は120%を狙いたい。',
    '2026-03': '新プロジェクトのリードを任された。ただ、メンバー間の調整が想像以上に難しい。',
    '2026-04': 'PJの推進体制を整理して、メンバーの役割分担を明確にした。',
  };
  return map[ym] || '';
}

function extraAnswerForSuzuki(ym, qid) {
  const map = {
    '2025-03': 'デザインシステムの第一弾を導入できたこと。',
    '2025-06': 'ユーザーリサーチを継続的に回す仕組み作り。',
    '2025-09': 'デザインシステムの拡張と、新規プロダクトのUI設計を並行で進めている。',
    '2025-12': 'デザインシステムの基盤は完成。来期はUXリードへの挑戦をしたい。',
    '2026-03': 'UXリードへのキャリアパスを描くために、外部のUXコミュニティへ参加を始めた。',
    '2026-04': 'デザインシステムの運用について、チーム内のコミュニケーション頻度を上げたい。',
  };
  return map[ym] || '';
}
