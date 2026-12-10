# LKS Teknologi Web Kalimantan Selatan 2026

Implementasi tiga bagian dari PDF kisi-kisi di repositori. Folder memakai nomor peserta sementara `00`. Ganti awalan itu dengan nomor peserta sebelum mengemas berkas untuk pengumpulan.

| Modul | Folder | Teknologi |
| --- | --- | --- |
| Peta Lintas Indonesia | [00_CLIENT_SIDE_MODULE](00_CLIENT_SIDE_MODULE) | HTML, CSS, JavaScript, SVG |
| API PintarMenabung | [00_SERVER_MODULE](00_SERVER_MODULE) | Laravel 12, Sanctum, SQLite |
| Web PintarMenabung | [00_SERVER_MODULE_PHASE_2](00_SERVER_MODULE_PHASE_2) | React, Vite, Chart.js |

## Peta Lintas Indonesia

Buka `00_CLIENT_SIDE_MODULE/index.html` di browser. Klik dua kali pada peta atau pilih **Tambah titik**, lalu beri nama titik. Klik titik asal, pilih **Hubungkan**, lalu klik titik tujuan. Setiap pasangan titik mendukung satu jalur per moda dengan jaraknya sendiri.

Gunakan **Ctrl + gulir** atau **Ctrl + + / −** untuk memperbesar atau memperkecil di sekitar kursor. Geser peta dengan menarik area kosong. Klik jalur dan tekan **Delete** atau **Backspace** untuk menghapusnya. Cari dengan nama titik yang persis sama untuk melihat hingga 10 rute tanpa siklus, diurutkan berdasarkan waktu atau biaya. Titik dan jalur tersimpan di penyimpanan lokal browser.

SVG peta dibuat dengan data domain publik [Natural Earth 1:50m Admin 0 Countries](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-0-countries/).

## API PintarMenabung

Siapkan PHP 8.2 atau lebih baru dengan ekstensi PDO SQLite dan Composer. Jalankan dari root repositori.

```sh
cd 00_SERVER_MODULE/BACKEND
composer setup
php artisan serve
```

API berjalan di `http://127.0.0.1:8000/api`. Registrasi dan login mengembalikan token. Sertakan `Authorization: Bearer <token>` dan `Accept: application/json` untuk permintaan yang membutuhkan autentikasi.

Mata uang dan kategori dibuat oleh seeder. [Dump SQLite](00_SERVER_MODULE/db-dump.sql) memuat skema dan seed yang sama. [Diagram ER](00_SERVER_MODULE/db-diagram.pdf) menunjukkan tabel dan relasi utama. Gunakan migrasi dan seeder **atau** impor dump ke basis data kosong.

Transfer antardompet menggunakan `POST /api/transactions` dengan `wallet_id`, `target_wallet_id`, `amount`, `date`, dan `note` opsional. Sistem mencatat kedua sisi dengan satu transaksi basis data. Mata uang kedua dompet harus sama. Untuk detail dompet, `GET /api/transactions` serta kedua endpoint ringkasan menerima filter opsional `wallet_id`, `month`, dan `year`.

## Web PintarMenabung

Biarkan API tetap berjalan, lalu buka terminal lain dengan Node.js 22.12+ dan npm.

```sh
cd 00_SERVER_MODULE_PHASE_2
npm ci
npm run dev
```

Buka `http://localhost:5173`. Daftarkan akun, tambahkan dompet, lalu catat transaksi. Dari detail dompet, pengguna dapat mengubah nama, menyaring transaksi, melihat ringkasan bulanan, dan mentransfer uang. Tekan **Alt + W** untuk form dompet, **Alt + N** untuk transaksi, **Alt + T** untuk transfer dari detail dompet, atau **Esc** untuk menutup form.

Untuk build produksi, jalankan `npm run build`. Konfigurasikan server web untuk meneruskan `/api` ke Laravel dan mengarahkan rute frontend ke `index.html`. Jika API berada di origin lain, tetapkan `VITE_API_URL` ke URL dasar API saat build.

## Berkas pendamping

Repositori sumber hanya memuat PDF kisi-kisi. SVG peta, daftar referensi awal, skema migrasi, dan tata letak antarmuka dibuat dari sumber yang tersedia dan kebutuhan dalam PDF.
