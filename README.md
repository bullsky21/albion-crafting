# Albion Crafting Calculator

Ini adalah web app kalkulator profit crafting untuk Albion Online. Aplikasinya bisa di-install di HP, iPad, atau PC sebagai PWA.

## Isi folder

| File | Fungsi |
|---|---|
| `index.html` | Halaman aplikasi |
| `style.css` | Tampilan |
| `app.js` | Seluruh logika: pencarian, resep, pajak, RRR, perbandingan, riwayat |
| `items.json` | Database item dan resep (dari ao-bin-dumps), sekitar 2 MB |
| `manifest.webmanifest`, `sw.js`, `icons/` | Supaya bisa di-install dan tetap jalan saat offline |
| `tools/update_items.py` | Skrip untuk memperbarui `items.json` setelah patch game |

Semua file wajib di-upload bersama, termasuk folder `icons/`. Folder `tools/` boleh ikut, tapi tidak dibutuhkan untuk menjalankan aplikasi.

## Cara online gratis (pilih salah satu)

### A. GitHub Pages (disarankan, permanen)
1. Login ke github.com, lalu buat repository baru, misalnya `albion-crafting`. Atur sebagai **Public**.
2. Klik **Add file → Upload files** dan seret semua isi folder ini, termasuk folder `icons`. Lalu klik **Commit changes**.
3. Buka **Settings → Pages**. Pada *Source* pilih **Deploy from a branch**, Branch `main`, folder `/ (root)`, lalu **Save**.
4. Tunggu 1–2 menit. Link aplikasinya akan berbentuk `https://<username>.github.io/albion-crafting/`.

### B. Netlify
1. Login ke app.netlify.com. Login dulu supaya situsnya tersimpan permanen di akun Anda.
2. Buka **Add new site → Deploy manually**, lalu seret folder ini ke halaman tersebut.
3. Netlify akan memberi link `https://<nama>.netlify.app`, dan namanya bisa diganti di Site settings.

Cloudflare Pages juga bisa dipakai dengan cara yang mirip (upload folder).

> Jangan membuka `index.html` dengan dobel klik langsung dari komputer. Browser memblokir pemuatan `items.json` dari file lokal, jadi aplikasi harus dibuka lewat hosting di atas. Untuk mencoba di komputer sendiri, jalankan `python -m http.server` di folder ini lalu buka `http://localhost:8000`.

## Install ke HP / iPad
- **Android (Chrome):** buka link, lalu menu ⋮ → **Install app** atau **Add to Home screen**.
- **iPhone / iPad (Safari):** buka link, lalu tombol Share → **Add to Home Screen**.
- **PC (Chrome/Edge):** klik ikon install di address bar.

Setelah di-install, aplikasi tetap terbuka saat offline. Hanya harga market live yang butuh internet.

## Fitur yang hanya jalan saat di-host sendiri
- **Harga market live** dari Albion Online Data Project (server Asia) akan diambil otomatis setiap kali Anda memilih item atau mengganti kota. Fitur ini bisa dimatikan di bagian *Harga market live*.
- **Icon asli item** dari render.albiononline.com. Icon disimpan di cache setelah dimuat pertama kali.
- **Ekspor/impor data** dalam bentuk file JSON, untuk cadangan atau pindah ke perangkat lain.

## Data pengguna
Harga, riwayat, dan pengaturan disimpan di browser masing-masing pengguna (localStorage). Tidak ada server dan tidak ada data yang dikirim ke mana pun. Selain itu:
- Kalau Anda menghapus data browser, semua itu ikut terhapus, jadi pakai **Ekspor data** secara berkala.
- Orang lain yang membuka link Anda akan mulai dari kosong.

## Memperbarui data item setelah patch game
1. Pastikan Python 3 terpasang.
2. Di folder ini, jalankan `python tools/update_items.py`. Skrip ini mengunduh data terbaru dari GitHub ao-data/ao-bin-dumps lalu menulis ulang `items.json`.
3. Buka `sw.js` dan ubah baris `const VERSION = '...'` ke tanggal baru, misalnya `acc-v2-2027-03-01`. Langkah ini penting agar HP yang sudah meng-install aplikasi ikut mengambil data baru.
4. Upload ulang `items.json` dan `sw.js` ke hosting.

## Rumus yang dipakai
- **Pajak:** dihitung dari harga jual bruto. Instant Sell dikenai sales tax 4% (Premium) atau 8% (Non-Premium). Sell Order dikenai setup fee 2,5% ditambah sales tax, totalnya 6,5% atau 10,5%.
- **RRR** = 1 − 1/(1 + total bonus produksi), kecuali di mode manual. Artifact dan bahan bertanda "tidak kembali lewat RRR" tidak ikut dikembalikan.
- **Total Modal** = biaya material efektif setelah RRR + biaya station + biaya tambahan.
- **Pendapatan Bersih** = harga jual × jumlah dijual × (1 − pajak).
- **Net Profit** = Pendapatan Bersih − Total Modal.
- **ROI** = Net Profit / Total Modal.
- **Margin** = Net Profit / Pendapatan Bersih. Margin di bawah 5% ditandai kuning.
- **Sell Materials:** seluruh bahan dijual di harga jual bahan dikurangi pajak, lalu dibandingkan dengan modal pembelian penuh.

Sumber data item & resep: [ao-data/ao-bin-dumps](https://github.com/ao-data/ao-bin-dumps). Sumber harga: [Albion Online Data Project](https://www.albion-online-data.com/). Aplikasi ini bukan produk resmi Sandbox Interactive.
