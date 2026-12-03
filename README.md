# yanAi Web

Website AI assistant dengan login/register, dashboard, halaman developer, riwayat chat selama sesi browser, dan integrasi Google Gemini API melalui backend Node.js.

## Kebutuhan
- Node.js 18 atau lebih baru
- Google Gemini API key dari https://aistudio.google.com/app/apikey

## Menjalankan di komputer
1. Ekstrak ZIP ini.
2. Salin `.env.example` menjadi `.env`.
3. Isi `GEMINI_API_KEY` di `.env` dengan API key milikmu.
4. Ganti `SESSION_SECRET` dengan string acak yang panjang.
5. Jalankan `npm start`.
6. Buka `http://localhost:3000`.

Tidak perlu `npm install` karena server memakai modul bawaan Node.js.

## Deploy
Deploy sebagai aplikasi Node.js pada layanan hosting yang mendukung Node 18+. Atur environment variables `GEMINI_API_KEY`, `SESSION_SECRET`, dan opsional `GEMINI_MODEL`. Pastikan direktori aplikasi dapat ditulis karena akun disimpan di `users.json`.

## Catatan penting
- API key hanya digunakan oleh backend dan tidak dikirim ke browser.
- Implementasi penyimpanan akun berbasis file JSON cocok untuk demo/prototipe satu instance, bukan produksi skala besar. Untuk produksi, gunakan database terkelola, HTTPS, rate limiting, backup, dan cookie sesi `HttpOnly`.
- Riwayat percakapan saat ini tersimpan di memori browser dan akan hilang jika data browser dibersihkan.
- Halaman Developer menggunakan nama generik. Edit kontennya di `public/index.html` untuk menambahkan identitas developer yang benar.
