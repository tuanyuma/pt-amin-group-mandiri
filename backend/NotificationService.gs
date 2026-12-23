/**
 * NotificationService.gs — Normalisasi nomor WhatsApp Indonesia, pembangun
 * tautan wa.me, dan notifikasi email otomatis yang aman terhadap kuota MailApp.
 */

function normalizeIndoPhone_(raw) {
  var digits = String(raw || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.indexOf('0') === 0) return '62' + digits.slice(1);
  if (digits.indexOf('8') === 0) return '62' + digits;
  return digits;
}

function buildWhatsAppUrl_(phone, text) {
  var norm = normalizeIndoPhone_(phone);
  if (!norm) return '';
  return 'https://wa.me/' + norm + '?text=' + encodeURIComponent(String(text || ''));
}

function getPengaturanMapQuick_() {
  var rows = repoList_(AGM_SHEETS_.PENGATURAN);
  var map = {};
  for (var i = 0; i < rows.length; i++) {
    var k = String(rows[i].kunci || '').trim();
    if (k) map[k] = String(rows[i].nilai || '');
  }
  return map;
}

function notifyNewRfqEmail_(rfq) {
  try {
    if (typeof MailApp === 'undefined' || !MailApp.getRemainingDailyQuota) {
      return { sent: false, reason: 'MAILAPP_UNAVAILABLE' };
    }
    var quota = MailApp.getRemainingDailyQuota();
    if (quota <= 5) {
      return { sent: false, reason: 'QUOTA_LOW' };
    }

    // Throttle notifikasi email: maks 10 email per 10 menit agar burst spam tidak menguras kuota harian
    var cache = CacheService.getScriptCache();
    var mailCount = Number(cache.get('agm_mail_10m') || 0);
    if (mailCount >= 10) {
      return { sent: false, reason: 'THROTTLED' };
    }

    var recipient = getProp_('NOTIFY_EMAIL', '').trim();
    if (!recipient) {
      var admins = getAllowedAdminEmails_();
      recipient = admins.length ? admins[0] : '';
    }
    if (!recipient || recipient.indexOf('@') === -1) {
      return { sent: false, reason: 'NO_RECIPIENT' };
    }

    var subject = '[PT AGM] Permintaan Baru ' + rfq.kodeTiket + ' — ' + rfq.instansi;
    var body = [
      'Permintaan Penawaran / Order Baru masuk melalui website PT. Amin Group Mandiri:',
      '',
      'Nomor Tiket   : ' + rfq.kodeTiket,
      'Tanggal       : ' + rfq.tanggal,
      'Lini Bisnis   : ' + rfq.sektor,
      'Pemohon       : ' + rfq.namaPemohon,
      'Instansi      : ' + rfq.instansi + ' (' + rfq.jenisKlien + ')',
      'WhatsApp/Telp : ' + rfq.telepon,
      'Email         : ' + (rfq.email || '-'),
      'Produk/Item   : ' + (rfq.itemTerkait || '-'),
      'Rincian       : ' + rfq.detailKebutuhan,
      '',
      'Silakan buka Admin Business Console PT AGM untuk menindaklanjuti.'
    ].join('\n');

    MailApp.sendEmail({
      to: recipient,
      subject: subject,
      body: body,
      name: 'Sistem PT. Amin Group Mandiri'
    });
    cache.put('agm_mail_10m', String(mailCount + 1), 600);
    return { sent: true, reason: 'OK' };
  } catch (err) {
    console.warn('Notifikasi email RFQ gagal: ' + String(err && err.message || err));
    return { sent: false, reason: 'SEND_ERROR' };
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    normalizeIndoPhone_,
    buildWhatsAppUrl_,
    notifyNewRfqEmail_
  };
}
