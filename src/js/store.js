const KEYS = {
  employees: 'th_employees',
  records: 'th_records',
  drafts: 'th_drafts',
  settings: 'th_settings',
};

function load(key) {
  try { return JSON.parse(localStorage.getItem(key)) || null; } catch { return null; }
}
function save(key, val) {
  localStorage.setItem(key, JSON.stringify(val));
}

export const store = {
  // Settings
  getSettings() { return load(KEYS.settings) || { apiKey: '' }; },
  saveSettings(s) { save(KEYS.settings, s); },

  // Employees
  getEmployees() { return load(KEYS.employees) || []; },
  saveEmployees(list) { save(KEYS.employees, list); },

  // Records
  getRecords() { return load(KEYS.records) || []; },
  saveRecords(list) { save(KEYS.records, list); },
  getRecordsBySubject(empId) {
    return this.getRecords()
      .filter(r => r.subjectUserId === empId && !r.deletedAt)
      .sort((a, b) => b.meetingDate.localeCompare(a.meetingDate));
  },
  getRecord(id) { return this.getRecords().find(r => r.id === id) || null; },
  upsertRecord(record) {
    const list = this.getRecords();
    const idx = list.findIndex(r => r.id === record.id);
    if (idx >= 0) list[idx] = { ...list[idx], ...record, updatedAt: new Date().toISOString() };
    else list.push({ ...record, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    save(KEYS.records, list);
  },
  deleteRecord(id) {
    const list = this.getRecords().map(r =>
      r.id === id ? { ...r, deletedAt: new Date().toISOString() } : r
    );
    save(KEYS.records, list);
  },

  // Drafts (inbox)
  getDrafts() { return load(KEYS.drafts) || []; },
  saveDrafts(list) { save(KEYS.drafts, list); },
  getDraft(id) { return this.getDrafts().find(d => d.id === id) || null; },
  addDraft(draft) {
    const list = this.getDrafts();
    list.unshift({ ...draft, createdAt: new Date().toISOString() });
    save(KEYS.drafts, list);
  },
  removeDraft(id) {
    save(KEYS.drafts, this.getDrafts().filter(d => d.id !== id));
  },
  getPendingDraftCount() {
    return this.getDrafts().filter(d => d.status === 'pending').length;
  },

  // Keywords trend
  getKeywordTrend(empId, days = 90) {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);
    const cutoffStr = cutoff.toISOString().split('T')[0];
    const records = empId
      ? this.getRecordsBySubject(empId)
      : this.getRecords().filter(r => !r.deletedAt);
    const freq = {};
    records
      .filter(r => r.status === 'published' && r.meetingDate >= cutoffStr)
      .forEach(r => (r.tags || []).forEach(tag => { freq[tag] = (freq[tag] || 0) + 1; }));
    return Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([tag, count]) => ({ tag, count }));
  },

  // Search
  search(query, { empId, type, from, to } = {}) {
    const q = query.toLowerCase();
    return this.getRecords()
      .filter(r => {
        if (r.deletedAt || r.status !== 'published') return false;
        if (empId && r.subjectUserId !== empId) return false;
        if (type && r.meetingType !== type) return false;
        if (from && r.meetingDate < from) return false;
        if (to && r.meetingDate > to) return false;
        if (!q) return true;
        const text = [
          ...r.summaryTopics || [],
          ...r.summaryCondition || [],
          ...r.summaryGrowth || [],
          ...r.summaryFollowups || [],
          ...r.tags || [],
          r.memo || '',
        ].join(' ').toLowerCase();
        return text.includes(q);
      })
      .sort((a, b) => b.meetingDate.localeCompare(a.meetingDate));
  },
};
