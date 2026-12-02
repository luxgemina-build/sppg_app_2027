/**
 * foto.js — Kamera, GPS, dan KOMPRESI foto di browser.
 * Tujuan kompresi: foto kecil (sekitar 100-150 KB) sebelum dikirim,
 * sehingga penyimpanan Google Drive tidak cepat penuh dan upload cepat.
 * Angka (sisi terpanjang, kualitas, target KB) diatur admin di Dashboard
 * dan diterima dari server lewat KONFIG.
 */

let STREAM = null;

/**
 * Memperkecil dan mengubah gambar di kanvas menjadi JPEG data URL.
 * Langkah: kecilkan ke sisi maks -> coba kualitas awal -> turunkan kualitas
 * sampai <= target KB -> bila masih besar, kecilkan ukuran 20% lalu ulangi.
 * @param {HTMLCanvasElement} asal Gambar asli.
 * @return {string} 'data:image/jpeg;base64,...'
 */
function kompresKanvas(asal) {
  let sisi = KONFIG.fotoMaksSisi || 1280;
  const kualitasAwal = KONFIG.fotoKualitas || 0.75, target = (KONFIG.fotoTargetKB || 200) * 1024;
  let url = '';
  for (let putaran = 0; putaran < 4; putaran++) {
    const skala = Math.min(1, sisi / Math.max(asal.width, asal.height));
    const k = document.createElement('canvas');
    k.width = Math.max(1, Math.round(asal.width * skala)); k.height = Math.max(1, Math.round(asal.height * skala));
    k.getContext('2d').drawImage(asal, 0, 0, k.width, k.height);
    for (let q = kualitasAwal; q >= 0.55; q -= 0.1) {   // batas bawah 0.55 agar suhu/label/dokumen tetap terbaca
      url = k.toDataURL('image/jpeg', q);
      if (url.length * 0.75 <= target) return url;
    }
    sisi = Math.round(sisi * 0.8);
  }
  return url;   // hasil terkecil; server menolak jika masih melebihi batas keras
}

/** Membaca file gambar (dari galeri/kamera) menjadi kanvas, memperhatikan arah rotasi foto. */
async function fileKeKanvas(file) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch (e) { bmp = await createImageBitmap(file); }
  const c = document.createElement('canvas');
  c.width = bmp.width; c.height = bmp.height;
  c.getContext('2d').drawImage(bmp, 0, 0);
  return c;
}

/** Menyalakan kamera depan pada elemen <video>. */
async function nyalakanKamera(video) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Browser tidak mendukung kamera. Gunakan Chrome terbaru dan alamat https.');
  try {
    STREAM = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
  } catch (e) {
    throw new Error(e.name === 'NotAllowedError' ? 'Izin kamera ditolak. Aktifkan izin kamera di pengaturan browser.' : 'Kamera tidak dapat dibuka.');
  }
  video.srcObject = STREAM;
  await video.play().catch(() => {});
}

/** Mematikan kamera. Aman dipanggil kapan saja. */
function hentikanKamera() {
  if (STREAM) { STREAM.getTracks().forEach(t => t.stop()); STREAM = null; }
}

/** Mengambil lokasi GPS. @return {Promise<{lat:number,lng:number,akurasi:number}>} */
function ambilGPS() {
  return new Promise((ok, gagal) => {
    if (!navigator.geolocation) return gagal(new Error('Perangkat tidak mendukung GPS.'));
    navigator.geolocation.getCurrentPosition(
      p => ok({ lat: p.coords.latitude, lng: p.coords.longitude, akurasi: p.coords.accuracy }),
      e => gagal(new Error(e.code === 1 ? 'Izin lokasi ditolak. Aktifkan izin lokasi di pengaturan browser.' : 'Gagal mengambil lokasi. Coba di tempat terbuka.')),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  });
}
