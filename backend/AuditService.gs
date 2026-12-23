/**
 * AuditService.gs — Pencatatan aktivitas keamanan & operasional (append-only)
 * dengan redaksi otomatis terhadap teks sensitif.
 */

function redactSensitive_(text) {
  var s = clampString_(text, 400);
  if (!s) return '';
  // Redaksi pola JWT, token panjang, atau key=value rahasia
  s = s.replace(/eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}/g, '[REDACTED_JWT]');
  s = s.replace(/(password|passwd|secret|token|apikey|api_key)\s*[:=]\s*\S+/gi, '$1=[REDACTED]');
  return s;
}

function recordAudit_(aktor, metodeAuth, aksi, target, ringkasan) {
  try {
    var rec = {
      id: newId_('AUD'),
      waktu: nowIso_(),
      aktor: clampString_(aktor || 'system', 120),
      metodeAuth: clampString_(metodeAuth || 'system', 32),
      aksi: clampString_(aksi || 'EVENT', 64),
      target: clampString_(target || '-', 80),
      ringkasan: redactSensitive_(ringkasan || '')
    };
    return repoInsert_(AGM_SHEETS_.AUDIT, rec);
  } catch (err) {
    console.warn('Gagal menulis AuditLog: ' + String(err && err.message || err));
    return null;
  }
}

function listRecentAudit_(limit) {
  var max = Math.min(200, Math.max(1, Number(limit || 50)));
  var all = repoList_(AGM_SHEETS_.AUDIT);
  return all.slice(-max).reverse();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    redactSensitive_,
    recordAudit_,
    listRecentAudit_
  };
}
