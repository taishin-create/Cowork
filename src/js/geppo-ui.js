import { store } from './store.js';
import { geppoStore } from './geppo-store.js';

const WEATHER_ICONS = { sunny: '☀️', cloudy: '⛅', rainy: '🌧️' };
const WEATHER_LABELS = { sunny: '晴れ', cloudy: '曇り', rainy: '雨' };
const WEATHER_CLASS = { sunny: 'weather-sunny', cloudy: 'weather-cloudy', rainy: 'weather-rainy' };

const ALERT_STATUS_LABELS = {
  triggered: '対応待ち',
  in_progress: '対応中',
  resolved: '対応済み',
  none: 'なし',
};

function $(id) { return document.getElementById(id); }

function formatYearMonth(ym) {
  const [y, m] = ym.split('-');
  return `${y}年${parseInt(m, 10)}月度`;
}

function formatScoreDelta(delta) {
  if (delta === null || delta === undefined) return '';
  if (delta > 0) return `<span class="delta-up">▲${delta.toFixed(2)}</span>`;
  if (delta < 0) return `<span class="delta-down">▼${Math.abs(delta).toFixed(2)}</span>`;
  return `<span class="delta-flat">━</span>`;
}

function calcBenchmarks(empId, latestYm) {
  const all = geppoStore.getResponses(empId);
  // 前年同月
  const [y, m] = latestYm.split('-');
  const prevYearYm = `${parseInt(y, 10) - 1}-${m}`;
  const prevYear = all.find(r => r.targetYearMonth === prevYearYm);
  // 入社時平均（保有データの最も古い3ヶ月の平均）
  const sorted = all.slice().sort((a, b) => a.targetYearMonth.localeCompare(b.targetYearMonth));
  const earliest = sorted.slice(0, 3);
  const earliestAvg = earliest.length
    ? earliest.reduce((sum, r) => sum + r.totalScore, 0) / earliest.length
    : null;
  return {
    prevYear: prevYear ? prevYear.totalScore : null,
    earliestAvg: earliestAvg ? Math.round(earliestAvg * 10) / 10 : null,
  };
}

// ─────────────────────────────────────────────────────────────────
// プロフィールヘッダー＋タブナビ（1on1タブと共通化）
// ─────────────────────────────────────────────────────────────────
export function renderPersonHeader(empId, activeTab = 'oneonone') {
  const emp = store.getEmployees().find(e => e.id === empId);
  if (!emp) return '';
  return `
    <div class="page-header">
      <div class="person-header">
        <div class="person-avatar-lg">${emp.name[0]}</div>
        <div>
          <h1 class="page-title">${emp.name}</h1>
          <div class="person-meta">${emp.dept} / ${emp.role}</div>
        </div>
      </div>
    </div>
    <div class="profile-tabs">
      <a href="#/person/${empId}" class="profile-tab ${activeTab === 'oneonone' ? 'active' : ''}">📋 1on1履歴</a>
      <a href="#/person/${empId}/geppo" class="profile-tab ${activeTab === 'geppo' ? 'active' : ''}">📊 Geppo</a>
      <span class="profile-tab disabled" title="フェーズ2予定">🎯 WCM</span>
      <span class="profile-tab disabled" title="フェーズ2予定">📝 評価</span>
    </div>
  `;
}

// ─────────────────────────────────────────────────────────────────
// 人別 Geppo ビュー（タブ全体）
// ─────────────────────────────────────────────────────────────────
export function renderPersonGeppoView(empId, monthQuery = null) {
  const emp = store.getEmployees().find(e => e.id === empId);
  if (!emp) { $('main-content').innerHTML = '<div class="empty">従業員が見つかりません</div>'; return; }

  const responses = geppoStore.getResponses(empId);
  const alerts = geppoStore.getAlerts(empId);

  if (!responses.length) {
    $('main-content').innerHTML = `
      ${renderPersonHeader(empId, 'geppo')}
      <div class="empty">${emp.name}さんのGeppo回答データはまだありません</div>
    `;
    return;
  }

  $('main-content').innerHTML = `
    ${renderPersonHeader(empId, 'geppo')}
    ${renderGeppoSummaryCard(empId, responses, alerts)}
    ${renderGeppoTrendChart(responses, alerts)}
    ${renderGeppoHeatmap(empId, responses, alerts)}
    ${renderGeppoFreeCommentTimeline(empId, responses, alerts)}
    ${renderGeppoExtraQuestionArchive(responses)}
    ${monthQuery ? renderMonthDetailPanel(empId, monthQuery) : ''}
  `;
}

// ─────────────────────────────────────────────────────────────────
// サマリカード
// ─────────────────────────────────────────────────────────────────
function renderGeppoSummaryCard(empId, responses, alerts) {
  const latest = responses[0];
  const prev = responses[1];
  const delta = prev ? Math.round((latest.totalScore - prev.totalScore) * 100) / 100 : null;
  const bench = calcBenchmarks(empId, latest.targetYearMonth);

  const activeAlert = alerts.find(a => a.status === 'triggered' || a.status === 'in_progress');
  const commentExcerpt = latest.freeComment
    ? latest.freeComment.length > 80
      ? latest.freeComment.slice(0, 80) + '…'
      : latest.freeComment
    : null;

  return `
    <div class="geppo-summary-card ${activeAlert ? 'has-alert' : ''}">
      <div class="summary-header">
        <div class="summary-title">
          <span class="summary-label">最新コンディション</span>
          <span class="summary-month">${formatYearMonth(latest.targetYearMonth)}</span>
        </div>
        ${activeAlert ? `<div class="alert-badge-lg" onclick="window.openGeppoMonth('${empId}','${activeAlert.targetYearMonth}')">⚠️ アラート発生中（${ALERT_STATUS_LABELS[activeAlert.status]}）</div>` : ''}
      </div>

      <div class="summary-weather">
        <div class="weather-item ${WEATHER_CLASS[latest.workScore]}">
          <div class="weather-label">仕事の満足度</div>
          <div class="weather-icon">${WEATHER_ICONS[latest.workScore]}</div>
          <div class="weather-text">${WEATHER_LABELS[latest.workScore]}</div>
        </div>
        <div class="weather-item ${WEATHER_CLASS[latest.relationScore]}">
          <div class="weather-label">職場の人間関係</div>
          <div class="weather-icon">${WEATHER_ICONS[latest.relationScore]}</div>
          <div class="weather-text">${WEATHER_LABELS[latest.relationScore]}</div>
        </div>
        <div class="weather-item ${WEATHER_CLASS[latest.healthScore]}">
          <div class="weather-label">健康</div>
          <div class="weather-icon">${WEATHER_ICONS[latest.healthScore]}</div>
          <div class="weather-text">${WEATHER_LABELS[latest.healthScore]}</div>
        </div>
      </div>

      <div class="summary-score-row">
        <div class="score-block">
          <div class="score-label">総合スコア</div>
          <div class="score-value">${latest.totalScore.toFixed(1)}</div>
          <div class="score-delta">${formatScoreDelta(delta)}</div>
        </div>
        <div class="score-block">
          <div class="score-label">偏差値</div>
          <div class="score-value">${latest.deviationScore}</div>
        </div>
        <div class="benchmark-block">
          <div class="benchmark-row"><span class="benchmark-label">前年同月</span><span class="benchmark-value">${bench.prevYear !== null ? bench.prevYear.toFixed(1) : '—'}</span></div>
          <div class="benchmark-row"><span class="benchmark-label">入社時平均</span><span class="benchmark-value">${bench.earliestAvg !== null ? bench.earliestAvg.toFixed(1) : '—'}</span></div>
        </div>
      </div>

      ${commentExcerpt ? `
        <div class="summary-comment">
          <span class="comment-icon">📝</span>
          <span class="comment-label">直近コメント</span>
          <span class="comment-text">「${commentExcerpt}」</span>
          <a class="comment-link" href="#comment-timeline">全文を見る ↓</a>
        </div>
      ` : `
        <div class="summary-comment empty-comment">
          <span class="comment-icon">📝</span>
          <span class="comment-text-muted">直近月度はコメントなし</span>
        </div>
      `}
    </div>
  `;
}

// ─────────────────────────────────────────────────────────────────
// 折れ線（SVG）
// ─────────────────────────────────────────────────────────────────
function renderGeppoTrendChart(responses, alerts) {
  const data = responses.slice(0, 12).reverse(); // 12ヶ月、古い→新しい
  if (data.length < 2) return '';

  const width = 800;
  const height = 200;
  const padX = 50;
  const padY = 30;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const yMin = 1.0;
  const yMax = 5.0;
  const stepX = data.length > 1 ? innerW / (data.length - 1) : 0;

  const points = data.map((r, i) => {
    const x = padX + stepX * i;
    const y = padY + innerH - ((r.totalScore - yMin) / (yMax - yMin)) * innerH;
    return { x, y, r };
  });

  const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  const yTicks = [1, 2, 3, 4, 5];
  const alertMonths = new Set(alerts.map(a => a.targetYearMonth));

  return `
    <div class="geppo-trend-section">
      <div class="section-header">
        <h2 class="section-title">📈 コンディション推移（直近12ヶ月）</h2>
      </div>
      <div class="trend-chart-wrapper">
        <svg viewBox="0 0 ${width} ${height}" class="trend-chart">
          ${yTicks.map(t => {
            const y = padY + innerH - ((t - yMin) / (yMax - yMin)) * innerH;
            return `
              <line x1="${padX}" y1="${y}" x2="${width - padX}" y2="${y}" class="grid-line"/>
              <text x="${padX - 8}" y="${y + 4}" class="grid-label" text-anchor="end">${t}</text>
            `;
          }).join('')}
          <path d="${pathD}" class="trend-line"/>
          ${points.map(p => {
            const isAlert = alertMonths.has(p.r.targetYearMonth);
            return `
              <circle cx="${p.x}" cy="${p.y}" r="${isAlert ? 6 : 4}" class="${isAlert ? 'point-alert' : 'point-normal'}" onclick="window.openGeppoMonth('${p.r.subjectUserId}','${p.r.targetYearMonth}')"/>
              <title>${formatYearMonth(p.r.targetYearMonth)}: ${p.r.totalScore.toFixed(1)}</title>
            `;
          }).join('')}
          ${points.map((p, i) => {
            const [_, m] = p.r.targetYearMonth.split('-');
            return `<text x="${p.x}" y="${height - 8}" class="x-label" text-anchor="middle">${parseInt(m, 10)}月</text>`;
          }).join('')}
        </svg>
      </div>
    </div>
  `;
}

// ─────────────────────────────────────────────────────────────────
// ヒートマップ（折りたたみ）
// ─────────────────────────────────────────────────────────────────
function renderGeppoHeatmap(empId, responses, alerts) {
  const data = responses.slice(0, 12).reverse();
  const alertMonths = new Set(alerts.map(a => a.targetYearMonth));

  const months = data.map(r => r.targetYearMonth);
  const monthHeaders = months.map(ym => {
    const [, m] = ym.split('-');
    return `<th class="month-header-cell">${parseInt(m, 10)}月</th>`;
  }).join('');

  const renderWeatherRow = (label, key) => `
    <tr>
      <th class="row-label">${label}</th>
      ${data.map(r => `
        <td class="heatmap-cell ${WEATHER_CLASS[r[key]]}" onclick="window.openGeppoMonth('${empId}','${r.targetYearMonth}')" title="${formatYearMonth(r.targetYearMonth)}: ${WEATHER_LABELS[r[key]]}">
          <span class="cell-icon">${WEATHER_ICONS[r[key]]}</span>
        </td>
      `).join('')}
    </tr>
  `;

  return `
    <details class="geppo-heatmap-section">
      <summary class="heatmap-summary">
        <h2 class="section-title-inline">🗓️ 詳細ヒートマップ（直近12ヶ月）</h2>
        <span class="hint">クリックで展開</span>
      </summary>
      <div class="heatmap-wrapper">
        <table class="heatmap-table">
          <thead>
            <tr><th class="row-label-header"></th>${monthHeaders}</tr>
          </thead>
          <tbody>
            ${renderWeatherRow('仕事', 'workScore')}
            ${renderWeatherRow('対人', 'relationScore')}
            ${renderWeatherRow('健康', 'healthScore')}
            <tr>
              <th class="row-label">総合</th>
              ${data.map(r => {
                const idx = data.indexOf(r);
                const prev = idx > 0 ? data[idx - 1] : null;
                const delta = prev ? Math.round((r.totalScore - prev.totalScore) * 100) / 100 : null;
                return `
                  <td class="heatmap-cell score-cell" onclick="window.openGeppoMonth('${empId}','${r.targetYearMonth}')">
                    <div class="cell-score">${r.totalScore.toFixed(1)}</div>
                    <div class="cell-delta">${delta !== null ? formatScoreDelta(delta) : ''}</div>
                  </td>
                `;
              }).join('')}
            </tr>
            <tr>
              <th class="row-label">コメント</th>
              ${data.map(r => `
                <td class="heatmap-cell comment-cell" onclick="window.openGeppoMonth('${empId}','${r.targetYearMonth}')">
                  ${r.freeComment ? '<span class="comment-dot">●</span>' : '<span class="cell-blank">—</span>'}
                </td>
              `).join('')}
            </tr>
            <tr>
              <th class="row-label">アラート</th>
              ${data.map(r => `
                <td class="heatmap-cell alert-cell" onclick="window.openGeppoMonth('${empId}','${r.targetYearMonth}')">
                  ${alertMonths.has(r.targetYearMonth) ? '<span class="cell-alert">⚠️</span>' : '<span class="cell-blank">—</span>'}
                </td>
              `).join('')}
            </tr>
          </tbody>
        </table>
      </div>
    </details>
  `;
}

// ─────────────────────────────────────────────────────────────────
// フリーコメントタイムライン
// ─────────────────────────────────────────────────────────────────
function renderGeppoFreeCommentTimeline(empId, responses, alerts) {
  const withComment = responses.filter(r => r.freeComment);
  const alertMonths = new Set(alerts.map(a => a.targetYearMonth));

  if (!withComment.length) {
    return `
      <div class="geppo-comment-section" id="comment-timeline">
        <h2 class="section-title">💬 フリーコメントタイムライン</h2>
        <div class="empty">コメントの記入された月度はまだありません</div>
      </div>
    `;
  }

  return `
    <div class="geppo-comment-section" id="comment-timeline">
      <div class="section-header">
        <h2 class="section-title">💬 フリーコメントタイムライン</h2>
        <div class="filter-chips">
          <span class="chip active">すべて (${withComment.length})</span>
          <span class="chip">アラート発生月のみ (${withComment.filter(r => alertMonths.has(r.targetYearMonth)).length})</span>
        </div>
      </div>
      <div class="comment-cards">
        ${withComment.map(r => {
          const isAlert = alertMonths.has(r.targetYearMonth);
          return `
            <div class="comment-card ${isAlert ? 'alert-card' : ''}" onclick="window.openGeppoMonth('${empId}','${r.targetYearMonth}')">
              <div class="comment-card-header">
                <span class="comment-month">${formatYearMonth(r.targetYearMonth)}</span>
                <span class="comment-weather">
                  仕事${WEATHER_ICONS[r.workScore]} 対人${WEATHER_ICONS[r.relationScore]} 健康${WEATHER_ICONS[r.healthScore]}
                </span>
                <span class="comment-total">総合 ${r.totalScore.toFixed(1)}</span>
                ${isAlert ? '<span class="badge-alert-inline">⚠️ アラート</span>' : ''}
              </div>
              <div class="comment-body">${r.freeComment}</div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

// ─────────────────────────────────────────────────────────────────
// 追加質問アーカイブ（設問単位）
// ─────────────────────────────────────────────────────────────────
function renderGeppoExtraQuestionArchive(responses) {
  // 設問IDでグルーピング
  const groups = {};
  responses.forEach(r => {
    (r.extraQuestions || []).forEach(q => {
      if (!groups[q.questionId]) {
        groups[q.questionId] = { questionText: q.questionText, answers: [] };
      }
      groups[q.questionId].answers.push({
        ym: r.targetYearMonth,
        answerText: q.answerText,
      });
    });
  });

  const groupList = Object.entries(groups);
  if (!groupList.length) {
    return `
      <div class="geppo-extraq-section">
        <h2 class="section-title">❓ 追加質問アーカイブ</h2>
        <div class="empty">追加質問への回答はまだありません</div>
      </div>
    `;
  }

  // 最も新しい回答が直近3ヶ月以内なら展開
  const recentCutoff = (() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 3);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  })();

  return `
    <div class="geppo-extraq-section">
      <div class="section-header">
        <h2 class="section-title">❓ 追加質問アーカイブ</h2>
        <span class="hint">設問単位でまとめて表示</span>
      </div>
      <div class="extraq-list">
        ${groupList.map(([qid, g]) => {
          const sortedAnswers = g.answers.slice().sort((a, b) => b.ym.localeCompare(a.ym));
          const latestYm = sortedAnswers[0].ym;
          const open = latestYm >= recentCutoff;
          return `
            <details class="extraq-group" ${open ? 'open' : ''}>
              <summary>
                <span class="extraq-q">${g.questionText}</span>
                <span class="extraq-count">回答 ${sortedAnswers.length}件</span>
              </summary>
              <div class="extraq-answers">
                ${sortedAnswers.map(a => `
                  <div class="extraq-answer">
                    <span class="extraq-ym">${formatYearMonth(a.ym)}</span>
                    <span class="extraq-text">${a.answerText || '（回答なし）'}</span>
                  </div>
                `).join('')}
              </div>
            </details>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

// ─────────────────────────────────────────────────────────────────
// 月度詳細パネル（右スライドイン）
// ─────────────────────────────────────────────────────────────────
function renderMonthDetailPanel(empId, ym) {
  const emp = store.getEmployees().find(e => e.id === empId);
  const r = geppoStore.getResponseByMonth(empId, ym);
  if (!r) return '';

  const all = geppoStore.getResponses(empId);
  const idx = all.findIndex(x => x.targetYearMonth === ym);
  const prev = idx >= 0 && idx + 1 < all.length ? all[idx + 1] : null;
  const prev2 = idx >= 0 && idx + 2 < all.length ? all[idx + 2] : null;

  const alert = geppoStore.getAlerts(empId).find(a => a.targetYearMonth === ym);

  // 同月の1on1
  const oneOnOnes = store.getRecordsBySubject(empId).filter(rec =>
    rec.meetingDate && rec.meetingDate.startsWith(ym)
  );

  const renderWeatherComparison = (label, current, prevVal) => {
    const arrow = prevVal && prevVal !== current
      ? (WEATHER_VALUE_ORDER[current] > WEATHER_VALUE_ORDER[prevVal] ? '▲' : '▼')
      : '━';
    const arrowClass = arrow === '▲' ? 'delta-up' : arrow === '▼' ? 'delta-down' : 'delta-flat';
    return `
      <div class="detail-weather-row">
        <span class="detail-label">${label}</span>
        <span class="detail-current ${WEATHER_CLASS[current]}">${WEATHER_ICONS[current]} ${WEATHER_LABELS[current]}</span>
        <span class="detail-prev">前月: ${prevVal ? WEATHER_ICONS[prevVal] : '—'} <span class="${arrowClass}">${arrow}</span></span>
      </div>
    `;
  };

  return `
    <div class="modal-overlay" onclick="window.closeGeppoMonth()"></div>
    <aside class="month-detail-panel" onclick="event.stopPropagation()">
      <div class="panel-header">
        <h2>${emp?.name || '—'} - ${formatYearMonth(ym)}</h2>
        <button class="panel-close" onclick="window.closeGeppoMonth()">×</button>
      </div>
      <div class="panel-body">
        <section class="panel-section">
          ${renderWeatherComparison('仕事の満足度', r.workScore, prev?.workScore)}
          ${renderWeatherComparison('職場の人間関係', r.relationScore, prev?.relationScore)}
          ${renderWeatherComparison('健康', r.healthScore, prev?.healthScore)}
        </section>

        <section class="panel-section">
          <div class="detail-score-grid">
            <div>
              <div class="detail-label">総合スコア</div>
              <div class="detail-score-value">${r.totalScore.toFixed(1)}</div>
              ${prev ? `<div class="detail-score-delta">前月: ${prev.totalScore.toFixed(1)} ${formatScoreDelta(Math.round((r.totalScore - prev.totalScore) * 100) / 100)}</div>` : ''}
              ${prev2 ? `<div class="detail-score-delta">2ヶ月前: ${prev2.totalScore.toFixed(1)}</div>` : ''}
            </div>
            <div>
              <div class="detail-label">偏差値</div>
              <div class="detail-score-value">${r.deviationScore}</div>
              ${prev ? `<div class="detail-score-delta">前月: ${prev.deviationScore}</div>` : ''}
            </div>
          </div>
        </section>

        ${r.freeComment ? `
          <section class="panel-section">
            <h3 class="panel-subtitle">📝 フリーコメント</h3>
            <div class="panel-comment">${r.freeComment}</div>
          </section>
        ` : ''}

        ${(r.extraQuestions || []).length ? `
          <section class="panel-section">
            <h3 class="panel-subtitle">❓ 追加質問（この月の設問）</h3>
            ${r.extraQuestions.map(q => `
              <div class="panel-extraq">
                <div class="panel-extraq-q">Q: ${q.questionText}</div>
                <div class="panel-extraq-a">A: ${q.answerText || '（回答なし）'}</div>
              </div>
            `).join('')}
          </section>
        ` : ''}

        ${alert ? `
          <section class="panel-section alert-panel-section">
            <h3 class="panel-subtitle">⚠️ Geppoアラート</h3>
            <div class="panel-alert-info">
              <div>状態: <strong>${ALERT_STATUS_LABELS[alert.status]}</strong></div>
              <div>連続発生月数: ${alert.consecutiveMonths}ヶ月</div>
              ${alert.scoreDelta ? `<div>前月比: ${formatScoreDelta(alert.scoreDelta)}</div>` : ''}
              ${alert.commentExcerpt ? `<div class="panel-alert-excerpt">「${alert.commentExcerpt}」</div>` : ''}
            </div>
          </section>
        ` : ''}

        <section class="panel-section">
          <h3 class="panel-subtitle">🔗 同月の1on1記録</h3>
          ${oneOnOnes.length
            ? oneOnOnes.map(rec => `
              <a class="panel-onenone-link" href="#/record/${rec.id}">
                ${rec.meetingDate.replace(/-/g, '/')} - ${rec.recorderName || '記録'}
              </a>
            `).join('')
            : '<div class="empty-inline">この月の1on1記録はありません</div>'
          }
        </section>

        <section class="panel-section">
          <a class="panel-external-link" href="#" onclick="event.preventDefault(); alert('Geppo本体への遷移はプロトタイプ未実装です')">Geppo本体で開く ↗</a>
        </section>
      </div>
    </aside>
  `;
}

const WEATHER_VALUE_ORDER = { sunny: 3, cloudy: 2, rainy: 1 };

// ─────────────────────────────────────────────────────────────────
// アラート一覧
// ─────────────────────────────────────────────────────────────────
export function renderGeppoAlertList() {
  const alerts = geppoStore.getActiveAlerts();
  const employees = store.getEmployees();
  const empMap = Object.fromEntries(employees.map(e => [e.id, e]));

  $('main-content').innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">⚠️ Geppoアラート一覧</h1>
        <div class="page-subtitle">対応待ち・対応中のアラートを横断表示</div>
      </div>
    </div>

    ${alerts.length ? `
      <div class="alert-list">
        ${alerts.map(a => {
          const emp = empMap[a.subjectUserId];
          if (!emp) return '';
          return `
            <div class="alert-row" onclick="location.hash='#/person/${emp.id}/geppo?month=${a.targetYearMonth}'">
              <div class="alert-row-main">
                <div class="alert-row-name">
                  <span class="emp-avatar">${emp.name[0]}</span>
                  <span>${emp.name}</span>
                  <span class="alert-row-dept">${emp.dept}</span>
                </div>
                <div class="alert-row-month">${formatYearMonth(a.targetYearMonth)}</div>
              </div>
              <div class="alert-row-detail">
                <div class="alert-row-status status-${a.status}">${ALERT_STATUS_LABELS[a.status]}</div>
                <div class="alert-row-consecutive">${a.consecutiveMonths > 1 ? `🔴 ${a.consecutiveMonths}ヶ月連続` : '初回'}</div>
                ${a.commentExcerpt ? `<div class="alert-row-excerpt">「${a.commentExcerpt}」</div>` : ''}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    ` : `
      <div class="empty">現在発生中のアラートはありません</div>
    `}
  `;
}

// ─────────────────────────────────────────────────────────────────
// Geppo メインナビ入口（人物セレクタ）
// ─────────────────────────────────────────────────────────────────
export function renderGeppoIndex() {
  const employees = store.getEmployees();

  $('main-content').innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">📊 Geppo</h1>
        <div class="page-subtitle">人別にGeppoのコンディション履歴を確認</div>
      </div>
      <a class="btn btn-primary" href="#/geppo/alerts">⚠️ アラート一覧へ</a>
    </div>

    <div class="geppo-people-grid">
      ${employees.map(emp => {
        const responses = geppoStore.getResponses(emp.id);
        const alerts = geppoStore.getAlerts(emp.id);
        const latest = responses[0];
        const activeAlert = alerts.find(a => a.status === 'triggered' || a.status === 'in_progress');

        return `
          <a class="geppo-people-card ${activeAlert ? 'has-alert' : ''}" href="#/person/${emp.id}/geppo">
            <div class="people-card-head">
              <span class="emp-avatar">${emp.name[0]}</span>
              <div>
                <div class="people-card-name">${emp.name}</div>
                <div class="people-card-dept">${emp.dept}</div>
              </div>
              ${activeAlert ? '<span class="alert-pill">⚠️</span>' : ''}
            </div>
            ${latest ? `
              <div class="people-card-summary">
                <span>${WEATHER_ICONS[latest.workScore]}</span>
                <span>${WEATHER_ICONS[latest.relationScore]}</span>
                <span>${WEATHER_ICONS[latest.healthScore]}</span>
                <span class="people-card-score">${latest.totalScore.toFixed(1)}</span>
                <span class="people-card-ym">${formatYearMonth(latest.targetYearMonth)}</span>
              </div>
            ` : '<div class="empty-inline">回答データなし</div>'}
          </a>
        `;
      }).join('')}
    </div>
  `;
}
