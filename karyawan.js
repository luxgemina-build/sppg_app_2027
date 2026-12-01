/**
 * karyawan.js — Halaman karyawan: Absen, Laporan, Riwayat, Tim (koordinator), Akun.
 * Semua data dari server di-escape dengan esc() sebelum masuk HTML.
 */

const TAB_KARYAWAN = { absen: 'Absen', laporan: 'Laporan', riwayat: 'Riwayat', tim: 'Tim', akun: 'Akun' };

/** Menampilkan halaman karyawan dan membuat menu bawah sesuai akses. */
function tampilKaryawan() {
  $('#v-karyawan').hidden = false;
  $('#k-nama').textContent = USER.nama;
  $('#k-jabatan').textContent = USER.jabatan;
  const tabs = ['absen', 'laporan', 'riwayat'];
  if (USER.aksesLaporan === 'KOORDINATOR') tabs.push('tim');
  tabs.push('akun');
  $('#k-nav').innerHTML = tabs.map(t => '<button data-tab="' + t + '">' + TAB_KARYAWAN[t] + '</button>').join('');
  $('#k-nav').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) gantiTab(b.dataset.tab); };
  gantiTab('absen');
}

/** Berpindah tab dan memuat isinya. */
async function gantiTab(tab) {
  document.querySelectorAll('#k-nav button').forEach(b => b.classList.toggle('aktif', b.dataset.tab === tab));
  const el = $('#k-isi');
  el.innerHTML = '<p class="redup">Memuat…</p>';
  try {
    await ({ absen: renderAbsen, laporan: renderLaporan, riwayat: renderRiwayat, tim: renderTim, akun: renderAkun })[tab](el);
  } catch (e) { el.innerHTML = '<p class="galat">' + esc(e.message) + '</p>'; }
}

// ---------- Absen ----------

/** Tab Absen: status hari ini + tombol masuk/pulang. */
async function renderAbsen(el) {
  const s = await panggil('statusHariIni');
  const h = s.hariIni;
  el.innerHTML =
    '<div class="kartu"><div class="redup">' + esc(s.tanggal) + '</div>' +
    '<div class="jam">' + esc(jamSaja(s.waktuServer)) + '</div>' +
    (s.jendela ? '<div class="redup kecil-teks">Jendela absen divisi: ' + esc(s.jendela) + '</div>' : '') + '</div>' +
    '<div class="kartu"><h2>Status</h2>' +
    '<div class="status-baris"><span>Masuk</span><span>' + (h ? esc(jamSaja(h.jamMasuk)) + ' ' + badgeStatus(h.statusMasuk) : '-') + '</span></div>' +
    '<div class="status-baris"><span>Pulang</span><span>' + (h && (h.jamPulang || h.statusPulang) ? esc(jamSaja(h.jamPulang)) + ' ' + badgeStatus(h.statusPulang) : '-') + '</span></div></div>' +
    (s.pesan ? '<p class="peringatan">' + esc(s.pesan) + '</p>' : '') +
    '<div class="baris"><button class="btn utama besar" id="b-masuk"' + (s.bolehMasuk ? '' : ' disabled') + '>Absen Masuk</button>' +
    '<button class="btn besar" id="b-pulang"' + (s.bolehPulang ? '' : ' disabled') + '>Absen Pulang</button></div>';
  $('#b-masuk').onclick = () => mulaiAbsen('MASUK');
  $('#b-pulang').onclick = () => mulaiAbsen('PULANG');
}

/** Membuka kamera + GPS, lalu mengirim absen setelah foto diambil dan dikompres. */
async function mulaiAbsen(jenis) {
  bukaModal('<h3>Absen ' + (jenis === 'MASUK' ? 'Masuk' : 'Pulang') + '</h3>' +
    '<div class="video-box"><video id="cam" playsinline muted autoplay></video></div>' +
    '<p class="redup" id="gps-info">Mencari lokasi…</p>' +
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
    const v = $('#cam');
    if (!v.videoWidth) throw new Error('Kamera belum siap, tunggu sebentar.');
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0);
    const foto = kompresKanvas(c);
    const h = await panggil('absen', { jenis: jenis, lat: gps.lat, lng: gps.lng, akurasi: gps.akurasi, foto: foto });
    tutupModal(); toast(h.pesan); gantiTab('absen');
  });
}

// ---------- Laporan divisi ----------

let FOTO_LAPORAN = [];   // foto laporan yang sudah dikompres, siap dikirim

/** Tab Laporan: form teks + foto. */
async function renderLaporan(el) {
  const s = await panggil('laporanStatus');
  FOTO_LAPORAN = [];
  if (!s.boleh) {
    el.innerHTML = '<div class="kartu"><h2>Laporan Divisi</h2><p>Anda belum diberi akses upload laporan. Hubungi admin.</p></div>';
    return;
  }
  el.innerHTML =
    '<div class="kartu"><h2>Laporan Divisi</h2>' +
    '<p class="redup">Tanggal kerja: ' + esc(s.tanggal) + (s.wajib ? ' · <b>wajib setiap hari</b>' : '') + '</p>' +
    (s.sudah ? '<p class="ok">✔ Laporan hari ini sudah terkirim. Anda dapat memperbaruinya.</p>' : '<p class="peringatan">Laporan hari ini belum dikirim.</p>') +
    '<label>Isi laporan<textarea id="l-teks" rows="5" maxlength="' + esc(KONFIG.laporanMaksKarakter) + '">' + esc(s.teks) + '</textarea></label>' +
    '<label>Foto (maks ' + esc(KONFIG.laporanMaksFoto) + ')<input type="file" id="l-foto" accept="image/*" multiple></label>' +
    (s.jumlahFoto ? '<p class="redup kecil-teks">' + esc(s.jumlahFoto) + ' foto sudah tersimpan. Pilih foto baru hanya jika ingin menggantinya.</p>' : '') +
    '<div class="thumbs" id="l-prev"></div>' +
    '<button class="btn utama blok" id="l-kirim">' + (s.sudah ? 'Perbarui Laporan' : 'Kirim Laporan') + '</button></div>';

  $('#l-foto').onchange = async e => {
    const files = Array.from(e.target.files).slice(0, KONFIG.laporanMaksFoto);
    $('#l-prev').innerHTML = '<span class="redup">Memproses foto…</span>';
    try {
      FOTO_LAPORAN = [];
      for (const f of files) FOTO_LAPORAN.push(kompresKanvas(await fileKeKanvas(f)));
      $('#l-prev').innerHTML = FOTO_LAPORAN.map(u => '<img src="' + u + '" alt="Pratinjau">').join('');
    } catch (err) { FOTO_LAPORAN = []; $('#l-prev').innerHTML = ''; toast('Foto tidak dapat diproses.', true); }
  };
  $('#l-kirim').onclick = ev => sibuk(ev.target, async () => {
    const h = await panggil('laporanKirim', { teks: $('#l-teks').value, fotos: FOTO_LAPORAN });
    toast(h.pesan); gantiTab('laporan');
  });
}

/** Tab Tim (koordinator): laporan seluruh anggota divisi. */
async function renderTim(el) { await renderDaftarLaporan(el); }

// ---------- Riwayat & Akun ----------

/** Tab Riwayat: 31 absen terakhir. */
async function renderRiwayat(el) {
  const r = await panggil('riwayatSaya');
  el.innerHTML = '<h2>Riwayat Absen</h2>' + tabel(['Tanggal', 'Masuk', 'Pulang'], r.daftar.map(x => [
    x.tanggal,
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
