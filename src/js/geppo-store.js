const KEYS = {
  responses: 'th_geppo_responses',
  alerts: 'th_geppo_alerts',
};

function load(key) {
  try { return JSON.parse(localStorage.getItem(key)) || null; } catch { return null; }
}
function save(key, val) {
  localStorage.setItem(key, JSON.stringify(val));
}

export const geppoStore = {
  // Responses
  getAllResponses() { return load(KEYS.responses) || []; },
  saveResponses(list) { save(KEYS.responses, list); },
  getResponses(empId) {
    return this.getAllResponses()
      .filter(r => r.subjectUserId === empId)
      .sort((a, b) => b.targetYearMonth.localeCompare(a.targetYearMonth));
  },
  getResponseByMonth(empId, ym) {
    return this.getAllResponses().find(r => r.subjectUserId === empId && r.targetYearMonth === ym) || null;
  },
  upsertResponse(response) {
    const list = this.getAllResponses();
    const idx = list.findIndex(r => r.id === response.id);
    if (idx >= 0) list[idx] = { ...list[idx], ...response };
    else list.push(response);
    save(KEYS.responses, list);
  },

  // Alerts
  getAllAlerts() { return load(KEYS.alerts) || []; },
  saveAlerts(list) { save(KEYS.alerts, list); },
  getAlerts(empId) {
    const all = this.getAllAlerts();
    const filtered = empId ? all.filter(a => a.subjectUserId === empId) : all;
    return filtered.sort((a, b) => b.targetYearMonth.localeCompare(a.targetYearMonth));
  },
  getActiveAlerts() {
    return this.getAllAlerts()
      .filter(a => a.status === 'triggered' || a.status === 'in_progress')
      .sort((a, b) => b.targetYearMonth.localeCompare(a.targetYearMonth));
  },
  getActiveAlertCount() {
    return this.getActiveAlerts().length;
  },
  upsertAlert(alert) {
    const list = this.getAllAlerts();
    const idx = list.findIndex(a => a.id === alert.id);
    if (idx >= 0) list[idx] = { ...list[idx], ...alert };
    else list.push(alert);
    save(KEYS.alerts, list);
  },
};
