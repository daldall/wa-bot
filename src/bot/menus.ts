// ==========================================
// MENU UMUM & MENU KHUSUS PEMILIK
// ==========================================
export const MENU = `Halo! 👋 Saya asisten otomatis (AI) PT Ciptadra Softindo.
Ini yang bisa saya bantu:

━━━━━━━━━━━━━━━
1️⃣ TANYA APA SAJA & LANJUTAN
Langsung ketik pertanyaannya. Saya ingat percakapan sebelumnya, jadi bisa lanjut tanya seperti "jelasin lagi".
Di grup: cukup sebut "pak mansur", reply pesan saya, tag nomor saya, tag all, atau awali dengan "bot".
Bisa kirim pesan teks maupun voice note!
👉 _apa saja layanan PT Ciptadra Softindo?_

━━━━━━━━━━━━━━━
2️⃣ JELASKAN FOTO / PDF
Kirim filenya, tulis pertanyaan di keterangan.
👉 _rangkum isi dokumen ini_

━━━━━━━━━━━━━━━
3️⃣ BUAT STIKER
Kirim foto, tulis keterangan:
👉 _stiker_

━━━━━━━━━━━━━━━
4️⃣ PASANG PENGINGAT ⏰
Saya kirim pesannya ke chat ini sesuai jam.
Bisa langsung chat santai tanpa perintah, contoh:
👉 _tolong ingetin saya nanti jam 19.33 meeting_
👉 _jadwalku apa aja hari ini?_
👉 _yang jam 19.33 batalin ya_

Atau pakai format cepat !jadwal (salin lalu ganti jam dan isinya):

▪️ Sekali saja
👉 !jadwal 19:00 ikut meeting

▪️ Setiap hari
👉 !jadwal harian 06:00 bangun pagi

▪️ Setiap Senin
👉 !jadwal senin 09:00 rapat mingguan

▪️ Tanggal tertentu (tahun-bulan-tanggal)
👉 !jadwal 2026-12-25 08:00 selamat natal

ℹ️ _19:00 artinya jam 7 malam._

━━━━━━━━━━━━━━━
5️⃣ CEK PENGINGAT
👉 !listjadwal

━━━━━━━━━━━━━━━
6️⃣ HAPUS PENGINGAT
👉 !batal 1
_(angka sesuai nomor di daftar)_

━━━━━━━━━━━━━━━
🔕 MAU BICARA LANGSUNG TANPA BOT?
👉 !off = matikan balasan otomatis
👉 !on = nyalakan lagi

━━━━━━━━━━━━━━━
💬 Ketik !menu kapan saja untuk melihat ini lagi (di chat pribadi bisa cukup ketik menu).`;

export const MENU_BOS = `🔒 MENU KHUSUS PEMILIK PT

━━━━━━━━━━━━━━━
👤 1. ATUR PERAN KONTAK (GAYA BICARA)
Kirim di dalam chat/grup target:
▪️ Tim internal (santai & fokus progres)
👉 !kontak internal Afdal tim website

▪️ Klien / mitra (tenang & profesional)
👉 !kontak klien Budi PT Maju

▪️ Kontak umum / baru
👉 !kontak umum Rina calon klien

▪️ Lihat semua kontak terdaftar
👉 !listkontak

━━━━━━━━━━━━━━━
📝 2. CATATAN PENTING & INGATAN
▪️ Simpan deadline/keputusan chat ini
👉 !catat deadline website Jumat sore

▪️ Lihat daftar catatan chat ini
👉 !catatan

▪️ Hapus semua catatan chat ini
👉 !hapuscatatan

▪️ Hapus ingatan 14 chat terakhir
👉 !reset

━━━━━━━━━━━━━━━
📊 3. REKAP, ALERT & BRIEFING OTOMATIS
▪️ Jadikan chat ini tujuan rekap 17:00 WIB & alert harga/komplain
👉 !setowner

▪️ Cek rekap chat masuk hari ini sekarang
👉 !rekap

▪️ Briefing pagi grup (Senin–Jumat 09:00 WIB)
👉 !briefing on
👉 !briefing off

▪️ Auto-chat santai saat grup sepi (default 30 menit, 08:00–23:50 WIB)
👉 !autochat (cek status)
👉 !autochat on
👉 !autochat off
👉 !autochat 30 (atur menit, 1–240)
👉 !autochat jam 08:00-23:50 (atur jam aktif)

━━━━━━━━━━━━━━━
⚙️ 4. KONTROL BOT & PERINTAH CEPAT
▪️ !askai pertanyaan = tanya AI langsung
▪️ !baca pertanyaan = baca foto/PDF yang dibalas
▪️ !stickerify = jadikan stiker (balas gambar)
▪️ !id = cek ID chat/grup ini
▪️ !off = matikan bot untuk semua klien
▪️ !on = nyalakan bot lagi

━━━━━━━━━━━━━━━
🤖 5. FITUR OTOMATIS YANG SUDAH AKTIF
▪️ Auto-chat santai saat grup sepi (default 30 menit, 08:00–23:50 WIB)
▪️ Gabung pesan beruntun (debounce) + centang biru jeda natural
▪️ Auto-diam 15 menit saat pemilik asli membalas manual (takeover)
▪️ Pahami & balas voice note (otomatis transkrip)
▪️ Catat, cek, & batal pengingat langsung lewat chat santai
▪️ Pemicu alami "pak mansur" & quote-reply otomatis di grup ramai
▪️ Reaksi emoji variatif (👍 🙏 👌 😂 😄 🤝) / skip otomatis
▪️ Balasan dipecah 2 bubble + status sedang mengetik bervariasi
▪️ Sadar suasana waktu WIB & stempel waktu di riwayat chat
▪️ Follow-up otomatis jika alert klien belum dibalas 2 jam (jam kerja)
▪️ Info perusahaan otomatis dibaca dari file info-pt.txt
▪️ Catatan penting & alert klien otomatis tercatat

💬 Ketik !menubos untuk melihat menu pemilik saja, atau !menu untuk menu lengkap.`;

export const MENU_PEMILIK = `${MENU}

${MENU_BOS}`;
