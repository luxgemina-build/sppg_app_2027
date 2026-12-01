/**
 * admin.js — Dashboard admin dengan SIDEBAR + daftar laporan bersama.
 * Setiap menu = satu fungsi RA.<nama>(el). Untuk menambah menu: tambah
 * baris di MENU_ADMIN dan fungsi RA.<nama>. Semua data server di-escape dengan esc().
 */

const MENU_ADMIN = [
  ['ringkasan', 'Ringkasan'], ['absensi', 'Absensi'], ['laporan', 'Laporan Divisi'], ['rekap', 'Rekap Bulanan'],
  ['karyawan', 'Karyawan'], ['divisi', 'Divisi & Jam'], ['libur', 'Hari Libur'], ['pengaturan', 'Pengaturan'], ['log', 'Log']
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

/** Tombol lihat foto (foto dimuat hanya saat diklik agar halaman ringan). */
function tombolFoto(id, api, label) {
  return id ? '<button class="btn kecil" data-foto="' + esc(id) + '" data-api="' + esc(api) + '">' + esc(label) + '</button>' : '';
}

/** Menampilkan satu foto dalam modal. */
async function lihatFoto(api, id) {
  bukaModal('<p class="redup">Memuat foto…</p>');
  try {
    const f = await panggil(api, { id: id });
    bukaModal('<img class="foto-besar" src="' + f.dataUrl + '" alt="Foto"><div class="baris"><button class="btn" onclick="tutupModal()">Tutup</button></div>');
  } catch (e) { tutupModal(); toast(e.message, true); }
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-foto]');
  if (b) lihatFoto(b.dataset.api, b.dataset.foto);
});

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
  el.innerHTML = '<p class="redup">Memuat…</p>';
  try { await RA[kunci](el); } catch (e) { el.innerHTML = '<p class="galat">' + esc(e.message) + '</p>'; }
}

// ---------- Ringkasan ----------

RA.ringkasan = async el => {
  const r = await panggil('adminRingkasan');
  const k = (a, b) => '<div class="stat"><div class="angka">' + esc(a) + '</div><div class="redup">' + esc(b) + '</div></div>';
  el.innerHTML = '<p class="redup">Data hari ini (' + esc(r.tanggal) + ')' + (r.hariKerja ? '' : ' · bukan hari kerja') + '</p><div class="grid-stat">' +
    k(r.karyawanAktif, 'Karyawan aktif') + k(r.hadir, 'Sudah absen masuk') + k(r.masihDiTempat, 'Belum pulang') +
    k(r.belumAbsen, 'Belum absen') + k(r.laporanMasuk, 'Laporan masuk') + k(r.belumLapor, 'Belum lapor') + '</div>';
};

// ---------- Absensi ----------

RA.absensi = async (el, tgl) => {
  tgl = tgl || hariIniWIB();
  const r = await panggil('adminAbsensi', { tanggal: tgl });
  el.innerHTML = '<div class="filter"><input type="date" value="' + esc(r.tanggal) + '"></div>' +
    tabel(['ID', 'Nama', 'Divisi', 'Masuk', 'Pulang', 'Jarak', 'Foto'], r.baris.map(x => [
      x.id, x.nama, x.divisi,
      { h: esc(jamSaja(x.jamMasuk)) + ' ' + badgeStatus(x.statusMasuk) },
      { h: x.statusPulang ? esc(jamSaja(x.jamPulang)) + ' ' + badgeStatus(x.statusPulang) : '-' },
      (x.jarakMasuk || '-') + ' m',
      { h: tombolFoto(x.fotoMasuk, 'adminFoto', 'Masuk') + ' ' + tombolFoto(x.fotoPulang, 'adminFoto', 'Pulang') }
    ]));
  el.querySelector('input[type=date]').onchange = e => RA.absensi(el, e.target.value);
};

// ---------- Laporan divisi (dipakai juga oleh tab Tim koordinator) ----------

/** Menampilkan daftar laporan satu tanggal + daftar yang belum melapor. */
async function renderDaftarLaporan(el, tgl) {
  tgl = tgl || hariIniWIB();
  const r = await panggil('laporanDaftar', { tanggal: tgl });
  el.innerHTML = '<div class="filter"><input type="date" value="' + esc(r.tanggal) + '"></div>' +
    '<div class="kartu"><h3 style="margin-top:0">Belum lapor (' + r.belumLapor.length + ')</h3>' +
    (r.belumLapor.length ? r.belumLapor.map(b => '<span class="chip">' + esc(b.nama) + ' <small>' + esc(b.divisi) + '</small></span>').join('') : '<p class="redup">Tidak ada.</p>') + '</div>' +
    '<h3>Laporan masuk (' + r.laporan.length + ')</h3>' +
    (r.laporan.length ? r.laporan.map(l =>
      '<div class="kartu"><div class="baris-spasi"><strong>' + esc(l.nama) + '</strong>' + badge(l.divisi) + '</div>' +
      '<div class="redup kecil-teks">' + esc(l.waktu) + '</div>' +
      '<p class="teks-laporan">' + (esc(l.teks) || '<i class="redup">(tanpa teks)</i>') + '</p>' +
      l.fotos.map((id, i) => tombolFoto(id, 'laporanFoto', 'Foto ' + (i + 1))).join(' ') + '</div>').join('') : '<p class="redup">Belum ada laporan.</p>');
  el.querySelector('input[type=date]').onchange = e => renderDaftarLaporan(el, e.target.value);
}
RA.laporan = el => renderDaftarLaporan(el);

// ---------- Rekap ----------

RA.rekap = async (el, bulan) => {
  bulan = bulan || hariIniWIB().slice(0, 7);
  const r = await panggil('adminRekap', { bulan: bulan });
  el.innerHTML = '<div class="filter"><input type="month" value="' + esc(r.bulan) + '"><button class="btn" id="r-csv">Unduh CSV</button></div>' +
    tabel(['ID', 'Nama', 'Jabatan', 'Hadir', 'Di luar jam', 'Lupa pulang', 'Laporan'],
      r.daftar.map(x => [x.id, x.nama, x.jabatan, x.hadir, x.diLuarJam, x.lupaPulang, x.laporan]));
  el.querySelector('input[type=month]').onchange = e => { if (e.target.value) RA.rekap(el, e.target.value); };
  $('#r-csv').onclick = () => {
    const q = v => '"' + String(v).replace(/"/g, '""') + '"';
    const baris = [['ID', 'Nama', 'Jabatan', 'Hadir', 'Di luar jam', 'Lupa pulang', 'Laporan']].concat(r.daftar.map(x => [x.id, x.nama, x.jabatan, x.hadir, x.diLuarJam, x.lupaPulang, x.laporan]));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + baris.map(b => b.map(q).join(',')).join('\n')], { type: 'text/csv' }));
    a.download = 'rekap_' + r.bulan + '.csv'; a.click();
  };
};

// ---------- Karyawan ----------

let DAFTAR_KARYAWAN = [];
let DAFTAR_DIVISI_NAMA = [];

/** Menampilkan password baru satu kali (tambah/reset). */
function tampilkanPassword(judul, baris) {
  const teks = baris.map(b => b.id + ' | ' + b.nama + ' | ' + b.password).join('\n');
  bukaModal('<h3>' + esc(judul) + '</h3><p class="peringatan">Password hanya ditampilkan SEKARANG. Catat atau salin, lalu berikan kepada karyawan.</p>' +
    tabel(['ID', 'Nama', 'Password'], baris.map(b => [b.id, b.nama, b.password])) +
    '<div class="baris"><button class="btn" id="m-salin">Salin</button><button class="btn utama" onclick="tutupModal()">Selesai</button></div>');
  $('#m-salin').onclick = () => { navigator.clipboard.writeText(teks).then(() => toast('Tersalin.'), () => toast('Gagal menyalin.', true)); };
}

/** Form tambah/edit karyawan dalam modal. k = null untuk tambah. */
function formKaryawan(k) {
  const opt = (daftar, pilih) => daftar.map(o => '<option' + (o === pilih ? ' selected' : '') + '>' + esc(o) + '</option>').join('');
  bukaModal('<h3>' + (k ? 'Edit ' + esc(k.id) : 'Tambah Karyawan') + '</h3>' +
    '<label>Nama<input id="f-nama" value="' + esc(k ? k.nama : '') + '"></label>' +
    '<label>Jabatan / Divisi (contoh: PERSIAPAN atau KOORDINATOR PERSIAPAN)<input id="f-jab" list="dl-divisi" value="' + esc(k ? k.jabatan : '') + '"></label>' +
    '<datalist id="dl-divisi">' + DAFTAR_DIVISI_NAMA.map(d => '<option value="' + esc(d) + '">').join('') + '</datalist>' +
    '<label>Role<select id="f-role">' + opt(['KARYAWAN', 'ADMIN'], k ? k.role : 'KARYAWAN') + '</select></label>' +
    '<label>Akses laporan divisi<select id="f-akses">' + opt(['TIDAK', 'ANGGOTA', 'KOORDINATOR'], k ? k.aksesLaporan : 'TIDAK') + '</select></label>' +
    '<label>No. HP (opsional)<input id="f-hp" inputmode="tel" value="' + esc(k ? k.noHP : '') + '"></label>' +
    (k ? '<label>Status<select id="f-status">' + opt(['AKTIF', 'NONAKTIF'], k.status) + '</select></label>' : '') +
    '<div class="baris"><button class="btn" onclick="tutupModal()">Batal</button><button class="btn utama" id="f-simpan">Simpan</button></div>');
  $('#f-simpan').onclick = ev => sibuk(ev.target, async () => {
    const d = { nama: $('#f-nama').value, jabatan: $('#f-jab').value, role: $('#f-role').value, aksesLaporan: $('#f-akses').value, noHP: $('#f-hp').value };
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

RA.karyawan = async el => {
  const [r, dv] = await Promise.all([panggil('adminKaryawanDaftar'), panggil('adminDivisiDaftar')]);
  DAFTAR_KARYAWAN = r.daftar;
  DAFTAR_DIVISI_NAMA = dv.daftar.map(d => d.divisi);
  el.innerHTML = '<div class="filter"><input id="k-cari" placeholder="Cari nama / ID / jabatan">' +
    '<button class="btn utama" id="k-tambah">+ Tambah</button><button class="btn" id="k-banyak">Tambah Banyak</button></div><div id="k-tabel"></div>';
  const gambar = () => {
    const q = $('#k-cari').value.toLowerCase();
    const akses = k => k.role === 'ADMIN' ? '-' :
      '<select data-akses="' + esc(k.id) + '">' + ['TIDAK', 'ANGGOTA', 'KOORDINATOR'].map(o => '<option' + (o === k.aksesLaporan ? ' selected' : '') + '>' + o + '</option>').join('') + '</select>';
    $('#k-tabel').innerHTML = tabel(['ID', 'Nama', 'Jabatan', 'Role', 'Akses laporan', 'Status', ''],
      DAFTAR_KARYAWAN.filter(k => (k.id + ' ' + k.nama + ' ' + k.jabatan).toLowerCase().includes(q)).map(k => [
        k.id, k.nama, k.jabatan, k.role, { h: akses(k) }, { h: badge(k.status, k.status === 'AKTIF' ? 'ok' : 'bad') },
        { h: '<button class="btn kecil" data-edit="' + esc(k.id) + '">Edit</button> <button class="btn kecil bahaya" data-reset="' + esc(k.id) + '">Reset</button>' }
      ]));
  };
  gambar();
  $('#k-cari').oninput = gambar;
  $('#k-tambah').onclick = () => formKaryawan(null);
  $('#k-banyak').onclick = () => {
    bukaModal('<h3>Tambah Banyak</h3><p class="redup">Satu baris satu orang, format: <b>Nama, Jabatan</b> (maks 100).</p>' +
      '<textarea id="b-teks" rows="8" placeholder="Siti Aminah, PERSIAPAN&#10;Budi Santoso, PENGOLAHAN"></textarea>' +
      '<div class="baris"><button class="btn" onclick="tutupModal()">Batal</button><button class="btn utama" id="b-simpan">Buat Akun</button></div>');
    $('#b-simpan').onclick = ev => sibuk(ev.target, async () => {
      const daftar = $('#b-teks').value.split('\n').map(s => s.trim()).filter(Boolean).map(s => {
        const i = s.lastIndexOf(',');
        if (i < 1) throw new Error('Format salah pada baris: ' + s);
        return { nama: s.slice(0, i).trim(), jabatan: s.slice(i + 1).trim() };
      });
      const h = await panggil('adminKaryawanTambahBanyak', { daftar: daftar });
      tampilkanPassword(h.hasil.length + ' akun dibuat', h.hasil); bukaMenuAdmin('karyawan');
    });
  };
  el.onclick = e => {
    const be = e.target.closest('[data-edit]'), br = e.target.closest('[data-reset]');
    if (be) formKaryawan(DAFTAR_KARYAWAN.find(k => k.id === be.dataset.edit));
    if (br && confirm('Reset password ' + br.dataset.reset + '? Password lama tidak berlaku lagi.')) {
      sibuk(br, async () => { tampilkanPassword('Password direset', [await panggil('adminKaryawanReset', { id: br.dataset.reset })]); });
    }
  };
  el.onchange = async e => {
    const s = e.target.closest('[data-akses]');
    if (!s) return;
    try { await panggil('adminKaryawanEdit', { id: s.dataset.akses, aksesLaporan: s.value }); toast('Akses laporan disimpan.'); }
    catch (err) { toast(err.message, true); bukaMenuAdmin('karyawan'); }
  };
};

// ---------- Divisi ----------

RA.divisi = async el => {
  const r = await panggil('adminDivisiDaftar');
  const baris = d => '<tr><td><input data-f="divisi" value="' + esc(d.divisi) + '"></td>' +
    '<td><input data-f="buka" value="' + esc(d.buka) + '" placeholder="HH:mm / FLEKSIBEL"></td>' +
    '<td><input data-f="jamMasuk" value="' + esc(d.jamMasuk) + '" placeholder="HH:mm / FLEKSIBEL"></td>' +
    '<td><input data-f="lamaJam" type="number" min="1" max="24" value="' + esc(d.lamaJam) + '"></td>' +
    '<td><input data-f="alias" value="' + esc(d.alias) + '" placeholder="pisahkan dengan koma"></td>' +
    '<td><button class="btn kecil bahaya" data-hapus>Hapus</button></td></tr>';
  el.innerHTML = '<p class="redup">Buka = jam jendela absen mulai. Jam Masuk = batas tepat waktu. Lama = lama jendela (jam; kosong = pengaturan umum). ' +
    'Kosongkan Buka untuk divisi yang jamnya belum ditentukan (absen divisi itu ditolak). Koordinator otomatis mengikuti divisinya.</p>' +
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
