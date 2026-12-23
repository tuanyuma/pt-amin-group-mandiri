/**
 * Konfigurasi Publik Frontend — PT. Amin Group Mandiri (PT AGM)
 *
 * CATATAN KEAMANAN:
 * File ini bersifat publik di browser. JANGAN pernah menaruh secret, password,
 * SESSION_SECRET, atau QR_HMAC_SECRET di sini.
 *
 * - GAS_API_URL sudah tersambung otomatis ke Web App Apps Script PT AGM.
 * - Isi GOOGLE_CLIENT_ID setelah membuat OAuth 2.0 Web Client ID di Google Cloud Console
 *   (Authorized JavaScript origin: https://tuanyuma.github.io).
 */
window.AGM_CONFIG = {
  GAS_API_URL: 'https://script.google.com/macros/s/AKfycbwaXDflKN2XZs2eZB1oAY0vK1F_lUWA95hFCpoImMC5DDZRA8RYvLQMhnnQ07FtX9wZyQ/exec',
  GOOGLE_CLIENT_ID: '',
  FALLBACK_WHATSAPP: '6281200000000',
  APP_NAME: 'PT. Amin Group Mandiri (PT AGM)'
};
