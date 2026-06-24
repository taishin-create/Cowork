import { store } from './store.js';
import { geppoStore } from './geppo-store.js';
import { renderPersonHeader } from './geppo-ui.js';

// ── Helpers ──────────────────────────────────────────────────────────────────
export const $ = id => document.getElementById(id);
export const el = (tag, cls, html = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
};

export function formatDate(str) {
  if (!str) return '';
  const [y, m, d] = str.split('-');
  return `${y}/${m}/${d}`;
}

function groupByMonth(records) {
  const groups = {};
  records.forEach(r => {
    const key = r.meetingDate.slice(0, 7); // YYYY-MM
    if (!groups[key]) groups[key] = [];
    groups[key].push(r);
  });
  return Object.entries(groups).sort((a, b) => b[0].localeCompare(a[0]));
}

const MEETING_TYPE_LABELS = {
  manager_1on1: '上長との定例',
  yomoyama: 'よもやま',
  diagonal: '斜めの壁打ち',
  other: 'その他',
};

const SOURCE_ICONS = {
  zoom: '🎥 Zoom',
  google_meet: '📹 Google Meet',
  notta: '🎙️ Notta',
  manual: '✍️ 手動',
};

// ── Sidebar ───────────────────────────────────────────────────────────────────
export function renderSidebar(activeEmpId, currentHash) {
  const employees = store.getEmployees();
  const draftCount = store.getPendingDraftCount();
  const alertCount = geppoStore.getActiveAlertCount();
  const isInbox = currentHash.startsWith('#/inbox');
  const isSettings = currentHash === '#/settings';
  const isGeppoIndex = currentHash === '#/geppo';
  const isGeppoAlerts = currentHash === '#/geppo/alerts';
  const isGeppoTab = currentHash.includes('/geppo');
  const isRemote = currentHash === '#/remote';

  $('sidebar').innerHTML = `
    <div class="sidebar-logo">
      <span class="logo-icon">🏢</span>
      <span class="logo-text">Talent Hub</span>
    </div>
    <div class="sidebar-section">
      <a href="#/inbox" class="sidebar-item ${isInbox ? 'active' : ''}">
        <span>📥 受信トレイ</span>
        ${draftCount > 0 ? `<span class="badge">${draftCount}</span>` : ''}
      </a>
    </div>
    <div class="sidebar-section">
      <div class="sidebar-label">Geppo</div>
      <a href="#/geppo" class="sidebar-item ${isGeppoIndex ? 'active' : ''}">
        <span>📊 人別ビュー</span>
      </a>
      <a href="#/geppo/alerts" class="sidebar-item ${isGeppoAlerts ? 'active' : ''}">
        <span>⚠️ アラート一覧</span>
        ${alertCount > 0 ? `<span class="badge badge-alert">${alertCount}</span>` : ''}
      </a>
    </div>
    <div class="sidebar-section">
      <div class="sidebar-label">リモート</div>
      <a href="#/remote" class="sidebar-item ${isRemote ? 'active' : ''}">
        <span>🖥️ 画面共有</span>
      </a>
    </div>
    <div class="sidebar-section">
      <div class="sidebar-label">従業員</div>
      ${employees.map(emp => `
        <a href="#/person/${emp.id}" class="sidebar-item ${activeEmpId === emp.id && !isInbox && !isSettings && !isGeppoTab ? 'active' : ''}">
          <span class="emp-avatar">${emp.name[0]}</span>
          <span>${emp.name}</span>
        </a>
      `).join('')}
    </div>
    <div class="sidebar-bottom">
      <a href="#/settings" class="sidebar-item ${isSettings ? 'active' : ''}">⚙️ 設定</a>
    </div>
  `;
}

// ── Person view ───────────────────────────────────────────────────────────────
export function renderPersonView(empId, searchQuery = '') {
  const emp = store.getEmployees().find(e => e.id === empId);
  if (!emp) { $('main-content').innerHTML = '<div class="empty">従業員が見つかりません</div>'; return; }

  const allRecords = store.getRecordsBySubject(empId);
  const records = searchQuery
    ? store.search(searchQuery, { empId })
    : allRecords;

  const trend90 = store.getKeywordTrend(empId, 90);

  $('main-content').innerHTML = `
    ${renderPersonHeader(empId, 'oneonone')}
    <div class="page-actions">
      <button class="btn btn-primary" onclick="window.addManualRecord('${empId}')">+ 手動で記録を追加</button>
    </div>

    <div class="trend-section">
      <div class="section-header">
        <h2 class="section-title">キーワードトレンド</h2>
        <div class="trend-tabs">
          <button class="trend-tab active" id="trend-person-btn" onclick="window.switchTrend('person', '${empId}')">個人</button>
          <button class="trend-tab" id="trend-all-btn" onclick="window.switchTrend('all', '${empId}')">全体</button>
        </div>
      </div>
      <div class="trend-tags" id="trend-tags">
        ${renderTrendTags(trend90)}
      </div>
    </div>

    <div class="search-section">
      <input class="search-input" id="search-input" type="text" placeholder="キーワードで検索…" value="${searchQuery}"
        oninput="window.onSearchInput(this.value, '${empId}')">
      <select class="filter-select" onchange="window.onTypeFilter(this.value, '${empId}')">
        <option value="">すべての種別</option>
        ${Object.entries(MEETING_TYPE_LABELS).map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}
      </select>
    </div>

    <div class="records-section">
      ${records.length === 0
        ? '<div class="empty">記録がありません</div>'
        : renderTimeline(records, emp.name)
      }
    </div>
  `;
}

function renderTrendTags(trend) {
  if (!trend.length) return '<span class="empty-inline">データが不足しています（面談が増えると表示されます）</span>';
  return trend.map(({ tag, count }) =>
    `<span class="trend-tag" onclick="window.filterByTag('${tag}')">${tag} <span class="tag-count">×${count}</span></span>`
  ).join('');
}

function renderTimeline(records, empName) {
  const groups = groupByMonth(records);
  return groups.map(([monthKey, recs]) => {
    const [y, m] = monthKey.split('-');
    return `
      <div class="month-group">
        <div class="month-header">${y}年${parseInt(m)}月</div>
        ${recs.map(r => renderRecordCard(r)).join('')}
      </div>
    `;
  }).join('');
}

function renderRecordCard(r) {
  const topTopic = r.summaryTopics?.[0] || '—';
  return `
    <div class="record-card" onclick="window.openRecord('${r.id}')">
      <div class="record-card-header">
        <div class="record-meta">
          <span class="record-date">${formatDate(r.meetingDate)}</span>
          <span class="meeting-type-badge">${MEETING_TYPE_LABELS[r.meetingType] || r.meetingType}</span>
          <span class="source-badge">${SOURCE_ICONS[r.source] || r.source}</span>
        </div>
        <span class="recorder-name">${r.recorderName}</span>
      </div>
      <div class="record-preview">${topTopic}</div>
      <div class="record-tags">
        ${(r.tags || []).map(t => `<span class="tag">${t}</span>`).join('')}
      </div>
    </div>
  `;
}

// ── Record detail ─────────────────────────────────────────────────────────────
export function renderRecordDetail(recordId) {
  const r = store.getRecord(recordId);
  if (!r) { $('main-content').innerHTML = '<div class="empty">記録が見つかりません</div>'; return; }
  const emp = store.getEmployees().find(e => e.id === r.subjectUserId);

  $('main-content').innerHTML = `
    <div class="page-header">
      <div>
        <a href="#/person/${r.subjectUserId}" class="back-link">← ${emp?.name || '—'}</a>
        <h1 class="page-title">${formatDate(r.meetingDate)} / ${MEETING_TYPE_LABELS[r.meetingType] || r.meetingType}</h1>
        <div class="person-meta">${SOURCE_ICONS[r.source] || ''} 記録者: ${r.recorderName}</div>
      </div>
      <div class="header-actions">
        <button class="btn btn-danger" onclick="window.deleteRecord('${r.id}', '${r.subjectUserId}')">削除</button>
      </div>
    </div>

    <div class="detail-grid">
      <div class="summary-section card">
        <h2 class="card-title">📋 AI生成サマリ</h2>
        ${renderSummarySection('🗣 主なトピック', r.summaryTopics)}
        ${renderSummarySection('🧠 本人の状況・コンディション', r.summaryCondition)}
        ${renderSummarySection('📈 成長・取り組み', r.summaryGrowth)}
        ${renderSummarySection('🔁 次回フォローポイント', r.summaryFollowups)}
        <div class="summary-block">
          <div class="summary-label">🏷 キーワード</div>
          <div class="record-tags">${(r.tags || []).map(t => `<span class="tag">${t}</span>`).join('')}</div>
        </div>
      </div>

      <div class="side-section">
        <div class="card">
          <h2 class="card-title">✍️ メモ</h2>
          <textarea class="memo-textarea" id="memo-textarea" placeholder="補足メモを入力…">${r.memo || ''}</textarea>
          <button class="btn btn-secondary mt-sm" onclick="window.saveMemo('${r.id}')">メモを保存</button>
          ${r.memoUpdatedAt ? `<div class="memo-meta">${r.memoUpdatedBy} · ${new Date(r.memoUpdatedAt).toLocaleString('ja-JP')}</div>` : ''}
        </div>

        ${r.transcript ? `
          <div class="card mt-md">
            <details>
              <summary class="card-title" style="cursor:pointer">📄 文字起こし原文</summary>
              <pre class="transcript-text">${r.transcript}</pre>
            </details>
          </div>
        ` : ''}
      </div>
    </div>
  `;
}

function renderSummarySection(label, items) {
  if (!items?.length) return '';
  return `
    <div class="summary-block">
      <div class="summary-label">${label}</div>
      <ul class="summary-list">
        ${items.map(i => `<li>${i}</li>`).join('')}
      </ul>
    </div>
  `;
}

// ── Inbox ─────────────────────────────────────────────────────────────────────
export function renderInbox() {
  const drafts = store.getDrafts().filter(d => d.status === 'pending');
  const employees = store.getEmployees();

  $('main-content').innerHTML = `
    <div class="page-header">
      <h1 class="page-title">📥 受信トレイ</h1>
      <button class="btn btn-primary" onclick="window.openAddTranscript()">+ トランスクリプトを追加</button>
    </div>
    <p class="page-desc">外部ツール（Zoom / Google Meet / Notta）から自動取込されたトランスクリプトが届きます。内容を確認してAIサマリを生成し、公開してください。</p>
    ${drafts.length === 0
      ? '<div class="empty card">未処理のトランスクリプトはありません</div>'
      : `<div class="draft-list">${drafts.map(d => renderDraftCard(d, employees)).join('')}</div>`
    }
  `;
}

function renderDraftCard(d, employees) {
  const suggestedEmp = employees.find(e => e.id === d.suggestedSubjectId);
  return `
    <div class="draft-card card">
      <div class="draft-header">
        <div>
          <span class="source-badge-lg">${SOURCE_ICONS[d.source] || d.source}</span>
          <span class="draft-date">${formatDate(d.meetingDate)}</span>
          <span class="draft-duration">${d.duration}</span>
        </div>
        <span class="status-badge pending">未処理</span>
      </div>
      <div class="draft-participants">
        👥 ${d.participants.join(', ')}
      </div>
      ${suggestedEmp ? `<div class="draft-suggested">推定対象: <strong>${suggestedEmp.name}</strong></div>` : ''}
      <div class="draft-preview">${d.transcript.slice(0, 120)}…</div>
      <div class="draft-actions">
        <button class="btn btn-primary" onclick="window.openReview('${d.id}')">確認・登録する →</button>
        <button class="btn btn-ghost" onclick="window.deleteDraft('${d.id}')">削除</button>
      </div>
    </div>
  `;
}

// ── Review form ───────────────────────────────────────────────────────────────
export function renderReviewForm(draftId) {
  const d = store.getDraft(draftId);
  if (!d) { $('main-content').innerHTML = '<div class="empty">ドラフトが見つかりません</div>'; return; }
  const employees = store.getEmployees();

  $('main-content').innerHTML = `
    <div class="page-header">
      <a href="#/inbox" class="back-link">← 受信トレイ</a>
      <h1 class="page-title">確認・登録</h1>
    </div>
    <div class="review-grid">
      <div class="review-left">
        <div class="card">
          <h2 class="card-title">基本情報</h2>
          <div class="form-group">
            <label class="form-label">対象従業員 <span class="required">*</span></label>
            <select class="form-select" id="r-subject">
              <option value="">選択してください</option>
              ${employees.map(e => `<option value="${e.id}" ${e.id === d.suggestedSubjectId ? 'selected' : ''}>${e.name} (${e.dept})</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">面談日 <span class="required">*</span></label>
            <input class="form-input" type="date" id="r-date" value="${d.meetingDate}">
          </div>
          <div class="form-group">
            <label class="form-label">面談種別 <span class="required">*</span></label>
            <select class="form-select" id="r-type">
              ${Object.entries(MEETING_TYPE_LABELS).map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">取込元</label>
            <div class="source-display">${SOURCE_ICONS[d.source] || d.source}</div>
          </div>
        </div>

        <div class="card mt-md">
          <details>
            <summary class="card-title" style="cursor:pointer">📄 文字起こし原文（クリックで展開）</summary>
            <textarea class="transcript-textarea" id="r-transcript">${d.transcript}</textarea>
          </details>
        </div>

        <div class="card mt-md">
          <div class="ai-generate-header">
            <h2 class="card-title">🤖 AIサマリ生成</h2>
            <button class="btn btn-primary" id="generate-btn" onclick="window.generateAISummary('${draftId}')">
              AIサマリを生成する ▶
            </button>
          </div>
          <div id="ai-status"></div>
        </div>
      </div>

      <div class="review-right">
        <div class="card" id="summary-card">
          <h2 class="card-title">✏️ サマリ（編集可）</h2>
          <div id="summary-editor">
            <div class="ai-placeholder">← 左の「AIサマリを生成する」を押してください</div>
          </div>
          <div class="form-group mt-md" id="tags-group" style="display:none">
            <label class="form-label">🏷 キーワードタグ</label>
            <div class="tags-editor" id="tags-editor"></div>
            <input class="form-input mt-sm" type="text" placeholder="タグを追加（Enterで確定）" id="tag-input"
              onkeydown="if(event.key==='Enter'){event.preventDefault();window.addTag()}">
          </div>
          <div id="publish-area" style="display:none">
            <hr class="divider">
            <button class="btn btn-success btn-full" onclick="window.publishRecord('${draftId}')">
              ✓ 公開する
            </button>
          </div>
        </div>
      </div>
    </div>
  `;
}

export function renderSummaryEditor(summary) {
  const sections = [
    { key: 'topics', label: '🗣 主なトピック', id: 'topics' },
    { key: 'condition', label: '🧠 本人の状況・コンディション', id: 'condition' },
    { key: 'growth', label: '📈 成長・取り組み', id: 'growth' },
    { key: 'followups', label: '🔁 次回フォローポイント', id: 'followups' },
  ];
  return sections.map(s => `
    <div class="form-group">
      <label class="form-label">${s.label}</label>
      <textarea class="summary-textarea" id="sum-${s.id}" rows="3">${(summary[s.key] || []).join('\n')}</textarea>
    </div>
  `).join('');
}

export function getSummaryFromEditor() {
  const get = id => ($(`sum-${id}`)?.value || '').split('\n').map(s => s.trim()).filter(Boolean);
  return {
    summaryTopics: get('topics'),
    summaryCondition: get('condition'),
    summaryGrowth: get('growth'),
    summaryFollowups: get('followups'),
  };
}

// ── Settings ──────────────────────────────────────────────────────────────────
export function renderSettings() {
  const settings = store.getSettings();
  $('main-content').innerHTML = `
    <div class="page-header">
      <h1 class="page-title">⚙️ 設定</h1>
    </div>
    <div class="card settings-card">
      <h2 class="card-title">Claude API 設定</h2>
      <p class="settings-desc">AIサマリ生成に使用するClaude APIのキーを設定してください。キーはブラウザのlocalStorageに保存されます。</p>
      <div class="form-group">
        <label class="form-label">APIキー</label>
        <input class="form-input" type="password" id="api-key-input" value="${settings.apiKey || ''}" placeholder="sk-ant-api03-...">
      </div>
      <button class="btn btn-primary" onclick="window.saveApiKey()">保存する</button>
      ${settings.apiKey ? '<span class="settings-ok">✓ APIキーが設定されています</span>' : '<span class="settings-warn">⚠️ APIキーが未設定です</span>'}
    </div>
    <div class="card settings-card mt-md">
      <h2 class="card-title">データ管理</h2>
      <button class="btn btn-danger" onclick="window.resetData()">モックデータをリセット</button>
    </div>
  `;
}

// ── Add transcript modal ──────────────────────────────────────────────────────
export function renderAddTranscriptModal() {
  const employees = store.getEmployees();
  const modal = el('div', 'modal-overlay');
  modal.innerHTML = `
    <div class="modal">
      <div class="modal-header">
        <h2 class="modal-title">トランスクリプトを追加</h2>
        <button class="modal-close" onclick="window.closeModal()">✕</button>
      </div>
      <div class="form-group">
        <label class="form-label">取込元</label>
        <select class="form-select" id="m-source">
          <option value="zoom">🎥 Zoom</option>
          <option value="google_meet">📹 Google Meet</option>
          <option value="notta">🎙️ Notta</option>
          <option value="manual">✍️ 手動入力</option>
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">面談日</label>
        <input class="form-input" type="date" id="m-date" value="${new Date().toISOString().split('T')[0]}">
      </div>
      <div class="form-group">
        <label class="form-label">推定対象従業員</label>
        <select class="form-select" id="m-subject">
          <option value="">不明（後で選択）</option>
          ${employees.map(e => `<option value="${e.id}">${e.name}</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">文字起こしテキスト <span class="required">*</span></label>
        <textarea class="form-textarea" id="m-transcript" placeholder="ここに文字起こしテキストを貼り付けてください…" rows="10"></textarea>
      </div>
      <div class="modal-footer">
        <button class="btn btn-ghost" onclick="window.closeModal()">キャンセル</button>
        <button class="btn btn-primary" onclick="window.submitAddTranscript()">受信トレイに追加</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
}
