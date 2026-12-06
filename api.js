/**
 * api.js â€” Pemanggil API ke Google Apps Script + fungsi bantu umum.
 * Dimuat PERTAMA (setelah config.js); dipakai oleh semua file JS lain.
 */

/** Pintasan pemilih elemen. */
const $ = (s, r) => (r || document).querySelector(s);

/** Mengamankan teks sebelum dimasukkan ke HTML (mencegah XSS). WAJIB untuk semua data dari server. */
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let TOKEN = localStorage.getItem('sppg_token') || '';
let USER = null;   // data pengguna yang sedang login
let KONFIG = {};   // pengaturan publik dari server (foto, laporan, nama lokasi)

/** Menyimpan/menghapus token sesi di perangkat. */
function simpanToken(t) {
  TOKEN = t || '';
  if (t) localStorage.setItem('sppg_token', t); else localStorage.removeItem('sppg_token');
}

/**
 * Memanggil API server. Mengembalikan data, atau melempar Error berisi pesan untuk pengguna.
 * Memakai Content-Type text/plain agar browser tidak mengirim preflight CORS (aturan Apps Script).
 */
async function panggil(api, data) {
  let res, json;
  try {
    res = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ api: api, token: TOKEN, data: data || {} }) });
    json = await res.json();
  } catch (e) {
    throw new Error('Tidak dapat terhubung ke server. Periksa internet atau alamat API_URL.');
  }
  if (!json.ok) {
    if (json.kode === 'SESI' && USER) keluar();
    if (json.kode === 'GANTI_PASSWORD') tampilWajibGanti();
    throw new Error(json.pesan || 'Terjadi kesalahan.');
  }
  return json.data;
}

/** Menampilkan pesan singkat di bawah layar. */
function toast(pesan, galat) {
  const t = $('#toast');
  t.textContent = pesan; t.className = 'tampil' + (galat ? ' salah' : '');
  clearTimeout(toast.w); toast.w = setTimeout(() => { t.className = ''; }, 3500);
}

/** Menjalankan fungsi async sambil mematikan tombol (mencegah klik ganda); galat tampil sebagai toast. */
async function sibuk(tombol, fungsi) {
  const awal = tombol.textContent;
  tombol.disabled = true; tombol.textContent = 'Memproses...';
  try { return await fungsi(); }
  catch (e) { toast(e.message, true); }
  finally { tombol.disabled = false; tombol.textContent = awal; }
}

/** Membuka modal dengan isi HTML (isi harus sudah di-escape). */
function bukaModal(html) { $('#modal-isi').innerHTML = html; $('#modal').hidden = false; }

/** Menutup modal (dan mematikan kamera bila sedang menyala). */
function tutupModal() { $('#modal').hidden = true; $('#modal-isi').innerHTML = ''; hentikanKamera(); }

/** 'yyyy-MM-dd HH:mm:ss' -> 'HH:mm'. */
function jamSaja(s) { return s ? s.slice(11, 16) : '-'; }

/** Tanggal hari ini menurut WIB, format yyyy-MM-dd. */
function hariIniWIB() { return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' }); }

/** Lencana status kecil berwarna. jenis: ok | warn | bad | (kosong). */
function badge(teks, jenis) { return teks ? '<span class="badge ' + (jenis || '') + '">' + esc(teks) + '</span>' : ''; }

/** Memilih warna lencana dari status absensi. */
function badgeStatus(s) {
  if (!s) return '';
  if (s === 'DI LUAR JAM') s = 'TERLAMBAT';   // nama lama pada data lama
  return badge(s, s === 'HADIR' || s === 'PULANG' ? 'ok' : s === 'TERLAMBAT' ? 'warn' : 'bad');
}

/** Keluar: hapus sesi lalu tampilkan halaman login. */
function keluar() {
  simpanToken('');
  USER = null;
  hentikanKamera();
  ['#v-karyawan', '#v-admin'].forEach(s => { $(s).hidden = true; });
  $('#k-isi').innerHTML = ''; $('#a-isi').innerHTML = '';
  document.body.classList.remove('side-buka');
  $('#modal').hidden = true;
  $('#v-login').hidden = false;
}

/** Setelah login/cek sesi berhasil: tampilkan halaman sesuai role. */
function masukAplikasi(h) {
  USER = h.user; KONFIG = h.konfig;
  if (h.wajibGanti) { tampilWajibGanti(); return; }   // login dengan password sementara
  $('#v-login').hidden = true;
  FORM_LOGIN.forEach(f => { $(f).hidden = f !== '#f-login'; });
  if (USER.role === 'ADMIN') tampilAdmin(); else tampilKaryawan();
}

/** Dijalankan saat halaman dibuka: lanjutkan sesi lama jika masih berlaku. */
async function mulaiAplikasi() {
  if (!TOKEN) return;
  try { masukAplikasi(await panggil('sesi')); } catch (e) { simpanToken(''); }
}
