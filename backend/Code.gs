/**
 * Code.gs — HTTP Entry Points (doGet / doPost) Pure JSON REST API
 * untuk PT. Amin Group Mandiri (PT AGM) — Hybrid Stack $0 (Combo 1).
 *
 * - Semua respons memakai envelope { ok, data, error, meta }.
 * - Seluruh action admin.* dilindungi guard requireAdmin_(token) di server.
 * - Tidak pernah mengirim stack trace atau rahasia server ke klien.
 */

function doGet(e) {
  var requestId = newId_('REQ');
  try {
    verifyOptionalProxySecret_(e);
    var params = (e && e.parameter) || {};
    var action = String(params.action || 'health').trim();
    var data = routeGet_(action, params);
    return jsonOk_(data, requestId);
  } catch (err) {
    return jsonError_(err, requestId);
  }
}

function doPost(e) {
  var requestId = newId_('REQ');
  try {
    verifyOptionalProxySecret_(e);
    var body = parseJsonBody_(e);
    var action = String(body.action || '').trim();
    if (!action) throw makeAppError_('INVALID_ACTION', 'Parameter action wajib diisi.');

    var payload = body.payload || {};
    var token = String(body._token || '').trim();
    var data = routePost_(action, payload, token);
    return jsonOk_(data, requestId);
  } catch (err) {
    return jsonError_(err, requestId);
  }
}

function routeGet_(action, params) {
  switch (action) {
    case 'health':
      return {
        status: 'ok',
        app: 'PT. Amin Group Mandiri API',
        cacheVersion: getPublicCacheVersion_(),
        timestamp: nowIso_()
      };
    case 'public.bootstrap':
      return getPublicBootstrap_(params.nocache);
    case 'public.verify':
      return verifyDocumentPublic_(params.code, params.sig);
    default:
      throw makeAppError_('NOT_FOUND', 'Action GET tidak dikenal.');
  }
}

function routePost_(action, payload, token) {
  // 1. Public & Auth POST actions
  if (action === 'public.rfq.create') return createPublicRfq_(payload);
  if (action === 'auth.google') return loginWithGoogle_(payload && payload.idToken);
  if (action === 'auth.emergency') return loginWithEmergency_(payload && payload.username, payload && payload.password);

  // 2. Protected Admin POST actions (WAJIB requireAdmin_ sebelum logika bisnis)
  if (action.indexOf('admin.') === 0) {
    if (action === 'admin.auth.logout') return logoutAdmin_(token);
    var actor = requireAdmin_(token);
    switch (action) {
      case 'admin.auth.verify':
        return { valid: true, actor: actor };
      case 'admin.dashboard':
        return getAdminDashboard_(actor);
      case 'admin.rfq.updateStatus':
        return updateRfqStatus_(payload, actor);
      case 'admin.transaksi.save':
        return saveTransaksi_(payload, actor);
      case 'admin.katalog.save':
        return saveKatalogItem_(payload, actor);
      case 'admin.katalog.toggle':
        return toggleKatalogItem_(payload, actor);
      case 'admin.portofolio.save':
        return savePortofolioItem_(payload, actor);
      case 'admin.portofolio.toggle':
        return togglePortofolioItem_(payload, actor);
      case 'admin.cms.save':
        return saveCmsPengaturan_(payload, actor);
      default:
        throw makeAppError_('NOT_FOUND', 'Action Admin tidak dikenal.');
    }
  }

  throw makeAppError_('NOT_FOUND', 'Action POST tidak dikenal.');
}

function verifyOptionalProxySecret_(e) {
  if (getProp_('REQUIRE_PROXY_SECRET', '') !== 'true') return;
  var expected = requireProp_('PROXY_SECRET');
  var actual = String((e && e.parameter && e.parameter._proxySecret) || '');
  if (!constantTimeEqual_(actual, expected)) {
    throw makeAppError_('FORBIDDEN', 'Akses langsung ditolak.');
  }
}

function parseJsonBody_(e) {
  var raw = e && e.postData && e.postData.contents;
  if (!raw) return {};
  if (raw.length > 200000) {
    throw makeAppError_('PAYLOAD_TOO_LARGE', 'Ukuran permintaan terlalu besar.');
  }
  try {
    return JSON.parse(raw);
  } catch (err) {
    throw makeAppError_('INVALID_JSON', 'Format body JSON tidak valid.');
  }
}

function jsonOk_(data, requestId) {
  return ContentService
    .createTextOutput(JSON.stringify({
      ok: true,
      data: data,
      error: null,
      meta: { requestId: requestId }
    }))
    .setMimeType(ContentService.MimeType.JSON);
}

function jsonError_(err, requestId) {
  var code = (err && err.appCode) || 'INTERNAL_ERROR';
  var message = (err && err.appCode && err.message)
    ? String(err.message)
    : 'Terjadi kesalahan pada server. Silakan coba lagi beberapa saat.';
  console.error(JSON.stringify({ requestId: requestId, code: code, detail: redactSensitive_(String(err && err.message || err)) }));
  return ContentService
    .createTextOutput(JSON.stringify({
      ok: false,
      data: null,
      error: { code: code, message: message },
      meta: { requestId: requestId }
    }))
    .setMimeType(ContentService.MimeType.JSON);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { doGet, doPost };
}
