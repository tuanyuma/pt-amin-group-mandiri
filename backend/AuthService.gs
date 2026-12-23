/**
 * AuthService.gs — Autentikasi Ganda Admin PT. Amin Group Mandiri (PT AGM):
 * 1. Login Utama: Akun Google (Google Identity Services ID Token -> verifikasi server-side + allowlist ADMIN_EMAILS)
 * 2. Login Darurat (Tersembunyi): Username & Password (hash SHA-256 + salt di Script Properties + lockout 5x/15m)
 *
 * Keduanya menerbitkan token sesi HMAC-SHA256 stateless dengan dukungan pencabutan (revocation) saat logout.
 */

var AGM_SESSION_TTL_GOOGLE_SEC_ = 8 * 3600;     // 8 jam
var AGM_SESSION_TTL_EMERGENCY_SEC_ = 4 * 3600;  // 4 jam
var AGM_LOCKOUT_MAX_FAILS_ = 5;
var AGM_LOCKOUT_WINDOW_SEC_ = 15 * 60;          // 15 menit

function base64UrlEncodeStr_(str) {
  var bytes = Utilities.newBlob(String(str), 'text/plain', 'UTF-8').getBytes();
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '');
}

function base64UrlDecodeStr_(b64) {
  var padded = String(b64 || '').replace(/-/g, '+').replace(/_/g, '/');
  while (padded.length % 4 !== 0) padded += '=';
  var bytes = Utilities.base64Decode(padded);
  return Utilities.newBlob(bytes).getDataAsString('UTF-8');
}

function hmacSignBase64Url_(message, secret) {
  var sigBytes = Utilities.computeHmacSha256Signature(String(message), String(secret), Utilities.Charset.UTF_8);
  return Utilities.base64EncodeWebSafe(sigBytes).replace(/=+$/, '');
}

function getAllowedAdminEmails_() {
  var raw = getProp_('ADMIN_EMAILS', '');
  return raw
    .split(/[,;\s]+/)
    .map(function (e) { return e.trim().toLowerCase(); })
    .filter(function (e) { return e.length > 3 && e.indexOf('@') > 0; });
}

function issueSessionToken_(actor) {
  var secret = requireProp_('SESSION_SECRET');
  var ttlSec = actor.method === 'emergency' ? AGM_SESSION_TTL_EMERGENCY_SEC_ : AGM_SESSION_TTL_GOOGLE_SEC_;
  var nowSec = Math.floor(Date.now() / 1000);
  var claims = {
    jti: newId_('SES'),
    sub: String(actor.sub || ''),
    name: clampString_(actor.name || actor.sub, 80),
    role: 'admin',
    method: actor.method === 'emergency' ? 'emergency' : 'google',
    iat: nowSec,
    exp: nowSec + ttlSec
  };
  var payloadB64 = base64UrlEncodeStr_(JSON.stringify(claims));
  var sig = hmacSignBase64Url_(payloadB64, secret);
  return {
    token: payloadB64 + '.' + sig,
    expiresAt: new Date(claims.exp * 1000).toISOString(),
    actor: {
      sub: claims.sub,
      name: claims.name,
      role: claims.role,
      method: claims.method
    }
  };
}

function verifySessionToken_(token) {
  var raw = String(token || '').trim();
  if (!raw) throw makeAppError_('UNAUTHORIZED', 'Sesi tidak ditemukan. Silakan masuk kembali.');
  var parts = raw.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw makeAppError_('UNAUTHORIZED', 'Format token sesi tidak valid.');
  }

  var secret = requireProp_('SESSION_SECRET');
  var expectedSig = hmacSignBase64Url_(parts[0], secret);
  if (!constantTimeEqual_(parts[1], expectedSig)) {
    throw makeAppError_('UNAUTHORIZED', 'Token sesi tidak sah.');
  }

  var claims;
  try {
    claims = JSON.parse(base64UrlDecodeStr_(parts[0]));
  } catch (e) {
    throw makeAppError_('UNAUTHORIZED', 'Payload sesi rusak.');
  }

  var nowSec = Math.floor(Date.now() / 1000);
  if (!claims || !claims.exp || nowSec >= Number(claims.exp)) {
    throw makeAppError_('UNAUTHORIZED', 'Sesi Anda sudah berakhir. Silakan masuk kembali.');
  }

  // Cek daftar blokir logout di CacheService
  if (claims.jti && CacheService.getScriptCache().get('revoked_' + claims.jti)) {
    throw makeAppError_('UNAUTHORIZED', 'Sesi sudah keluar. Silakan masuk kembali.');
  }

  return claims;
}

/**
 * Guard tunggal wajib di awal setiap action admin.*.
 * Memverifikasi tanda tangan HMAC, expiry, revocation, DAN status allowlist terkini di server.
 */
function requireAdmin_(token) {
  var claims = verifySessionToken_(token);
  if (claims.role !== 'admin') {
    throw makeAppError_('FORBIDDEN', 'Akses ditolak. Diperlukan hak Admin.');
  }

  if (claims.method === 'google') {
    var allowed = getAllowedAdminEmails_();
    if (allowed.indexOf(String(claims.sub || '').toLowerCase()) === -1) {
      throw makeAppError_('FORBIDDEN', 'Email Admin ini tidak lagi terdaftar pada allowlist.');
    }
  } else if (claims.method === 'emergency') {
    var emUser = getProp_('EMERGENCY_USERNAME', '').trim();
    if (!emUser || !constantTimeEqual_(claims.sub, emUser)) {
      throw makeAppError_('FORBIDDEN', 'Akun darurat telah berubah atau dinonaktifkan.');
    }
  } else {
    throw makeAppError_('UNAUTHORIZED', 'Metode autentikasi tidak dikenal.');
  }

  return {
    jti: claims.jti,
    sub: claims.sub,
    name: claims.name,
    role: 'admin',
    method: claims.method,
    exp: claims.exp
  };
}

/**
 * Login Utama: Verifikasi Google Identity Services ID Token di sisi server.
 */
function loginWithGoogle_(idToken) {
  var jwt = String(idToken || '').trim();
  if (!jwt || jwt.split('.').length !== 3 || jwt.length > 4096) {
    throw makeAppError_('INVALID_INPUT', 'Token Google tidak valid.');
  }

  var expectedClientId = requireProp_('GOOGLE_CLIENT_ID');
  var allowedEmails = getAllowedAdminEmails_();
  if (allowedEmails.length === 0) {
    throw makeAppError_('CONFIG_ERROR', 'Daftar ADMIN_EMAILS belum diatur di Script Properties.');
  }

  var resp = UrlFetchApp.fetch(
    'https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(jwt),
    { method: 'get', muteHttpExceptions: true }
  );
  if (resp.getResponseCode() !== 200) {
    recordAudit_('unknown', 'google', 'LOGIN_GOOGLE_FAIL', 'auth.google', 'Token Google ditolak endpoint tokeninfo');
    throw makeAppError_('UNAUTHORIZED', 'Verifikasi akun Google gagal. Coba masuk lagi.');
  }

  var info;
  try {
    info = JSON.parse(resp.getContentText());
  } catch (e) {
    throw makeAppError_('UNAUTHORIZED', 'Respons verifikasi Google tidak valid.');
  }

  var audOk = constantTimeEqual_(String(info.aud || ''), expectedClientId);
  var issVal = String(info.iss || '');
  var issOk = issVal === 'https://accounts.google.com' || issVal === 'accounts.google.com';
  var verified = info.email_verified === true || String(info.email_verified) === 'true';
  var email = String(info.email || '').trim().toLowerCase();
  var expSec = Number(info.exp || 0);
  var nowSec = Math.floor(Date.now() / 1000);

  if (!audOk || !issOk || !verified || !email || (expSec && nowSec >= expSec)) {
    recordAudit_(email || 'unknown', 'google', 'LOGIN_GOOGLE_FAIL', 'auth.google', 'Klaim token Google tidak sesuai');
    throw makeAppError_('UNAUTHORIZED', 'Token akun Google tidak memenuhi syarat keamanan.');
  }

  if (allowedEmails.indexOf(email) === -1) {
    recordAudit_(email, 'google', 'LOGIN_GOOGLE_DENIED', 'auth.google', 'Email tidak masuk allowlist Admin');
    throw makeAppError_('FORBIDDEN', 'Akun Google Anda tidak terdaftar sebagai Admin PT AGM.');
  }

  var session = issueSessionToken_({
    sub: email,
    name: clampString_(info.name || email.split('@')[0], 80),
    method: 'google'
  });
  recordAudit_(email, 'google', 'LOGIN_GOOGLE_OK', 'auth.google', 'Admin masuk melalui Akun Google');
  return session;
}

/**
 * Login Darurat (Tersembunyi): Username & Password dari Script Properties + Lockout 5x/15m.
 */
function loginWithEmergency_(username, password) {
  var cache = CacheService.getScriptCache();
  var props = PropertiesService.getScriptProperties();
  var nowMs = Date.now();
  var lockUntil = Math.max(
    Number(cache.get('agm_em_lock_until') || 0),
    Number(props.getProperty('AGM_EM_LOCK_UNTIL') || 0)
  );
  if (lockUntil > nowMs) {
    var mins = Math.max(1, Math.ceil((lockUntil - nowMs) / 60000));
    recordAudit_(clampString_(username || 'unknown', 60), 'emergency', 'LOGIN_EMERGENCY_LOCKED', 'auth.emergency', 'Percobaan saat akun darurat terkunci');
    throw makeAppError_('LOCKED', 'Terlalu banyak percobaan gagal. Coba lagi dalam ' + mins + ' menit.');
  }

  var expectedUser = getProp_('EMERGENCY_USERNAME', '').trim();
  var salt = getProp_('EMERGENCY_SALT', '');
  var expectedHash = getProp_('EMERGENCY_PASS_HASH', '');
  if (!expectedUser || !salt || !expectedHash) {
    throw makeAppError_('CONFIG_ERROR', 'Login darurat belum diaktifkan di Script Properties.');
  }

  var userIn = String(username || '').trim();
  var passIn = String(password || '');
  // Selalu hitung hash terlebih dahulu agar waktu eksekusi konstan meski username salah
  var computedHash = hashPasswordIterated_(salt, passIn);
  var userMatch = constantTimeEqual_(userIn, expectedUser);
  var passMatch = constantTimeEqual_(computedHash, expectedHash);

  if (!userMatch || !passMatch) {
    var fails = Number(cache.get('agm_em_fail_cnt') || 0) + 1;
    cache.put('agm_em_fail_cnt', String(fails), AGM_LOCKOUT_WINDOW_SEC_);
    if (fails >= AGM_LOCKOUT_MAX_FAILS_) {
      var untilStr = String(nowMs + AGM_LOCKOUT_WINDOW_SEC_ * 1000);
      cache.put('agm_em_lock_until', untilStr, AGM_LOCKOUT_WINDOW_SEC_);
      props.setProperty('AGM_EM_LOCK_UNTIL', untilStr);
      cache.remove('agm_em_fail_cnt');
    }
    recordAudit_(clampString_(userIn || 'unknown', 60), 'emergency', 'LOGIN_EMERGENCY_FAIL', 'auth.emergency', 'Gagal login darurat (percobaan ke-' + fails + ')');
    throw makeAppError_('UNAUTHORIZED', 'Username atau kata sandi darurat salah.');
  }

  cache.remove('agm_em_fail_cnt');
  cache.remove('agm_em_lock_until');
  if (props.deleteProperty) props.deleteProperty('AGM_EM_LOCK_UNTIL');
  else props.setProperty('AGM_EM_LOCK_UNTIL', '0');

  var session = issueSessionToken_({
    sub: expectedUser,
    name: 'Admin Darurat PT AGM',
    method: 'emergency'
  });
  recordAudit_(expectedUser, 'emergency', 'LOGIN_EMERGENCY_OK', 'auth.emergency', 'Admin masuk melalui mode Login Darurat');
  return session;
}

function logoutAdmin_(token) {
  var actor = requireAdmin_(token);
  var ttl = Math.max(60, Math.min(21600, Number(actor.exp) - Math.floor(Date.now() / 1000)));
  CacheService.getScriptCache().put('revoked_' + actor.jti, '1', ttl);
  recordAudit_(actor.sub, actor.method, 'LOGOUT', 'auth.logout', 'Sesi Admin ditutup');
  return { loggedOut: true };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    issueSessionToken_,
    verifySessionToken_,
    requireAdmin_,
    loginWithGoogle_,
    loginWithEmergency_,
    logoutAdmin_
  };
}
