/**
 * admin.js — Dashboard admin dengan SIDEBAR.
 * Setiap menu = satu fungsi RA.<nama>(el). Untuk menambah menu: tambah baris di MENU_ADMIN
 * dan fungsi RA.<nama>. Menu Laporan: filter dulu, baru data (RA.laporan).
 * Semua data dari server di-escape dengan esc().
 */

const MENU_ADMIN = [
  ['ringkasan', 'Ringkasan'], ['laporan', 'Laporan'],
  ['karyawan', 'Karyawan & Penugasan'], ['divisi', 'Divisi & Jam'], ['referensi', 'Data Referensi'],
  ['libur', 'Hari Libur'], ['pengaturan', 'Pengaturan'], ['keamanan', 'Keamanan & Cadangan'], ['log', 'Log']
];
const RA = {};   // fungsi render per menu

/**
 * Membuat tabel HTML. Sel berupa teks biasa (di-escape otomatis)
 * atau objek {h:'<html aman>'} untuk HTML yang sudah di-escape.
 */
function tabel(kepala, baris) {
  if (!baris.length) return '<p class="redup">Tidak ada data.</p>';
  const sel = c => (c && c.h !== undefined) ? c.h : esc(c);
  return '<div class="gulung"><table><thead><tr>' + kepala.map(h => '<th>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' +
    baris.map(r => '<tr>' + r.map(c => '<td>' + sel(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
}

/** Tombol lihat foto absensi (dimuat hanya saat diklik; penangan klik ada di laporan.js). */
function tombolFoto(id, api, label) {
  return id ? '<button class="btn kecil" data-foto="' + esc(id) + '" data-api="' + esc(api) + '">' + esc(label) + '</button>' : '';
}

/** Menampilkan halaman admin dengan sidebar. */
function tampilAdmin() {
  $('#v-admin').hidden = false;
  $('#a-side').innerHTML =
    '<div class="merk"><strong>SPPG</strong><span class="redup kecil-teks">' + esc(KONFIG.namaLokasi) + '</span></div>' +
    '<nav>' + MENU_ADMIN.map(m => '<button data-menu="' + m[0] + '">' + esc(m[1]) + '</button>').join('') + '</nav>' +
    '<div class="pengguna"><span>' + esc(USER.nama) + '</span><button class="btn kecil" id="a-keluar">Keluar</button></div>';
  $('#a-side').onclick = e => {
    const b = e.target.closest('[data-menu]');
    if (b) bukaMenuAdmin(b.dataset.menu);
    if (e.target.id === 'a-keluar') keluar();
  };
  $('#a-menu').onclick = () => document.body.classList.toggle('side-buka');
  $('#a-overlay').onclick = () => document.body.classList.remove('side-buka');
  bukaMenuAdmin('ringkasan');
}

/** Membuka satu menu admin. */
async function bukaMenuAdmin(kunci) {
  document.body.classList.remove('side-buka');
  document.querySelectorAll('#a-side nav button').forEach(b => b.classList.toggle('aktif', b.dataset.menu === kunci));
  $('#a-judul').textContent = MENU_ADMIN.find(m => m[0] === kunci)[1];
  const el = $('#a-isi');
  el.onclick = null; el.onchange = null;
  el.innerHTML = '<p class="redup">Memuat...</p>';
  try { await RA[kunci](el); } catch (e) { el.innerHTML = '<p class="galat">' + esc(e.message) + '</p>'; }
}

// ---------- Ringkasan ----------

RA.ringkasan = async el => {
  const r = await panggil('adminRingkasan');
  const k = (a, b) => '<div class="stat"><div class="angka">' + esc(a) + '</div><div class="redup">' + esc(b) + '</div></div>';
  el.innerHTML = '<p class="redup">Data hari ini (' + esc(r.tanggal) + ')' + (r.hariKerja ? '' : ' · bukan hari kerja') + '</p><div class="grid-stat">' +
    k(r.karyawanAktif, 'Karyawan aktif') + k(r.hadir, 'Sudah absen masuk') + k(r.masihDiTempat, 'Belum pulang') +
    k(r.belumAbsen, 'Belum absen') + k(r.laporanMasuk, 'Laporan wajib Lengkap') + k(r.belumLapor, 'Laporan belum lengkap') + '</div>';
};

// ---------- Karyawan & penugasan ----------

let DAFTAR_KARYAWAN = [], DAFTAR_DIVISI_NAMA = [], DAFTAR_PENUGASAN = [], DIVISI_FORM = [];

/** Menampilkan password baru satu kali (tambah/reset). */
function tampilkanPassword(judul, baris) {
  const teks = baris.map(b => b.id + ' | ' + b.nama + ' | ' + b.password).join('\n');
  bukaModal('<h3>' + esc(judul) + '</h3><p class="peringatan">Password hanya ditampilkan SEKARANG. Catat atau salin, lalu berikan kepada karyawan.</p>' +
    tabel(['ID', 'Nama', 'Password'], baris.map(b => [b.id, b.nama, b.password])) +
    '<div class="baris"><button class="btn" id="m-salin">Salin</button><button class="btn utama" data-tutup="1">Selesai</button></div>');
  $('#m-salin').onclick = () => { navigator.clipboard.writeText(teks).then(() => toast('Tersalin.'), () => toast('Gagal menyalin.', true)); };
}

/** Form tambah/edit karyawan dalam modal. k = null untuk tambah. */
function formKaryawan(k) {
  const opt = (daftar, pilih) => daftar.map(o => '<option' + (o === pilih ? ' selected' : '') + '>' + esc(o) + '</option>').join('');
  bukaModal('<h3>' + (k ? 'Edit ' + esc(k.id) : 'Tambah Karyawan') + '</h3>' +
    '<label>Nama<input id="f-nama" value="' + esc(k ? k.nama : '') + '"></label>' +
    '<label>Jabatan / divisi absen (contoh: PERSIAPAN atau KOORDINATOR PERSIAPAN). Menentukan jam jendela absen.<input id="f-jab" list="dl-divisi" value="' + esc(k ? k.jabatan : '') + '"></label>' +
    '<datalist id="dl-divisi">' + DAFTAR_DIVISI_NAMA.map(d => '<option value="' + esc(d) + '">').join('') + '</datalist>' +
    '<label>Role (MONITOR = Ketua SPPG: hanya memantau, tidak absen)<select id="f-role">' + opt(['KARYAWAN', 'ADMIN', 'MONITOR'], k ? k.role : 'KARYAWAN') + '</select></label>' +
    '<label>Boleh memantau laporan (ASLAP / Head Chef)<select id="f-mon">' + opt(['TIDAK', 'YA'], k ? k.monitoring : 'TIDAK') + '</select></label>' +
    '<label>Email (untuk kode login &amp; lupa password; hanya admin yang dapat mengubah)<input id="f-email" type="email" autocomplete="off" value="' + esc(k ? k.email : '') + '"></label>' +
    '<label>No. HP (opsional)<input id="f-hp" inputmode="tel" value="' + esc(k ? k.noHP : '') + '"></label>' +
    (k ? '<label>Status<select id="f-status">' + opt(['AKTIF', 'NONAKTIF'], k.status) + '</select></label>' : '') +
    '<div class="baris"><button class="btn" data-tutup="1">Batal</button><button class="btn utama" id="f-simpan">Simpan</button></div>');
  $('#f-simpan').onclick = ev => sibuk(ev.target, async () => {
    const d = { nama: $('#f-nama').value, jabatan: $('#f-jab').value, role: $('#f-role').value, monitoring: $('#f-mon').value, noHP: $('#f-hp').value, email: $('#f-email').value };
    if (k) {
      d.id = k.id; d.status = $('#f-status').value;
      await panggil('adminKaryawanEdit', d);
      tutupModal(); toast('Data tersimpan.'); bukaMenuAdmin('karyawan');
    } else {
      const h = await panggil('adminKaryawanTambah', d);
      tampilkanPassword('Karyawan ditambahkan', [h]); bukaMenuAdmin('karyawan');
    }
  });
}

/** Form penugasan divisi untuk satu karyawan (satu user boleh banyak divisi). */
function formPenugasan(k) {
  const opsiDivisi = DIVISI_FORM.map(d => '<option>' + esc(d) + '</option>').join('');
  const baris = (div, peran) => '<div class="baris" data-tugas style="align-items:center"><select data-f="divisi">' +
    DIVISI_FORM.map(d => '<option' + (d === div ? ' selected' : '') + '>' + esc(d) + '</option>').join('') + '</select>' +
    '<select data-f="peran">' + ['ANGGOTA', 'KOORDINATOR'].map(p => '<option' + (p === peran ? ' selected' : '') + '>' + p + '</option>').join('') + '</select>' +
    '<button class="btn kecil bahaya" style="flex:none" data-hapus-tugas>✕</button></div>';
  bukaModal('<h3>Penugasan laporan — ' + esc(k.nama) + '</h3>' +
    '<p class="redup">Menentukan laporan yang wajib diisi (dan harus Lengkap sebelum absen pulang). Koordinator juga mengisi Catatan/Saran.</p>' +
    '<div id="t-isi">' + DAFTAR_PENUGASAN.filter(p => p.id === k.id).map(p => baris(p.divisi, p.peran)).join('') + '</div>' +
    '<button class="btn kecil" id="t-tambah" style="margin-top:10px">+ Tambah divisi</button>' +
    '<div class="baris"><button class="btn" data-tutup="1">Batal</button><button class="btn utama" id="t-simpan">Simpan</button></div>');
  $('#t-tambah').onclick = () => $('#t-isi').insertAdjacentHTML('beforeend', baris(DIVISI_FORM[0], 'ANGGOTA'));
  $('#modal-isi').onclick = e => { const b = e.target.closest('[data-hapus-tugas]'); if (b) b.closest('[data-tugas]').remove(); };
  $('#t-simpan').onclick = ev => sibuk(ev.target, async () => {
    const daftar = Array.from(document.querySelectorAll('#t-isi [data-tugas]')).map(r => ({ divisi: r.querySelector('[data-f=divisi]').value, peran: r.querySelector('[data-f=peran]').value }));
    await panggil('adminPenugasanSimpan', { id: k.id, daftar: daftar });
    $('#modal-isi').onclick = null;
    tutupModal(); toast('Penugasan tersimpan.'); bukaMenuAdmin('karyawan');
  });
}

RA.karyawan = async el => {
  const [r, dv, pn] = await Promise.all([panggil('adminKaryawanDaftar'), panggil('adminDivisiDaftar'), panggil('adminPenugasanDaftar')]);
  DAFTAR_KARYAWAN = r.daftar; DAFTAR_DIVISI_NAMA = dv.daftar.map(d => d.divisi);
  DAFTAR_PENUGASAN = pn.daftar; DIVISI_FORM = pn.divisiForm;
  el.innerHTML = '<div class="filter"><input id="k-cari" placeholder="Cari nama / ID / jabatan">' +
    '<button class="btn utama" id="k-tambah">+ Tambah</button><button class="btn" id="k-banyak">Tambah Banyak</button></div><div id="k-tabel"></div>';
  const gambar = () => {
    const q = $('#k-cari').value.toLowerCase();
    const tugas = k => k.role !== 'KARYAWAN' ? '-' :
      (DAFTAR_PENUGASAN.filter(p => p.id === k.id).map(p => esc(p.divisi) + (p.peran === 'KOORDINATOR' ? ' (KOORD.)' : '')).join(', ') || '<span class="redup">belum ada</span>') +
      ' <button class="btn kecil" data-tugas="' + esc(k.id) + '">Atur</button>';
    $('#k-tabel').innerHTML = tabel(['ID', 'Nama', 'Jabatan', 'Role', 'Penugasan laporan', 'Pantau', 'Status', 'Email', ''],
      DAFTAR_KARYAWAN.filter(k => (k.id + ' ' + k.nama + ' ' + k.jabatan).toLowerCase().includes(q)).map(k => [
        k.id, k.nama, k.jabatan, k.role, { h: tugas(k) }, k.role === 'MONITOR' || k.monitoring === 'YA' ? 'YA' : '-',
        { h: badge(k.status, k.status === 'AKTIF' ? 'ok' : 'bad') },
        k.email || { h: '<span class="redup">belum diisi</span>' },
        { h: '<button class="btn kecil" data-edit="' + esc(k.id) + '">Edit</button> <button class="btn kecil bahaya" data-reset="' + esc(k.id) + '">Reset</button>' }
      ]));
  };
  gambar();
  $('#k-cari').oninput = gambar;
  $('#k-tambah').onclick = () => formKaryawan(null);
  $('#k-banyak').onclick = () => {
    bukaModal('<h3>Tambah Banyak</h3><p class="redup">Satu baris satu orang, format: <b>Nama, Jabatan, Email</b> (maks 100; email wajib dan tidak boleh sama). Penugasan laporan diatur setelahnya.</p>' +
      '<textarea id="b-teks" rows="8" placeholder="Siti Aminah, PERSIAPAN, siti@gmail.com&#10;Budi Santoso, PENGOLAHAN, budi@gmail.com"></textarea>' +
      '<div class="baris"><button class="btn" data-tutup="1">Batal</button><button class="btn utama" id="b-simpan">Buat Akun</button></div>');
    $('#b-simpan').onclick = ev => sibuk(ev.target, async () => {
      const daftar = $('#b-teks').value.split('\n').map(s => s.trim()).filter(Boolean).map(s => {
        const p = s.split(',').map(x => x.trim());
        if (p.length < 3 || !p[0] || !p[1]) throw new Error('Format salah (harus Nama, Jabatan, Email): ' + s);
        return { nama: p[0], jabatan: p.slice(1, -1).join(' ').trim(), email: p[p.length - 1] };
      });
      const h = await panggil('adminKaryawanTambahBanyak', { daftar: daftar });
      tampilkanPassword(h.hasil.length + ' akun dibuat', h.hasil); bukaMenuAdmin('karyawan');
    });
  };
  el.onclick = e => {
    const be = e.target.closest('[data-edit]'), br = e.target.closest('[data-reset]'), bt = e.target.closest('[data-tugas]');
    if (be) formKaryawan(DAFTAR_KARYAWAN.find(k => k.id === be.dataset.edit));
    if (bt) formPenugasan(DAFTAR_KARYAWAN.find(k => k.id === bt.dataset.tugas));
    if (br && confirm('Reset password ' + br.dataset.reset + '? Password lama tidak berlaku lagi.')) {
      sibuk(br, async () => { tampilkanPassword('Password direset', [await panggil('adminKaryawanReset', { id: br.dataset.reset })]); });
    }
  };
};

// ---------- Divisi (jendela jam absen) ----------

RA.divisi = async el => {
  const r = await panggil('adminDivisiDaftar');
  const baris = d => '<tr><td><input data-f="divisi" value="' + esc(d.divisi) + '"></td>' +
    '<td><input data-f="buka" value="' + esc(d.buka) + '" placeholder="HH:mm / FLEKSIBEL"></td>' +
    '<td><input data-f="jamMasuk" value="' + esc(d.jamMasuk) + '" placeholder="HH:mm / FLEKSIBEL"></td>' +
    '<td><input data-f="lamaJam" type="number" min="1" max="24" value="' + esc(d.lamaJam) + '"></td>' +
    '<td><input data-f="alias" value="' + esc(d.alias) + '" placeholder="pisahkan dengan koma"></td>' +
    '<td><button class="btn kecil bahaya" data-hapus>Hapus</button></td></tr>';
  el.innerHTML = '<div class="kartu"><strong>Cara mengisi</strong>' +
    '<ul style="margin:8px 0 0;padding-left:20px;line-height:1.7">' +
    '<li><b>Buka</b>: jam paling awal karyawan boleh absen masuk. Contoh: 09:00.</li>' +
    '<li><b>Jam Masuk</b>: batas datang tepat waktu. Absen sebelum jam ini berstatus <b>HADIR</b>; absen sesudahnya masih diterima tetapi berstatus <b>TERLAMBAT</b>. Contoh: 10:00.</li>' +
    '<li><b>Lama (jam)</b>: berapa jam absen masuk tetap dibuka sejak jam Buka. Sesudah itu absen <b>ditolak</b>. Contoh: Buka 09:00 dan Lama 12 berarti absen bisa sampai 21:00. Kalau dikosongkan, dipakai angka umum di menu Pengaturan.</li>' +
    '<li><b>Alias</b>: nama lain jabatan yang memakai jam divisi ini (pisahkan dengan koma).</li></ul>' +
    '<p class="redup kecil-teks" style="margin:10px 0 0"><b>Contoh:</b> Buka 09:00, Jam Masuk 10:00, Lama 12. Absen 09:30 = HADIR. Absen 15:00 = TERLAMBAT. Absen 22:00 = ditolak.<br>' +
    '<b>Jam bebas:</b> isi Buka dan Jam Masuk dengan kata <b>FLEKSIBEL</b>. Karyawan boleh absen kapan saja dan tidak pernah terlambat.<br>' +
    '<b>Belum ditentukan:</b> kosongkan Buka. Absen divisi itu ditolak sampai jamnya diisi.<br>' +
    'Koordinator otomatis memakai jam divisinya.</p></div>' +
    '<div class="gulung"><table><thead><tr><th>Divisi</th><th>Buka</th><th>Jam Masuk</th><th>Lama (jam)</th><th>Alias</th><th></th></tr></thead><tbody id="d-isi">' + r.daftar.map(baris).join('') + '</tbody></table></div>' +
    '<div class="baris"><button class="btn" id="d-tambah">+ Tambah Divisi</button><button class="btn utama" id="d-simpan">Simpan</button></div>';
  $('#d-tambah').onclick = () => $('#d-isi').insertAdjacentHTML('beforeend', baris({ divisi: '', buka: '', jamMasuk: '', lamaJam: '', alias: '' }));
  el.onclick = e => { const b = e.target.closest('[data-hapus]'); if (b) b.closest('tr').remove(); };
  $('#d-simpan').onclick = ev => sibuk(ev.target, async () => {
    const daftar = Array.from(document.querySelectorAll('#d-isi tr')).map(tr => {
      const o = {}; tr.querySelectorAll('[data-f]').forEach(i => { o[i.dataset.f] = i.value; }); return o;
    });
    toast((await panggil('adminDivisiSimpan', { daftar: daftar })).pesan);
  });
};

// ---------- Data referensi (KPM, ruangan, shift) ----------

RA.referensi = async el => {
  const def = [
    ['KPM', 'Daftar KPM', 'Nama penerima manfaat untuk foto pengiriman dan berita acara (Distribusi). Semua KPM di daftar wajib difoto.'],
    ['RUANGAN', 'Daftar ruangan', 'Ruangan/bagian untuk checklist kebersihan.'],
    ['SHIFT', 'Daftar shift', 'Pilihan shift saat absen masuk. Kosongkan jika tidak memakai shift.']
  ];
  const hasil = await Promise.all(def.map(d => panggil('adminRefDaftar', { nama: d[0] })));
  el.innerHTML = '<p class="redup">Satu nama per baris. Jangan mengganti nama KPM/ruangan setelah ada laporan, karena isian laporan memakai nama tersebut.</p>' +
    def.map((d, i) => '<div class="kartu"><h2>' + esc(d[1]) + '</h2><p class="redup kecil-teks">' + esc(d[2]) + '</p>' +
      '<textarea rows="8" data-ref="' + d[0] + '">' + esc(hasil[i].daftar.join('\n')) + '</textarea>' +
      '<button class="btn utama blok" data-simpan-ref="' + d[0] + '">Simpan ' + esc(d[1]) + '</button></div>').join('');
  el.onclick = e => {
    const b = e.target.closest('[data-simpan-ref]');
    if (!b) return;
    sibuk(b, async () => {
      const nama = b.dataset.simpanRef, isi = el.querySelector('[data-ref=' + nama + ']').value.split('\n').map(s => s.trim()).filter(Boolean);
      toast((await panggil('adminRefSimpan', { nama: nama, daftar: isi })).pesan);
    });
  };
};

// ---------- Hari libur ----------

RA.libur = async el => {
  const r = await panggil('adminLiburDaftar');
  el.innerHTML = '<div class="filter"><input type="date" id="l-tgl"><input id="l-ket" placeholder="Keterangan (mis. Hari Natal)"><button class="btn utama" id="l-tambah">Tambah</button></div>' +
    tabel(['Tanggal', 'Keterangan', ''], r.daftar.map(x => [x.tanggal, x.keterangan, { h: '<button class="btn kecil bahaya" data-hapus-libur="' + esc(x.tanggal) + '">Hapus</button>' }]));
  $('#l-tambah').onclick = ev => sibuk(ev.target, async () => {
    await panggil('adminLiburTambah', { tanggal: $('#l-tgl').value, keterangan: $('#l-ket').value });
    toast('Hari libur ditambahkan.'); bukaMenuAdmin('libur');
  });
  el.onclick = e => {
    const b = e.target.closest('[data-hapus-libur]');
    if (b && confirm('Hapus tanggal libur ' + b.dataset.hapusLibur + '?')) sibuk(b, async () => { await panggil('adminLiburHapus', { tanggal: b.dataset.hapusLibur }); bukaMenuAdmin('libur'); });
  };
};

// ---------- Pengaturan ----------

RA.pengaturan = async el => {
  const r = await panggil('adminPengaturanBaca');
  const grup = {};
  r.daftar.forEach(d => { (grup[d.grup] = grup[d.grup] || []).push(d); });
  const hari = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const input = d => {
    const id = 'p-' + d.k, v = esc(d.nilai);
    if (d.tipe === 'yatidak') return '<select id="' + id + '">' + ['YA', 'TIDAK'].map(o => '<option' + (o === d.nilai ? ' selected' : '') + '>' + o + '</option>').join('') + '</select>';
    if (d.tipe === 'pilihan') return '<select id="' + id + '">' + d.opsi.map(o => '<option' + (o === d.nilai ? ' selected' : '') + '>' + esc(o) + '</option>').join('') + '</select>';
    if (d.tipe === 'hari') return '<select id="' + id + '">' + hari.map((h, i) => '<option value="' + i + '"' + (String(i) === d.nilai ? ' selected' : '') + '>' + h + '</option>').join('') + '</select>';
    if (d.tipe === 'jam') return '<input id="' + id + '" type="time" value="' + v + '">';
    if (d.tipe === 'angka') return '<input id="' + id + '" type="number" step="any" min="' + esc(d.min) + '" max="' + esc(d.max) + '" value="' + v + '">';
    return '<input id="' + id + '" value="' + v + '">';
  };
  el.innerHTML = Object.keys(grup).map(g => '<div class="kartu grup-pengaturan"><h2>' + esc(g) + '</h2><div class="grid-form">' +
    grup[g].map(d => '<label>' + esc(d.k) + input(d) + '<div class="ket">' + esc(d.ket) + '</div></label>').join('') +
    (g === 'Lokasi' ? '<div><button class="btn" id="p-gps" style="margin-top:12px">Pakai lokasi saya sekarang</button></div>' : '') +
    '</div></div>').join('') + '<button class="btn utama" id="p-simpan">Simpan Pengaturan</button>';
  if ($('#p-gps')) $('#p-gps').onclick = ev => sibuk(ev.target, async () => {
    const g = await ambilGPS();
    $('#p-LAT_PUSAT').value = g.lat.toFixed(6); $('#p-LNG_PUSAT').value = g.lng.toFixed(6);
    toast('Koordinat terisi. Periksa lalu tekan Simpan.');
  });
  $('#p-simpan').onclick = ev => sibuk(ev.target, async () => {
    const perubahan = {};
    r.daftar.forEach(d => { const v = $('#p-' + d.k).value; if (v !== d.nilai) perubahan[d.k] = v; });
    if (!Object.keys(perubahan).length) return toast('Tidak ada perubahan.');
    if (!confirm('Simpan ' + Object.keys(perubahan).length + ' perubahan pengaturan?')) return;
    toast((await panggil('adminPengaturanSimpan', { perubahan: perubahan })).pesan);
    bukaMenuAdmin('pengaturan');
  });
};

// ---------- Log ----------

RA.log = async el => {
  const r = await panggil('adminLog');
  el.innerHTML = '<h3 style="margin-top:0">Aktivitas admin (50 terakhir)</h3>' +
    tabel(['Waktu', 'Pengguna', 'Aksi', 'Detail'], r.aktivitas.map(x => [x.waktu, x.pengguna, x.aksi, x.detail])) +
    '<h3>Galat sistem (50 terakhir)</h3>' +
    tabel(['Waktu', 'Fungsi', 'Pesan', 'Pengguna'], r.galat.map(x => [x.waktu, x.fungsi, x.pesan, x.pengguna]));
};

// ---------- Keamanan & Cadangan ----------
RA.keamanan = async (el, filterId) => {
  const r = await panggil('adminKeamanan', { id: filterId || '' });
  const c = r.cadangan;
  const status = c.galat ? badge('Gagal', 'warn') : (c.terakhir ? badge('Berhasil', 'ok') : badge('Belum pernah', 'warn'));
  el.innerHTML =
    '<h3 style="margin-top:0">Cadangan data</h3>' +
    '<p>Cadangan otomatis tiap pukul 02.00, disimpan 14 salinan terakhir di folder Drive <b>SPPG_CADANGAN</b>. Status terakhir: ' + status +
      ' <span class="redup">' + esc(c.terakhir ? 'pada ' + c.terakhir : '') + '</span></p>' +
    (c.galat ? '<p class="galat">Penyebab: ' + esc(c.galat) + '</p>' : '') +
    (c.pemicu ? '' : '<p class="galat">Jadwal otomatis belum dipasang. Jalankan fungsi <b>pasangTrigger</b> sekali dari editor Apps Script.</p>') +
    '<p><button class="btn utama" id="cad-skrg">Cadangkan sekarang</button></p>' +
    tabel(['Nama salinan', 'Waktu', 'Ukuran (KB)', ''], c.daftar.map(x => [x.nama, x.waktu, String(x.kb), { h: '<a href="' + esc(x.url) + '" target="_blank" rel="noopener noreferrer">Buka</a>' }])) +
    '<p class="redup">Cara memulihkan: buka salinan lewat tombol Buka, lalu salin sheet yang diperlukan kembali ke spreadsheet utama. Foto tidak ikut disalin (tetap aman di folder SPPG_FOTO).</p>' +
    '<h3>Akun dan sesi</h3>' +
    '<p class="redup">Sesi berlaku 30 hari. Jika HP hilang atau dipinjam orang lain, tekan <b>Keluarkan</b> agar akun itu keluar dari semua perangkat dan harus login (plus kode email) lagi.</p>' +
    tabel(['ID', 'Nama', 'Email', 'Login terakhir', 'Status', '', ''], r.akun.map(a => [a.id, a.nama, a.email, a.loginTerakhir || '-', a.status,
      { h: '<button class="btn kecil" data-keluarkan="' + esc(a.id) + '">Keluarkan</button>' },
      { h: '<button class="btn kecil" data-lihatlog="' + esc(a.id) + '">Lihat log</button>' }])) +
    '<h3>Catatan login ' + (filterId ? 'akun ' + esc(filterId) : '(100 terakhir)') + (filterId ? ' <button class="btn kecil" id="log-semua">Semua</button>' : '') + '</h3>' +
    tabel(['Waktu', 'ID', 'Peristiwa', 'Detail'], r.log.map(x => [x.waktu, x.id, x.peristiwa, x.detail]));
  $('#cad-skrg').onclick = ev => sibuk(ev.target, async () => { const h = await panggil('adminCadanganSekarang'); toast(h.pesan); RA.keamanan(el, filterId); });
  const semua = $('#log-semua'); if (semua) semua.onclick = () => RA.keamanan(el, '');
  el.querySelectorAll('[data-keluarkan]').forEach(b => b.onclick = () => {
    if (!confirm('Keluarkan ' + b.dataset.keluarkan + ' dari semua perangkat?')) return;
    sibuk(b, async () => { const h = await panggil('adminKeluarkan', { id: b.dataset.keluarkan }); toast(h.pesan); RA.keamanan(el, filterId); });
  });
  el.querySelectorAll('[data-lihatlog]').forEach(b => b.onclick = () => RA.keamanan(el, b.dataset.lihatlog));
};

/** Mengunduh satu PDF arsip (dibuat di browser dari data base64 server). */
async function unduhPdf(id) {
  const r = await panggil('adminCetakFile', { id: id });
  const bin = atob(r.base64), arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([arr], { type: 'application/pdf' }));
  const a = document.createElement('a'); a.href = url; a.download = r.nama; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}


// ---------- Menu Laporan gabungan: filter dulu, baru data ----------

const LAP = { periode: '', tanggal: '', jenis: '', divisi: '', halaman: 1 };
const LAP_DIVISI = ['PEMORSIAN', 'DISTRIBUSI', 'CUCI OMPRENG', 'KEBERSIHAN'];
const LABEL_LAP = { LENGKAP: ['Sudah diisi', 'ok'], DRAFT: ['Draft', 'warn'], BELUM: ['Belum diisi', 'bad'], 'TIDAK HADIR': ['Tidak hadir', 'bad'], 'BELUM ABSEN': ['Belum absen', 'warn'] };

/** Tampilan menu Laporan: data TIDAK dimuat sampai admin menekan Tampilkan. */
RA.laporan = (el) => {
  const bulanIni = hariIniWIB().slice(0, 7);
  const tglNilai = LAP.periode === 'BULANAN' ? (LAP.tanggal.length === 7 ? LAP.tanggal : bulanIni) : (LAP.tanggal.length === 10 ? LAP.tanggal : hariIniWIB());
  const opsi = (daftar, pilih, kosong) => '<option value="">' + kosong + '</option>' + daftar.map(x => '<option value="' + esc(x[0]) + '"' + (x[0] === pilih ? ' selected' : '') + '>' + esc(x[1]) + '</option>').join('');
  el.innerHTML =
    '<div class="filter">' +
    '<label>1. Periode<select id="lp-periode">' + opsi([['HARIAN', 'Harian'], ['MINGGUAN', 'Mingguan'], ['BULANAN', 'Bulanan']], LAP.periode, 'Pilih periode...') + '</select></label>' +
    '<label>2. ' + (LAP.periode === 'BULANAN' ? 'Bulan' : LAP.periode === 'MINGGUAN' ? 'Tanggal (di minggu itu)' : 'Tanggal') + '<input id="lp-tgl" type="' + (LAP.periode === 'BULANAN' ? 'month' : 'date') + '" value="' + esc(tglNilai) + '"' + (LAP.periode ? '' : ' disabled') + '></label>' +
    '<label>3. Jenis laporan<select id="lp-jenis">' + opsi([['ABSENSI', 'Absensi'], ['KERJA', 'Laporan kerja divisi']], LAP.jenis, 'Pilih jenis...') + '</select></label>' +
    '<label>4. Divisi<select id="lp-divisi"' + (LAP.jenis ? '' : ' disabled') + '>' +
      (LAP.jenis === 'ABSENSI' ? '<option value="">Semua Divisi</option>' : opsi(LAP_DIVISI.map(d => [d, d]), LAP.divisi, 'Pilih divisi...')) + '</select></label>' +
    '<button class="btn utama" id="lp-tampil">Tampilkan</button></div>' +
    '<div id="lp-hasil"><p class="redup">Pilih periode, tanggal, jenis laporan, dan divisi, lalu tekan <b>Tampilkan</b>. Data baru dimuat setelah itu, supaya halaman ringan.</p></div>';
  $('#lp-periode').onchange = e => { LAP.periode = e.target.value; LAP.tanggal = ''; RA.laporan(el); };
  $('#lp-jenis').onchange = e => { LAP.jenis = e.target.value; LAP.divisi = ''; LAP.tanggal = $('#lp-tgl').value; RA.laporan(el); };
  $('#lp-divisi').onchange = e => { LAP.divisi = e.target.value; };
  $('#lp-tgl').onchange = e => { LAP.tanggal = e.target.value; };
  $('#lp-tampil').onclick = ev => {
    LAP.tanggal = $('#lp-tgl').value; LAP.divisi = LAP.jenis === 'KERJA' ? $('#lp-divisi').value : ''; LAP.halaman = 1;
    if (!LAP.periode || !LAP.jenis || !LAP.tanggal || (LAP.jenis === 'KERJA' && !LAP.divisi)) { toast('Lengkapi dulu pilihan 1 sampai 4.', true); return; }
    sibuk(ev.target, () => muatLaporan(el));
  };
};

/** Memuat dan menampilkan data sesuai pilihan filter. */
async function muatLaporan(el) {
  const r = await panggil('adminLaporanData', { periode: LAP.periode, tanggal: LAP.tanggal, jenis: LAP.jenis, divisi: LAP.divisi, halaman: LAP.halaman });
  const kotak = $('#lp-hasil');
  const lbl = s => { const x = LABEL_LAP[s]; return x ? badge(x[0], x[1]) : badge(s, 'warn'); };
  const stat = (a, b) => '<div class="stat"><div class="angka">' + esc(a) + '</div><div class="redup">' + esc(b) + '</div></div>';
  const s = r.ringkasan;
  let ringkas, kepala, isi;
  if (r.mode === 'REKAP') {
    ringkas = stat(s.karyawan, 'Karyawan') + stat(s.hadir, 'Total hadir') + stat(s.terlambat, 'Terlambat') + stat(s.lupaPulang, 'Lupa pulang');
    kepala = ['ID', 'Nama', 'Jabatan', 'Hadir', 'Terlambat', 'Lupa pulang', 'Laporan Lengkap'];
    isi = r.baris.map(x => [x.id, x.nama, x.jabatan, x.hadir, x.diLuarJam, x.lupaPulang, x.laporan]);
  } else if (r.mode === 'ABSENSI') {
    ringkas = stat(s.hadir, 'Hadir') + stat(s.terlambat, 'Terlambat') + stat(s.lupaPulang, 'Lupa pulang') + stat(s.tidakHadir, 'Tidak hadir') + stat(s.belumAbsen, 'Belum absen (hari ini)');
    kepala = ['Tanggal', 'ID', 'Nama', 'Divisi', 'Shift', 'Masuk', 'Pulang', 'Foto'];
    isi = r.baris.map(x => x.status !== 'ADA' ? [x.tanggal, x.id, x.nama, x.divisi, '-', { h: lbl(x.status) }, '-', '-'] : [
      x.tanggal, x.id, x.nama, x.divisi, x.shift,
      { h: esc(jamSaja(x.jamMasuk)) + ' ' + badgeStatus(x.statusMasuk) },
      { h: x.statusPulang ? esc(jamSaja(x.jamPulang)) + ' ' + badgeStatus(x.statusPulang) : '-' },
      { h: tombolFoto(x.fotoMasuk, 'adminFoto', 'Masuk') + ' ' + tombolFoto(x.fotoPulang, 'adminFoto', 'Pulang') }]);
  } else {
    ringkas = stat(s.wajib, 'Laporan wajib') + stat(s.lengkap, 'Sudah diisi') + stat(s.draft, 'Draft') + stat(s.belum, 'Belum diisi');
    kepala = ['Tanggal', 'Shift', 'Laporan', 'Pelapor', 'Status', ''];
    isi = r.baris.map(x => [x.tanggal, x.shift, x.judul, x.nama || '-', { h: lbl(x.status) },
      x.laporanID ? { h: '<button class="btn kecil" data-detail="' + esc(x.laporanID) + '">Lihat</button>' } : '']);
  }
  kotak.innerHTML =
    '<p class="redup"><b>' + esc(r.label) + '</b> · ' + (r.jenis === 'ABSENSI' ? 'Absensi, Semua Divisi' : 'Laporan kerja ' + esc(r.divisi)) + ' · ' + r.total + ' data</p>' +
    '<div class="grid-stat">' + ringkas + '</div>' +
    (r.total ? tabel(kepala, isi) : '<p class="redup">Tidak ada data untuk pilihan ini.</p>') +
    (r.mode === 'REKAP' ? '<p><button class="btn" id="lp-csv">Unduh CSV</button></p>' : '') +
    (r.jumlahHalaman > 1 ? '<div class="baris"><button class="btn kecil" id="lp-sebelum"' + (r.halaman <= 1 ? ' disabled' : '') + '>Sebelumnya</button> <span class="redup">Halaman ' + r.halaman + ' dari ' + r.jumlahHalaman + '</span> <button class="btn kecil" id="lp-berikut"' + (r.halaman >= r.jumlahHalaman ? ' disabled' : '') + '>Berikutnya</button></div>' : '') +
    (r.minggu ? '<div id="lp-cetak"></div>' : '');
  const pindah = n => { LAP.halaman = n; muatLaporan(el).catch(e => toast(e.message, true)); };
  const sb = $('#lp-sebelum'), bk = $('#lp-berikut');
  if (sb) sb.onclick = () => pindah(r.halaman - 1);
  if (bk) bk.onclick = () => pindah(r.halaman + 1);
  kotak.onclick = e => { const b = e.target.closest('[data-detail]'); if (b) bukaDetailLaporan(b.dataset.detail); };
  if (r.mode === 'REKAP') $('#lp-csv').onclick = () => {
    const q = v => '"' + String(v).replace(/"/g, '""') + '"';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + [kepala].concat(isi).map(b => b.map(q).join(',')).join('\n')], { type: 'text/csv' }));
    a.download = 'rekap_' + r.label + '.csv'; a.click();
  };
  if (r.minggu) kotakCetak($('#lp-cetak'), r.jenis === 'ABSENSI' ? 'ABSENSI' : 'LAP:' + r.divisi, r.minggu.awal);
}

/** Kotak "Dokumen untuk dicetak" di bawah tabel (hanya periode Mingguan). */
async function kotakCetak(box, kat, awal) {
  const r = await panggil('adminCetakDaftar', { kategori: kat });
  const m = r.minggu.find(x => x.awal === awal);
  if (!m) { box.innerHTML = '<h3>Dokumen untuk dicetak</h3><p class="redup">Dokumen hanya tersedia untuk 8 minggu terakhir.</p>'; return; }
  const jadi = m.bagian.length, buka = m.status === 'BUKA' && m.baris > 0;
  const info = m.status === 'BELUM' ? 'Belum dibuka. Bisa dibuat mulai ' + m.buka.slice(0, 16) + '.' : m.status === 'TUTUP' ? 'Waktu membuat dokumen sudah ditutup (' + m.tutup.slice(0, 16) + ').' : 'Bisa dibuat sampai ' + m.tutup.slice(0, 16) + '.';
  box.innerHTML = '<h3>Dokumen untuk dicetak</h3><p class="redup">' + esc(info) + ' ' + (m.total ? (jadi >= m.total ? 'Dokumen sudah dibuat.' : jadi + ' dari ' + m.total + ' dokumen sudah dibuat.') : 'Belum ada data.') + '</p>' +
    '<p>' + (buka ? '<button class="btn utama" id="dk-buat">' + (jadi >= m.total ? 'Buat Ulang' : (jadi ? 'Lanjutkan' : 'Buat Dokumen')) + '</button> ' : '') +
    m.bagian.map(b => '<button class="btn" data-unduh="' + esc(b.id) + '">Unduh Dokumen ' + (m.total > 1 ? b.bagian : '') + '</button>').join(' ') + ' <span class="redup" id="dk-prog"></span></p>';
  box.querySelectorAll('[data-unduh]').forEach(b => b.onclick = () => sibuk(b, () => unduhPdf(b.dataset.unduh)));
  const bt = $('#dk-buat');
  if (bt) bt.onclick = () => {
    const ulang = /Ulang/.test(bt.textContent);
    if (ulang && !confirm('Buat ulang semua dokumen minggu ini? Dokumen lama dipindah ke tempat sampah Drive.')) return;
    sibuk(bt, async () => {
      let bagian = 1, total = 1;
      while (bagian <= total) {
        $('#dk-prog').textContent = 'Membuat dokumen ' + bagian + (total > 1 ? ' dari ' + total : '') + '...';
        const h = await panggil('adminCetakBuat', { kategori: kat, minggu: awal, bagian: bagian, ulang: ulang });
        total = h.total; bagian++;
      }
      toast('Dokumen selesai dibuat. Silakan tekan Unduh Dokumen.'); kotakCetak(box, kat, awal);
    });
  };
}
