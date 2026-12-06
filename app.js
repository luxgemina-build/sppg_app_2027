/**
 * app.js — Pengikat awal halaman (dimuat TERAKHIR).
 * Alur login: (1) Email/ID + password -> (2) kode 6 angka dari email -> sesi 30 hari (disimpan di perangkat).
 * Lupa Password: password sementara lewat email, lalu WAJIB membuat password baru.
 * "Ingat saya": hanya Email/ID yang disimpan aplikasi. Password TIDAK disimpan oleh aplikasi ini sama sekali;
 * bila browser mendukung, password diserahkan ke pengelola password milik browser/HP (terenkripsi oleh sistem).
 * Skrip ini dipisah dari index.html agar Content Security Policy melarang skrip inline.
 */

let TOKEN_MFA = '';        // token sementara antara password benar dan kode benar
let PW_MENUNGGU = '';      // password sementara di memori (bukan disk) agar bisa diserahkan ke browser setelah login sukses
const KUNCI_INGAT = 'sppg_ingat_id';

const FORM_LOGIN = ['#f-login', '#f-mfa', '#f-lupa', '#f-baru'];
/** Menampilkan satu formulir login saja. */
function tampilForm(id) { FORM_LOGIN.forEach(f => { $(f).hidden = f !== id; }); $('#v-login').hidden = false; }

/** Kembali ke langkah 1 (Email/ID + password). */
function kembaliKeLogin() { TOKEN_MFA = ''; PW_MENUNGGU = ''; $('#login-pw').value = ''; tampilForm('#f-login'); }

try {
  const id = localStorage.getItem(KUNCI_INGAT);
  if (id) { $('#login-id').value = id; $('#login-ingat').checked = true; }
} catch (e) { /* penyimpanan diblokir: abaikan */ }

/** Menyerahkan kredensial ke pengelola password browser (bila ada). Aplikasi tidak menyimpannya sendiri. */
async function simpanKePengelola(id, pw) {
  try {
    if (window.PasswordCredential && navigator.credentials && navigator.credentials.store)
      await navigator.credentials.store(new PasswordCredential({ id: id, password: pw, name: id }));
  } catch (e) { /* tidak didukung: abaikan */ }
}

/** Setelah kode benar: simpan sesi (30 hari) lalu masuk, atau minta password baru. */
async function selesaiLogin(h) {
  const ingat = $('#login-ingat').checked, id = $('#login-id').value.trim();
  try { if (ingat && id) localStorage.setItem(KUNCI_INGAT, id); else localStorage.removeItem(KUNCI_INGAT); } catch (e) { /* abaikan */ }
  if (ingat && !h.wajibGanti && PW_MENUNGGU) await simpanKePengelola(id, PW_MENUNGGU);   // password sementara tidak disimpan
  PW_MENUNGGU = ''; TOKEN_MFA = '';
  simpanToken(h.token);
  masukAplikasi(h);
}

$('#f-login').addEventListener('submit', e => {
  e.preventDefault();
  sibuk($('#login-btn'), async () => {
    const h = await panggil('login', { id: $('#login-id').value, password: $('#login-pw').value });
    PW_MENUNGGU = $('#login-pw').value; $('#login-pw').value = '';
    TOKEN_MFA = h.tokenMfa;
    $('#mfa-intro').textContent = 'Kode 6 angka sudah dikirim ke ' + h.email + '. Buka email Anda, lalu ketik kodenya di sini.';
    $('#mfa-kode').value = ''; tampilForm('#f-mfa'); $('#mfa-kode').focus();
  });
});

$('#f-mfa').addEventListener('submit', e => {
  e.preventDefault();
  sibuk($('#mfa-btn'), async () => {
    try { await selesaiLogin(await panggil('mfaVerifikasi', { tokenMfa: TOKEN_MFA, kode: $('#mfa-kode').value })); }
    catch (err) { if (/login ulang|Terlalu banyak/.test(err.message)) kembaliKeLogin(); throw err; }
  });
});

$('#mfa-ulang').addEventListener('click', ev => sibuk(ev.target, async () => {
  try { const r = await panggil('mfaKirimUlang', { tokenMfa: TOKEN_MFA }); toast('Kode baru dikirim ke ' + r.email + '.'); }
  catch (err) { if (/login ulang/.test(err.message)) kembaliKeLogin(); throw err; }
}));
$('#mfa-batal').addEventListener('click', kembaliKeLogin);

// ---- Lupa Password ----
$('#lupa-buka').addEventListener('click', () => { $('#lupa-id').value = $('#login-id').value; tampilForm('#f-lupa'); });
$('#lupa-batal').addEventListener('click', kembaliKeLogin);
$('#f-lupa').addEventListener('submit', e => {
  e.preventDefault();
  sibuk($('#lupa-btn'), async () => {
    const r = await panggil('lupaPassword', { id: $('#lupa-id').value });
    $('#login-id').value = $('#lupa-id').value; kembaliKeLogin(); toast(r.pesan);
  });
});

// ---- Wajib membuat password baru (setelah login dengan password sementara) ----
/** Dipanggil api.js bila sesi menuntut password baru (saat login atau saat halaman dibuka ulang). */
function tampilWajibGanti() {
  ['#v-karyawan', '#v-admin'].forEach(s => { $(s).hidden = true; });
  $('#baru-1').value = ''; $('#baru-2').value = ''; tampilForm('#f-baru');
}
$('#f-baru').addEventListener('submit', e => {
  e.preventDefault();
  sibuk($('#baru-btn'), async () => {
    if ($('#baru-1').value !== $('#baru-2').value) throw new Error('Kedua password baru tidak sama.');
    const h = await panggil('gantiPassword', { baru: $('#baru-1').value });
    simpanToken(h.token);
    $('#baru-1').value = ''; $('#baru-2').value = '';
    masukAplikasi(await panggil('sesi')); toast(h.pesan);
  });
});
$('#baru-keluar').addEventListener('click', () => { keluar(); kembaliKeLogin(); });

$('#k-keluar').addEventListener('click', () => keluar());
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') tutupModal(); });
// Tombol penutup memakai atribut data-* (bukan onclick inline) karena CSP melarang skrip inline.
document.addEventListener('click', e => {
  if (e.target.closest('[data-tutup]')) tutupModal();
  if (e.target.closest('[data-tutup-foto]')) tutupFoto();
});
mulaiAplikasi();
