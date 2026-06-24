import { store } from './store.js';
import { seedIfEmpty } from './mock.js';
import { generateSummary } from './claude.js';
import { seedGeppoIfEmpty } from './geppo-mock.js';
import {
  renderPersonGeppoView, renderGeppoAlertList, renderGeppoIndex,
} from './geppo-ui.js';
import {
  $, renderSidebar, renderPersonView, renderRecordDetail,
  renderInbox, renderReviewForm, renderSummaryEditor, getSummaryFromEditor,
  renderSettings, renderAddTranscriptModal,
} from './ui.js';
import { renderRemotePage } from './remote-ui.js';

// ── Router ────────────────────────────────────────────────────────────────────
function route() {
  const hash = location.hash || '#/inbox';
  let activeEmpId = null;

  // #/person/:empId/geppo[?month=YYYY-MM]
  const geppoPersonMatch = hash.match(/^#\/person\/([^/]+)\/geppo(\?.*)?$/);
  if (geppoPersonMatch) {
    const empId = geppoPersonMatch[1];
    activeEmpId = empId;
    const params = new URLSearchParams(geppoPersonMatch[2] ? geppoPersonMatch[2].slice(1) : '');
    const month = params.get('month');
    renderPersonGeppoView(empId, month);
  } else if (hash === '#/geppo/alerts') {
    renderGeppoAlertList();
  } else if (hash === '#/geppo') {
    renderGeppoIndex();
  } else if (hash.startsWith('#/person/')) {
    const empId = hash.replace('#/person/', '').split('?')[0];
    activeEmpId = empId;
    const query = new URLSearchParams(hash.includes('?') ? hash.split('?')[1] : '').get('q') || '';
    renderPersonView(empId, query);
  } else if (hash.startsWith('#/record/')) {
    const id = hash.replace('#/record/', '');
    const r = store.getRecord(id);
    activeEmpId = r?.subjectUserId;
    renderRecordDetail(id);
  } else if (hash.startsWith('#/review/')) {
    const id = hash.replace('#/review/', '');
    renderReviewForm(id);
  } else if (hash === '#/settings') {
    renderSettings();
  } else if (hash === '#/remote') {
    renderRemotePage();
  } else {
    renderInbox();
  }

  renderSidebar(activeEmpId, hash);
}

// ── Geppo helpers ─────────────────────────────────────────────────────────────
window.openGeppoMonth = (empId, ym) => {
  location.hash = `#/person/${empId}/geppo?month=${ym}`;
};

window.closeGeppoMonth = () => {
  const hash = location.hash;
  const cleaned = hash.replace(/\?month=[^&]*/, '');
  if (cleaned !== hash) location.hash = cleaned;
};

// ── Global handlers ───────────────────────────────────────────────────────────
window.openRecord = id => { location.hash = `#/record/${id}`; };

window.deleteRecord = (id, empId) => {
  if (!confirm('この記録を削除しますか？')) return;
  store.deleteRecord(id);
  location.hash = `#/person/${empId}`;
};

window.saveMemo = (id) => {
  const memo = $('memo-textarea')?.value || '';
  store.upsertRecord({ id, memo, memoUpdatedBy: '山田 部長', memoUpdatedAt: new Date().toISOString() });
  showToast('メモを保存しました');
};

window.openReview = id => { location.hash = `#/review/${id}`; };

window.deleteDraft = (id) => {
  if (!confirm('このドラフトを削除しますか？')) return;
  store.removeDraft(id);
  renderInbox();
  renderSidebar(null, location.hash);
};

window.openAddTranscript = () => renderAddTranscriptModal();

window.closeModal = () => {
  document.querySelector('.modal-overlay')?.remove();
};

window.submitAddTranscript = () => {
  const transcript = $('m-transcript')?.value?.trim();
  if (!transcript) { alert('文字起こしテキストを入力してください'); return; }
  const draft = {
    id: `draft-${Date.now()}`,
    status: 'pending',
    source: $('m-source')?.value || 'manual',
    hostEmail: 'yamada@sho-san.co.jp',
    participants: ['yamada@sho-san.co.jp'],
    meetingDate: $('m-date')?.value || new Date().toISOString().split('T')[0],
    duration: '—',
    suggestedSubjectId: $('m-subject')?.value || null,
    transcript,
  };
  store.addDraft(draft);
  window.closeModal();
  renderInbox();
  renderSidebar(null, '#/inbox');
};

// AI summary generation
let currentTags = [];

window.generateAISummary = async (draftId) => {
  const apiKey = store.getSettings().apiKey;
  if (!apiKey) {
    alert('Claude APIキーが設定されていません。\n設定ページ（⚙️）でAPIキーを入力してください。');
    return;
  }

  const transcript = $('r-transcript')?.value || store.getDraft(draftId)?.transcript || '';
  const meetingType = $('r-type')?.value || 'manager_1on1';

  const btn = $('generate-btn');
  const statusEl = $('ai-status');
  btn.disabled = true;
  btn.textContent = '生成中…';
  statusEl.innerHTML = '<div class="ai-loading">⏳ Claude APIに接続中…</div>';

  try {
    const summary = await generateSummary(transcript, meetingType, apiKey);
    currentTags = summary.keywords || [];

    $('summary-editor').innerHTML = renderSummaryEditor(summary);
    $('tags-group').style.display = '';
    $('publish-area').style.display = '';
    renderTagsEditor();
    statusEl.innerHTML = '<div class="ai-success">✓ サマリを生成しました。内容を確認・編集してから公開してください。</div>';
  } catch (e) {
    statusEl.innerHTML = `<div class="ai-error">❌ エラー: ${e.message}</div>`;
  } finally {
    btn.disabled = false;
    btn.textContent = 'AIサマリを再生成する ▶';
  }
};

function renderTagsEditor() {
  const el = $('tags-editor');
  if (!el) return;
  el.innerHTML = currentTags.map((t, i) =>
    `<span class="tag editable-tag">${t} <button class="tag-remove" onclick="window.removeTag(${i})">×</button></span>`
  ).join('');
}

window.removeTag = (idx) => {
  currentTags.splice(idx, 1);
  renderTagsEditor();
};

window.addTag = () => {
  const input = $('tag-input');
  const val = input?.value?.trim();
  if (val && !currentTags.includes(val)) {
    currentTags.push(val);
    renderTagsEditor();
    if (input) input.value = '';
  }
};

window.publishRecord = (draftId) => {
  const subjectId = $('r-subject')?.value;
  const meetingDate = $('r-date')?.value;
  const meetingType = $('r-type')?.value;
  const transcript = $('r-transcript')?.value?.trim() || null;

  if (!subjectId) { alert('対象従業員を選択してください'); return; }
  if (!meetingDate) { alert('面談日を入力してください'); return; }

  const summaryData = getSummaryFromEditor();
  const draft = store.getDraft(draftId);

  const record = {
    id: `rec-${Date.now()}`,
    subjectUserId: subjectId,
    recorderName: '山田 部長',
    meetingType,
    meetingDate,
    source: draft?.source || 'manual',
    status: 'published',
    ...summaryData,
    tags: [...currentTags],
    transcript,
    memo: null,
  };

  store.upsertRecord(record);
  store.removeDraft(draftId);
  showToast('公開しました');
  location.hash = `#/person/${subjectId}`;
};

window.addManualRecord = (empId) => {
  const draft = {
    id: `draft-${Date.now()}`,
    status: 'pending',
    source: 'manual',
    hostEmail: 'yamada@sho-san.co.jp',
    participants: [],
    meetingDate: new Date().toISOString().split('T')[0],
    duration: '—',
    suggestedSubjectId: empId,
    transcript: '',
  };
  store.addDraft(draft);
  location.hash = `#/review/${draft.id}`;
};

// Keyword trend toggle
window.switchTrend = (scope, empId) => {
  const tagsEl = document.getElementById('trend-tags');
  const personBtn = document.getElementById('trend-person-btn');
  const allBtn = document.getElementById('trend-all-btn');
  if (!tagsEl) return;
  const trend = store.getKeywordTrend(scope === 'person' ? empId : null, 90);
  const html = trend.length
    ? trend.map(({ tag, count }) =>
        `<span class="trend-tag" onclick="window.filterByTag('${tag}')">${tag} <span class="tag-count">×${count}</span></span>`
      ).join('')
    : '<span class="empty-inline">データが不足しています</span>';
  tagsEl.innerHTML = html;
  if (personBtn && allBtn) {
    personBtn.classList.toggle('active', scope === 'person');
    allBtn.classList.toggle('active', scope === 'all');
  }
};

window.filterByTag = (tag) => {
  const hash = location.hash;
  if (hash.startsWith('#/person/')) {
    const empId = hash.replace('#/person/', '').split('?')[0];
    location.hash = `#/person/${empId}?q=${encodeURIComponent(tag)}`;
  }
};

window.onSearchInput = (val, empId) => {
  clearTimeout(window._searchTimer);
  window._searchTimer = setTimeout(() => {
    const url = val ? `#/person/${empId}?q=${encodeURIComponent(val)}` : `#/person/${empId}`;
    history.replaceState(null, '', url);
    renderPersonView(empId, val);
  }, 300);
};

window.onTypeFilter = (type, empId) => {
  // simple re-render with type filter
  const records = store.search('', { empId, type: type || undefined });
  const timeline = document.querySelector('.records-section');
  if (!timeline) return;
  if (!records.length) { timeline.innerHTML = '<div class="empty">該当する記録がありません</div>'; return; }
  const groups = {};
  records.forEach(r => { const k = r.meetingDate.slice(0, 7); (groups[k] = groups[k] || []).push(r); });
  timeline.innerHTML = Object.entries(groups).sort((a, b) => b[0].localeCompare(a[0])).map(([monthKey, recs]) => {
    const [y, m] = monthKey.split('-');
    return `<div class="month-group"><div class="month-header">${y}年${parseInt(m)}月</div>
      ${recs.map(r => {
        const topTopic = r.summaryTopics?.[0] || '—';
        const LABELS = { manager_1on1: '上長との定例', yomoyama: 'よもやま', diagonal: '斜めの壁打ち', other: 'その他' };
        const SRCS = { zoom: '🎥 Zoom', google_meet: '📹 Google Meet', notta: '🎙️ Notta', manual: '✍️ 手動' };
        return `<div class="record-card" onclick="window.openRecord('${r.id}')">
          <div class="record-card-header">
            <div class="record-meta"><span class="record-date">${r.meetingDate.replace(/-/g, '/')}</span>
              <span class="meeting-type-badge">${LABELS[r.meetingType] || r.meetingType}</span>
              <span class="source-badge">${SRCS[r.source] || r.source}</span></div>
            <span class="recorder-name">${r.recorderName}</span></div>
          <div class="record-preview">${topTopic}</div>
          <div class="record-tags">${(r.tags || []).map(t => `<span class="tag">${t}</span>`).join('')}</div>
        </div>`;
      }).join('')}</div>`;
  }).join('');
};

// Settings
window.saveApiKey = () => {
  const key = $('api-key-input')?.value?.trim() || '';
  store.saveSettings({ ...store.getSettings(), apiKey: key });
  showToast('APIキーを保存しました');
  renderSettings();
};

window.resetData = () => {
  if (!confirm('すべてのデータをリセットしてモックデータを再読み込みしますか？')) return;
  localStorage.clear();
  seedIfEmpty();
  seedGeppoIfEmpty();
  location.hash = '#/inbox';
};

// ── Toast ─────────────────────────────────────────────────────────────────────
function showToast(msg) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.classList.add('show'), 10);
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 2500);
}

// ── Init ──────────────────────────────────────────────────────────────────────
seedIfEmpty();
seedGeppoIfEmpty();
window.addEventListener('hashchange', route);
route();
