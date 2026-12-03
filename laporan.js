/**
 * laporan.js — Form laporan harian (digambar otomatis dari definisi server),
 * pemantauan laporan, dan penampil foto. Dipakai oleh karyawan dan admin.
 *
 * Alur form: laporanStatus (daftar) -> laporanBuka (definisi + isian) -> unggah foto satu per satu
 * (laporanFotoUnggah, sudah dikompres) -> laporanSimpan (draft / kirim).
 * Isian disimpan di LP.data; setiap kolom input membawa jalur isiannya di atribut data-p
 * (JSON array, mis. ["item","SAYUR","nama"]). Semua teks dari server di-escape dengan esc().
 */

let LP = null;   // {divisi, jenis, def, data, status, tanggal, laporanID, pratinjau:{idFoto:dataUrl}}

// ---------- Penampil foto (lapisan terpisah agar tidak menutup modal di bawahnya) ----------

/** Menampilkan satu foto. api: 'laporanFoto' (butuh lid) atau 'adminFoto'. */
async function lihatFoto(api, id, lid) {
  $('#modal-foto-isi').innerHTML = '<p class="redup">Memuat foto...</p>';
  $('#modal-foto').hidden = false;
  try {
    const f = await panggil(api, { id: id, laporanID: lid });
    $('#modal-foto-isi').innerHTML = '<img class="foto-besar" src="' + f.dataUrl + '" alt="Foto"><div class="baris"><button class="btn" onclick="tutupFoto()">Tutup</button></div>';
  } catch (e) { tutupFoto(); toast(e.message, true); }
}
function tutupFoto() { $('#modal-foto').hidden = true; $('#modal-foto-isi').innerHTML = ''; }
document.addEventListener('click', e => {
  const b = e.target.closest('[data-foto]');
  if (b) lihatFoto(b.dataset.api, b.dataset.foto, b.dataset.lid);
  if (e.target.id === 'modal-foto') tutupFoto();
});

// ---------- Jalur isian ----------

const P = (...a) => 'data-p="' + esc(JSON.stringify(a)) + '"';
const ambilPath = p => p.reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), LP.data);
function aturPath(p, val) {
  let o = LP.data;
  for (let i = 0; i < p.length - 1; i++) {
    if (typeof o[p[i]] !== 'object' || o[p[i]] === null) o[p[i]] = {};
    o = o[p[i]];
  }
  o[p[p.length - 1]] = val;
}

/** Membaca semua kolom isian di layar ke LP.data (dipanggil sebelum simpan / gambar ulang). */
function bacaForm() {
  document.querySelectorAll('#k-isi [data-p]').forEach(t => {
    aturPath(JSON.parse(t.dataset.p), t.type === 'checkbox' ? t.checked : t.value);
  });
}

// ---------- Daftar laporan (tab Laporan) ----------

const LABEL_STATUS = { BELUM: ['Belum Diisi', 'bad'], DRAFT: ['Draft', 'warn'], LENGKAP: ['Lengkap', 'ok'] };

/** Tab Laporan: daftar bagian per divisi + statusnya. */
async function renderLaporan(el) {
  const s = await panggil('laporanStatus');
  if (!s.aktif) {
    el.innerHTML = '<div class="kartu"><h2>Laporan Harian</h2><p class="peringatan">' + esc(s.pesan) + '</p></div>';
    return;
  }
  el.innerHTML = '<p class="redup">Tanggal kerja ' + esc(s.tanggal) + (s.shift !== '-' ? ' · Shift ' + esc(s.shift) : '') + '</p>' +
    s.divisi.map(dv => '<div class="kartu"><div class="baris-spasi"><h2>' + esc(dv.divisi) + '</h2>' + badge(dv.peran) + '</div>' +
      dv.bagian.map(b => '<div class="status-baris"><span>' + esc(b.judul) + (b.wajib ? '' : ' <span class="redup kecil-teks">(opsional)</span>') + '</span><span>' +
        badge(LABEL_STATUS[b.status][0], LABEL_STATUS[b.status][1]) +
        ' <button class="btn kecil" data-buka="' + esc(dv.divisi + '|' + b.jenis) + '">Buka</button></span></div>').join('') + '</div>').join('');
  el.onclick = e => {
    const b = e.target.closest('[data-buka]');
    if (b) { const x = b.dataset.buka.split('|'); bukaFormLaporan(x[0], x[1]); }
  };
}

// ---------- Form ----------

async function bukaFormLaporan(divisi, jenis) {
  const el = $('#k-isi');
  el.innerHTML = '<p class="redup">Memuat...</p>';
  try {
    const r = await panggil('laporanBuka', { divisi: divisi, jenis: jenis });
    LP = { divisi: divisi, jenis: jenis, def: r.def, data: r.data || {}, status: r.status, tanggal: r.tanggal, laporanID: r.laporanID, versi: r.versi || 0, terakhirOleh: r.terakhirOleh || '', diubah: r.diubah || '', pratinjau: {} };
    gambarForm('');
  } catch (e) { toast(e.message, true); gantiTab('laporan'); }
}

/** HTML kolom foto: daftar foto (pratinjau atau tombol lihat), tombol hapus, dan input unggah. */
function slotFoto(p, banyak, maks) {
  const v = ambilPath(p), ids = banyak ? (Array.isArray(v) ? v : []) : (v ? [v] : []);
  const penuh = banyak && ids.length >= maks;
  const atr = ' data-up="' + esc(JSON.stringify(p)) + '" data-banyak="' + (banyak ? 1 : 0) + '" data-maks="' + maks + '"';
  return '<div class="thumbs">' + ids.map(id => '<span class="thumb">' +
      (LP.pratinjau[id] ? '<img src="' + LP.pratinjau[id] + '" alt="Foto">'
        : '<button type="button" class="btn kecil" data-foto="' + esc(id) + '" data-api="laporanFoto" data-lid="' + esc(LP.laporanID) + '">Lihat foto</button>') +
      '<button type="button" class="btn kecil bahaya" data-hf="' + esc(JSON.stringify([p, id, banyak])) + '">Hapus</button></span>').join('') + '</div>' +
    (penuh ? '' : '<div class="baris pilih-foto">' +
      '<label class="btn">Gunakan Kamera<input type="file" accept="image/*" capture="environment" hidden' + atr + '></label>' +
      '<label class="btn">Pilih File<input type="file" accept="image/*"' + (banyak ? ' multiple' : '') + ' hidden' + atr + '></label></div>');
}

/** HTML satu field sesuai tipenya. */
function htmlField(f) {
  const v = LP.data[f.k];
  if (f.tipe === 'tanggal') return '<label>' + esc(f.label) + '<input type="date" ' + P(f.k) + ' value="' + esc(v) + '"></label>';
  if (f.tipe === 'teks') return '<label>' + esc(f.label) + '<textarea rows="4" maxlength="' + esc(f.maks) + '" ' + P(f.k) + '>' + esc(v) + '</textarea></label>';
  if (f.tipe === 'foto') return '<h3>' + esc(f.label) + ' <span class="redup kecil-teks">(min ' + f.min + ', maks ' + f.max + ')</span></h3>' + slotFoto([f.k], true, f.max);
  if (f.tipe === 'itemFoto') {
    const arr = LP.data[f.k];
    return '<h3>' + esc(f.label) + '</h3>' + arr.map((e, i) => '<div class="kartu"><div class="baris-spasi"><strong>Makanan ' + (i + 1) + '</strong>' +
      (arr.length > 1 ? '<button type="button" class="btn kecil bahaya" data-m="' + esc(JSON.stringify([f.k, i])) + '">Hapus makanan</button>' : '') + '</div>' +
      '<label>Nama makanan<input ' + P(f.k, i, 'nama') + ' value="' + esc((e || {}).nama) + '" maxlength="60"></label>' +
      '<label>Foto suhu makanan</label>' + slotFoto([f.k, i, 'foto'], false, 1) + '</div>').join('') +
      (arr.length < f.max ? '<button type="button" class="btn blok" data-addm="' + esc(f.k) + '">+ Tambah Makanan (' + arr.length + '/' + f.max + ')</button>'
                          : '<p class="redup kecil-teks">Sudah mencapai maksimal ' + f.max + ' makanan.</p>');
  }
  if (f.tipe === 'fotoDaftar') {
    if (!f.daftar.length) return '<p class="galat">Daftar ' + esc(f.sumber) + ' belum diatur admin. Hubungi admin.</p>';
    return '<h3>' + esc(f.label) + '</h3>' + f.daftar.map(n => {
      const ada = v && v[n];
      return '<div class="kartu"><div class="baris-spasi"><strong>' + esc(n) + '</strong>' + (ada ? badge('Terupload', 'ok') : badge('Belum Terupload', 'warn')) + '</div>' + slotFoto([f.k, n], false, 1) + '</div>';
    }).join('');
  }
  if (f.tipe === 'kategori') {
    const satuan = (KONFIG.satuan || []).map(s => s.toLowerCase());
    return '<h3>' + esc(f.label) + '</h3>' + f.kategori.map(kat => {
      const e = (v && v[kat]) || {}, tidak = f.tidakAda && e.tidakAda === true;
      return '<div class="kartu"><div class="baris-spasi"><strong>' + esc(kat) + '</strong>' +
        (f.tidakAda ? '<button type="button" class="btn kecil' + (tidak ? ' utama' : '') + '" data-tb="' + esc(JSON.stringify([f.k, kat, 'tidakAda'])) + '">' +
          esc(f.labelTidak || 'Tidak Ada') + (tidak ? ' ✓' : '') + '</button>' : '') + '</div>' +
        (tidak ? '' :
          '<label>Nama bahan<input ' + P(f.k, kat, 'nama') + ' value="' + esc(e.nama) + '" maxlength="60"></label>' +
          '<label>Jumlah<input type="number" step="any" min="0" inputmode="decimal" ' + P(f.k, kat, 'jumlah') + ' value="' + esc(e.jumlah) + '"></label>' +
          '<label>Satuan<select ' + P(f.k, kat, 'satuan') + '><option value="">Pilih...</option>' +
            satuan.map(s => '<option' + (e.satuan === s ? ' selected' : '') + '>' + esc(s) + '</option>').join('') + '</select></label>' +
          '<label>Foto</label>' + slotFoto([f.k, kat, 'foto'], false, 1)) + '</div>';
    }).join('');
  }
  if (f.tipe === 'pilihanDaftar') {
    if (!f.daftar.length) return '<p class="galat">Daftar ' + esc(f.sumber) + ' belum diatur admin. Hubungi admin.</p>';
    return '<h3>' + esc(f.label) + '</h3>' + f.daftar.map(n => '<label>' + esc(n) + '<select ' + P(f.k, n) + '><option value="">Pilih...</option>' +
      f.opsi.map(o => '<option' + (v && v[n] === o ? ' selected' : '') + '>' + esc(o) + '</option>').join('') + '</select></label>').join('');
  }
  return '';
}

/** Menggambar form. pesan = kotak pesan di atas (kekurangan / konfirmasi). */
function gambarForm(pesan) {
  const el = $('#k-isi'), d = LP.def, lengkap = LP.status === 'LENGKAP';
  d.field.forEach(f => {
    if (f.tipe === 'tanggal' && !LP.data[f.k]) LP.data[f.k] = LP.tanggal;
    if (f.tipe === 'itemFoto' && (!Array.isArray(LP.data[f.k]) || !LP.data[f.k].length)) LP.data[f.k] = [{}];
  });
  const st = LABEL_STATUS[LP.status] || LABEL_STATUS.BELUM;
  el.innerHTML = '<button class="btn kecil" id="lp-kembali">&larr; Kembali</button>' +
    '<div class="kartu" style="margin-top:12px"><div class="baris-spasi"><h2>' + esc(LP.divisi) + ' — ' + esc(d.judul) + '</h2>' + badge(st[0], st[1]) + '</div>' +
    '<p class="redup kecil-teks">Laporan ini dipakai bersama satu divisi. Cukup satu orang yang mengirim.' +
      (LP.terakhirOleh ? ' Terakhir disimpan oleh ' + esc(LP.terakhirOleh) + ' (' + esc(LP.diubah) + ').' : '') + '</p>' +
    (pesan ? '<div class="kotak-pesan">' + esc(pesan) + '</div>' : '') +
    d.field.map(htmlField).join('') +
    '<div class="baris">' + (lengkap ? '' : '<button class="btn" id="lp-draft">Simpan Draft</button>') +
    '<button class="btn utama" id="lp-kirim">' + (lengkap ? 'Simpan Perubahan' : 'Kirim Laporan') + '</button></div></div>';
  $('#lp-kembali').onclick = () => { LP = null; gantiTab('laporan'); };
  if ($('#lp-draft')) $('#lp-draft').onclick = ev => simpanLaporan(false, ev.target);
  $('#lp-kirim').onclick = ev => simpanLaporan(true, ev.target);
  el.onchange = ev => {
    const t = ev.target;
    if (t.type === 'file' && t.dataset.up) unggahFoto(t);
    else if (t.dataset.rr) { bacaForm(); gambarForm(''); }
  };
  el.onclick = ev => {
    const h = ev.target.closest('[data-hf]'), tb = ev.target.closest('[data-tb]'), am = ev.target.closest('[data-addm]'), dm = ev.target.closest('[data-m]');
    if (!h && !tb && !am && !dm) return;
    bacaForm();
    if (h) {
      const x = JSON.parse(h.dataset.hf), p = x[0], id = x[1], v = ambilPath(p);
      aturPath(p, x[2] ? (v || []).filter(i => i !== id) : '');
    } else if (tb) {                                    // tombol "Tidak Ada ..." (hidup/mati)
      const p = JSON.parse(tb.dataset.tb);
      aturPath(p, ambilPath(p) !== true);
    } else if (am) {                                    // tambah baris makanan
      LP.data[am.dataset.addm].push({});
    } else {                                            // hapus baris makanan
      const x = JSON.parse(dm.dataset.m);
      LP.data[x[0]].splice(x[1], 1);
    }
    gambarForm('');
  };
}

/** Mengompres lalu mengunggah foto yang dipilih; ID hasilnya dimasukkan ke isian. */
async function unggahFoto(t) {
  const p = JSON.parse(t.dataset.up), banyak = t.dataset.banyak === '1', maks = Number(t.dataset.maks) || 1;
  const files = Array.from(t.files);
  if (!files.length) return;
  bacaForm();
  toast('Memproses foto...');
  try {
    for (const f of files) {
      const lama = ambilPath(p);
      if (banyak && Array.isArray(lama) && lama.length >= maks) { toast('Maksimal ' + maks + ' foto.', true); break; }
      const url = kompresKanvas(await fileKeKanvas(f));
      const r = await panggil('laporanFotoUnggah', { foto: url });
      LP.pratinjau[r.id] = url;
      aturPath(p, banyak ? (Array.isArray(lama) ? lama : []).concat(r.id) : r.id);
    }
    toast('Foto terunggah.');
  } catch (err) { toast(err.message, true); }
  gambarForm('');
}

/** Simpan draft atau kirim laporan. */
function simpanLaporan(kirim, tombol) {
  bacaForm();
  return sibuk(tombol, async () => {
    try {
      const r = await panggil('laporanSimpan', { divisi: LP.divisi, jenis: LP.jenis, data: LP.data, kirim: kirim, versi: LP.versi });
      toast(r.pesan);
      if (kirim) { LP = null; gantiTab('laporan'); return; }
      LP.status = r.status; LP.laporanID = r.laporanID; LP.versi = r.versi; LP.terakhirOleh = ''; LP.diubah = '';
      gambarForm(r.kurang.length ? 'Draft tersimpan. Masih kurang:\n- ' + r.kurang.join('\n- ') : 'Draft tersimpan. Isian sudah lengkap, tekan Kirim Laporan.');
    } catch (e) { gambarForm(e.message); }
  });
}

// ---------- Pemantauan (admin, Ketua SPPG, ASLAP, Head Chef) ----------

const PANTAU = { periode: 'harian', tgl: '', divisi: '', shift: '' };

/** Menggeser tanggal yyyy-MM-dd sebanyak n hari. */
function geserTgl(tgl, n) { return new Date(Date.parse(tgl + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10); }

/** Rentang [dari, sampai] untuk periode: harian / mingguan (7 hari sampai tanggal) / bulanan (bulan tanggal itu). */
function rentangPantau(periode, tgl) {
  if (periode === 'mingguan') return [geserTgl(tgl, -6), tgl];
  if (periode === 'bulanan') {
    const y = Number(tgl.slice(0, 4)), m = Number(tgl.slice(5, 7));
    return [tgl.slice(0, 8) + '01', new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)];
  }
  return [tgl, tgl];
}

/** Halaman pemantauan: filter, rekap per divisi, daftar belum lengkap, daftar laporan. */
async function renderPantau(el) {
  if (!PANTAU.tgl) PANTAU.tgl = hariIniWIB();
  const rg = rentangPantau(PANTAU.periode, PANTAU.tgl);
  const r = await panggil('laporanPantau', { dari: rg[0], sampai: rg[1], divisi: PANTAU.divisi, shift: PANTAU.shift });
  const opt = (daftar, pilih, semua) => '<option value="">' + semua + '</option>' + daftar.map(x => '<option' + (x === pilih ? ' selected' : '') + '>' + esc(x) + '</option>').join('');
  el.innerHTML =
    '<div class="filter">' +
    '<select id="pn-periode">' + [['harian', 'Harian'], ['mingguan', '7 hari'], ['bulanan', 'Bulanan']].map(x => '<option value="' + x[0] + '"' + (PANTAU.periode === x[0] ? ' selected' : '') + '>' + x[1] + '</option>').join('') + '</select>' +
    '<input type="date" id="pn-tgl" value="' + esc(PANTAU.tgl) + '">' +
    '<select id="pn-divisi">' + opt(r.divisiForm, PANTAU.divisi, 'Semua divisi') + '</select>' +
    '<select id="pn-shift">' + opt(r.shiftList, PANTAU.shift, 'Semua shift') + '</select></div>' +
    '<p class="redup">' + esc(r.dari) + (r.dari === r.sampai ? '' : ' s/d ' + esc(r.sampai)) + '</p>' +
    '<div class="grid-stat">' +
    [['Laporan wajib', r.total.wajib], ['Lengkap', r.total.lengkap], ['Draft', r.total.draft], ['Belum dibuat', r.total.belum]]
      .map(x => '<div class="stat"><div class="angka">' + esc(x[1]) + '</div><div class="redup">' + esc(x[0]) + '</div></div>').join('') + '</div>' +
    '<h3>Rekap per divisi</h3>' + tabel(['Divisi', 'Wajib', 'Lengkap', 'Draft', 'Belum'], r.rekap.map(x => [x.divisi, x.wajib, x.lengkap, x.draft, x.belum])) +
    '<h3>Belum dibuat / belum lengkap</h3>' + tabel(['Tanggal', 'Shift', 'Nama', 'Divisi', 'Laporan', 'Status'],
      r.belumDaftar.map(x => [x.tanggal, x.shift, x.nama, x.divisi, x.judul, { h: badge(x.status === 'DRAFT' ? 'Draft' : 'Belum Dibuat', x.status === 'DRAFT' ? 'warn' : 'bad') }])) +
    '<h3>Laporan masuk</h3>' + tabel(['Tanggal', 'Shift', 'Nama', 'Divisi', 'Laporan', 'Status', ''],
      r.laporan.map(x => [x.tanggal, x.shift, x.nama, x.divisi, x.judul,
        { h: badge(LABEL_STATUS[x.status] ? LABEL_STATUS[x.status][0] : x.status, x.status === 'LENGKAP' ? 'ok' : 'warn') },
        { h: '<button class="btn kecil" data-detail="' + esc(x.laporanID) + '">Lihat</button>' }]));
  const muat = () => renderPantau(el).catch(e => { el.innerHTML = '<p class="galat">' + esc(e.message) + '</p>'; });
  $('#pn-periode').onchange = e => { PANTAU.periode = e.target.value; muat(); };
  $('#pn-tgl').onchange = e => { if (e.target.value) { PANTAU.tgl = e.target.value; muat(); } };
  $('#pn-divisi').onchange = e => { PANTAU.divisi = e.target.value; muat(); };
  $('#pn-shift').onchange = e => { PANTAU.shift = e.target.value; muat(); };
  el.onclick = e => { const b = e.target.closest('[data-detail]'); if (b) bukaDetailLaporan(b.dataset.detail); };
}

/** HTML isi laporan hanya-baca. Mengikuti data yang tersimpan (bukan daftar referensi saat ini). */
function htmlBaca(def, data, lid) {
  const fb = id => '<button class="btn kecil" data-foto="' + esc(id) + '" data-api="laporanFoto" data-lid="' + esc(lid) + '">Lihat foto</button>';
  return def.field.map(f => {
    const v = data[f.k];
    if (f.tipe === 'tanggal') return '<p><span class="redup">' + esc(f.label) + ':</span> ' + (esc(v) || '-') + '</p>';
    if (f.tipe === 'teks') return '<p class="redup" style="margin-bottom:0">' + esc(f.label) + '</p><p class="teks-laporan">' + (esc(v) || '-') + '</p>';
    if (f.tipe === 'foto') return '<p class="redup" style="margin-bottom:0">' + esc(f.label) + '</p><div class="thumbs">' + ((v || []).map(fb).join(' ') || '-') + '</div>';
    if (f.tipe === 'itemFoto') return '<p class="redup" style="margin-bottom:0">' + esc(f.label) + '</p>' + tabel(['Makanan', 'Foto suhu'], (v || []).map(e => [e.nama, { h: fb(e.foto) }]));
    if (f.tipe === 'fotoDaftar') return '<p class="redup" style="margin-bottom:0">' + esc(f.label) + '</p>' + tabel(['Item', 'Foto'], Object.keys(v || {}).map(n => [n, { h: fb(v[n]) }]));
    if (f.tipe === 'pilihanDaftar') return '<p class="redup" style="margin-bottom:0">' + esc(f.label) + '</p>' + tabel(['Item', 'Status'], Object.keys(v || {}).map(n => [n, v[n]]));
    if (f.tipe === 'kategori') return '<p class="redup" style="margin-bottom:0">' + esc(f.label) + '</p>' + tabel(['Kategori', 'Isi', 'Foto'], Object.keys(v || {}).map(k => {
      const e = v[k];
      return e.tidakAda ? [k, f.labelTidak || 'Tidak ada', ''] : [k, e.nama + ' — ' + e.jumlah + ' ' + e.satuan, { h: e.foto ? fb(e.foto) : '' }];
    }));
    return '';
  }).join('');
}

/** Membuka detail laporan (hanya baca) beserta riwayat perubahan. */
async function bukaDetailLaporan(id) {
  bukaModal('<p class="redup">Memuat...</p>');
  try {
    const r = await panggil('laporanDetail', { laporanID: id }), m = r.meta;
    bukaModal('<h3 style="margin-top:0">' + esc(m.divisi) + ' — ' + esc(m.judul) + '</h3>' +
      '<p class="redup kecil-teks">' + esc(m.laporanID) + ' · ' + esc(m.nama) + ' · ' + esc(m.tanggal) + (m.shift !== '-' ? ' · Shift ' + esc(m.shift) : '') + ' · ' + esc(m.status) + ' · versi ' + esc(m.versi) + '</p>' +
      htmlBaca(r.def, r.data, m.laporanID) +
      '<h3>Riwayat perubahan</h3>' + tabel(['Waktu', 'Oleh', 'Aksi', 'Status', 'Versi'], r.riwayat.map(x => [x.waktu, x.pengguna, x.aksi, x.status, x.versi])) +
      '<div class="baris"><button class="btn" onclick="tutupModal()">Tutup</button></div>');
  } catch (e) { tutupModal(); toast(e.message, true); }
}
