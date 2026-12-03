/**
 * karyawan.js — Halaman karyawan: Absen, Laporan, Riwayat, Pantau (bila berhak), Akun.
 * Akun MONITOR (Ketua SPPG) hanya melihat Pantau dan Akun.
 * Form laporan dan pemantauan ada di laporan.js. Semua data server di-escape dengan esc().
 */

const TAB_KARYAWAN = { absen: 'Absen', laporan: 'Laporan', riwayat: 'Riwayat', pantau: 'Pantau', akun: 'Akun' };

/** Menampilkan halaman karyawan dan membuat menu bawah sesuai hak akses. */
function tampilKaryawan() {
  $('#v-karyawan').hidden = false;
  $('#k-nama').textContent = USER.nama;
  $('#k-jabatan').textContent = USER.jabatan;
  const tabs = USER.role === 'MONITOR' ? ['pantau', 'akun']
    : ['absen', 'laporan', 'riwayat'].concat(USER.monitoring === 'YA' ? ['pantau'] : [], ['akun']);
  $('#k-nav').innerHTML = tabs.map(t => '<button data-tab="' + t + '">' + TAB_KARYAWAN[t] + '</button>').join('');
  $('#k-nav').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) gantiTab(b.dataset.tab); };
  gantiTab(tabs[0]);
}

/** Berpindah tab dan memuat isinya. */
async function gantiTab(tab) {
  document.querySelectorAll('#k-nav button').forEach(b => b.classList.toggle('aktif', b.dataset.tab === tab));
  const el = $('#k-isi');
  el.onclick = null; el.onchange = null;
  el.innerHTML = '<p class="redup">Memuat...</p>';
  try {
    await ({ absen: renderAbsen, laporan: renderLaporan, riwayat: renderRiwayat, pantau: renderPantau, akun: renderAkun })[tab](el);
  } catch (e) { el.innerHTML = '<p class="galat">' + esc(e.message) + '</p>'; }
}

// ---------- Absen ----------

/** Tab Absen: status hari ini + tombol masuk/pulang + laporan wajib yang belum selesai. */
async function renderAbsen(el) {
  const s = await panggil('statusHariIni');
  const h = s.hariIni;
  el.innerHTML =
    '<div class="kartu"><div class="redup">' + esc(s.tanggal) + '</div>' +
    '<div class="jam">' + esc(jamSaja(s.waktuServer)) + '</div>' +
    (s.jendela ? '<div class="redup kecil-teks">Jendela absen divisi: ' + esc(s.jendela) + '</div>' : '') + '</div>' +
    '<div class="kartu"><h2>Status</h2>' +
    (h && h.shift && h.shift !== '-' ? '<div class="status-baris"><span>Shift</span><span>' + esc(h.shift) + '</span></div>' : '') +
    '<div class="status-baris"><span>Masuk</span><span>' + (h ? esc(jamSaja(h.jamMasuk)) + ' ' + badgeStatus(h.statusMasuk) : '-') + '</span></div>' +
    '<div class="status-baris"><span>Pulang</span><span>' + (h && (h.jamPulang || h.statusPulang) ? esc(jamSaja(h.jamPulang)) + ' ' + badgeStatus(h.statusPulang) : '-') + '</span></div></div>' +
    (s.pesan ? '<p class="peringatan">' + esc(s.pesan) + '</p>' : '') +
    (s.laporanBelum.length ? '<div class="kartu"><strong>Laporan wajib yang belum selesai:</strong><ul>' +
      s.laporanBelum.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul><button class="btn utama kecil" id="b-ke-laporan">Isi Laporan</button></div>' : '') +
    '<div class="baris"><button class="btn utama besar" id="b-masuk"' + (s.bolehMasuk ? '' : ' disabled') + '>Absen Masuk</button>' +
    '<button class="btn besar" id="b-pulang"' + (s.bolehPulang ? '' : ' disabled') + '>Absen Pulang</button></div>';
  $('#b-masuk').onclick = () => mulaiAbsen('MASUK', s.shifts);
  $('#b-pulang').onclick = () => mulaiAbsen('PULANG', []);
  if ($('#b-ke-laporan')) $('#b-ke-laporan').onclick = () => gantiTab('laporan');
}

/** Membuka kamera + GPS, lalu mengirim absen setelah foto diambil dan dikompres. */
async function mulaiAbsen(jenis, shifts) {
  const pilihShift = jenis === 'MASUK' && shifts.length;
  bukaModal('<h3>Absen ' + (jenis === 'MASUK' ? 'Masuk' : 'Pulang') + '</h3>' +
    (pilihShift ? '<label>Shift<select id="absen-shift"><option value="">Pilih shift...</option>' + shifts.map(x => '<option>' + esc(x) + '</option>').join('') + '</select></label>' : '') +
    '<div class="video-box"><video id="cam" playsinline muted autoplay></video></div>' +
    '<p class="redup" id="gps-info">Mencari lokasi...</p>' +
    '<div class="baris"><button class="btn" id="cam-batal">Batal</button>' +
    '<button class="btn utama" id="cam-ambil" disabled>Ambil Foto &amp; Kirim</button></div>');
  $('#cam-batal').onclick = tutupModal;
  let gps = null;
  try {
    await Promise.all([
      nyalakanKamera($('#cam')),
      ambilGPS().then(g => { gps = g; const i = $('#gps-info'); if (i) i.textContent = 'Lokasi siap (akurasi ±' + Math.round(g.akurasi) + ' m)'; })
    ]);
  } catch (e) { tutupModal(); toast(e.message, true); return; }
  const tombol = $('#cam-ambil');
  if (!tombol) return;   // modal sudah ditutup
  tombol.disabled = false;
  tombol.onclick = () => sibuk(tombol, async () => {
    const shift = pilihShift ? $('#absen-shift').value : '';
    if (pilihShift && !shift) throw new Error('Pilih shift terlebih dahulu.');
    const v = $('#cam');
    if (!v.videoWidth) throw new Error('Kamera belum siap, tunggu sebentar.');
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0);
    const h = await panggil('absen', { jenis: jenis, shift: shift, lat: gps.lat, lng: gps.lng, akurasi: gps.akurasi, foto: kompresKanvas(c) });
    tutupModal(); toast(h.pesan); gantiTab('absen');
  });
}

// ---------- Riwayat & Akun ----------

/** Tab Riwayat: 31 absen terakhir. */
async function renderRiwayat(el) {
  const r = await panggil('riwayatSaya');
  el.innerHTML = '<h2>Riwayat Absen</h2>' + tabel(['Tanggal', 'Shift', 'Masuk', 'Pulang'], r.daftar.map(x => [
    x.tanggal, x.shift || '-',
    { h: esc(jamSaja(x.jamMasuk)) + ' ' + badgeStatus(x.statusMasuk) },
    { h: esc(jamSaja(x.jamPulang)) + ' ' + badgeStatus(x.statusPulang) }
  ]));
}

/** Tab Akun: data singkat + ganti password. */
async function renderAkun(el) {
  el.innerHTML =
    '<div class="kartu"><h2>' + esc(USER.nama) + '</h2><p class="redup">ID ' + esc(USER.id) + ' · ' + esc(USER.jabatan) + '</p></div>' +
    '<div class="kartu"><h2>Ganti Password</h2>' +
    '<label>Password lama<input type="password" id="p-lama" autocomplete="current-password"></label>' +
    '<label>Password baru (min. 6 karakter)<input type="password" id="p-baru" autocomplete="new-password"></label>' +
    '<button class="btn utama blok" id="p-simpan">Simpan Password</button></div>';
  $('#p-simpan').onclick = ev => sibuk(ev.target, async () => {
    const h = await panggil('gantiPassword', { lama: $('#p-lama').value, baru: $('#p-baru').value });
    simpanToken(h.token);
    $('#p-lama').value = ''; $('#p-baru').value = '';
    toast(h.pesan);
  });
}
