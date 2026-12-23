import fs from "fs";
import { Client, Message } from "@open-wa/wa-automate";
import { logWithColor } from "../utils/logger";

type Jadwal = {
  id: number;
  chatId: Message["chatId"];
  waktu: number;
  pesan: string;
  ulang?: number; // jeda dalam hari
};

const FILE = "jadwal.json";
const HARI = ["minggu", "senin", "selasa", "rabu", "kamis", "jumat", "sabtu"];
const HARI_EN: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};
let daftar: Jadwal[] = fs.existsSync(FILE)
  ? JSON.parse(fs.readFileSync(FILE, "utf8"))
  : [];
const simpan = () => fs.writeFileSync(FILE, JSON.stringify(daftar));
const format = (w: number) => new Date(w).toLocaleString("id-ID");

const tanggalWIBSekarang = () => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  }).formatToParts(new Date());
  const ambil = (tipe: string) =>
    parts.find((p) => p.type === tipe)?.value ?? "";
  return {
    tanggal: `${ambil("year")}-${ambil("month")}-${ambil("day")}`,
    hariIndex: HARI_EN[ambil("weekday")] ?? 0,
  };
};

// Tambah pengingat otomatis dari tag AI: [JADWAL: YYYY-MM-DD HH:MM | pesan]
// Mendukung juga format: "harian HH:MM | pesan", "senin HH:MM | pesan", atau "HH:MM | pesan"
export const tambahJadwalOtomatis = (
  chatId: Message["chatId"],
  spesifikasi: string
): Jadwal | null => {
  const batas = spesifikasi.indexOf("|");
  if (batas < 0) return null;

  const waktuTeks = spesifikasi.slice(0, batas).trim();
  const pesanBersih = spesifikasi
    .slice(batas + 1)
    .trim()
    .replace(/^!+/, "")
    .trim();
  if (!waktuTeks || !pesanBersih) return null;

  const cocok = waktuTeks.match(
    /^(?:(harian|senin|selasa|rabu|kamis|jumat|sabtu|minggu)\s+|(\d{4})-(\d{1,2})-(\d{1,2})\s+)?([01]?\d|2[0-3])[:.]([0-5]\d)$/i
  );
  if (!cocok) {
    logWithColor.red(`Format jadwal otomatis tidak valid: "${spesifikasi}"`);
    return null;
  }

  const [, ulangTeks, th, bl, tg, jam, menit] = cocok;
  const hh = jam.padStart(2, "0");
  const mm = menit.padStart(2, "0");

  let waktuMs: number;
  let ulang: number | undefined;

  if (th) {
    const tanggal = `${th}-${bl.padStart(2, "0")}-${tg.padStart(2, "0")}`;
    waktuMs = new Date(`${tanggal}T${hh}:${mm}:00+07:00`).getTime();
    if (isNaN(waktuMs) || waktuMs <= Date.now()) {
      logWithColor.red(`Waktu jadwal otomatis sudah lewat: "${waktuTeks}"`);
      return null;
    }
  } else {
    const { tanggal, hariIndex } = tanggalWIBSekarang();
    waktuMs = new Date(`${tanggal}T${hh}:${mm}:00+07:00`).getTime();

    const hari = HARI.indexOf((ulangTeks || "").toLowerCase());
    if (hari >= 0) {
      waktuMs += ((hari - hariIndex + 7) % 7) * 86_400_000;
      ulang = 7;
    } else if (ulangTeks) {
      ulang = 1;
    }

    if (waktuMs <= Date.now()) {
      waktuMs += (ulang ?? 1) * 86_400_000;
    }
  }

  const duplikat = daftar.find(
    (j) =>
      j.chatId === chatId &&
      Math.abs(j.waktu - waktuMs) < 60_000 &&
      j.pesan.toLowerCase() === pesanBersih.toLowerCase()
  );
  if (duplikat) return duplikat;

  const id = Math.max(0, ...daftar.map((j) => j.id)) + 1;
  const jadwalBaru: Jadwal = {
    id,
    chatId,
    waktu: waktuMs,
    pesan: pesanBersih,
    ulang,
  };
  daftar.push(jadwalBaru);
  simpan();
  logWithColor.green(
    `Jadwal otomatis #${id} tersimpan: ${format(waktuMs)} - ${pesanBersih}`
  );
  return jadwalBaru;
};

const formatWaktuWIB = (ms: number) => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(ms));
  const ambil = (tipe: string) =>
    parts.find((p) => p.type === tipe)?.value ?? "";
  return {
    tanggal: `${ambil("year")}-${ambil("month")}-${ambil("day")}`,
    jam: `${ambil("hour")}:${ambil("minute")}`,
  };
};

// Daftar pengingat khusus untuk satu chat (dengan #id dan waktu WIB)
export const daftarJadwalChat = (chatId: Message["chatId"] | string): string => {
  const milikChat = daftar
    .filter((j) => String(j.chatId) === String(chatId))
    .sort((a, b) => a.waktu - b.waktu);
  if (!milikChat.length) return "(belum ada pengingat tersimpan di chat ini)";

  return milikChat
    .map((j) => {
      const { tanggal, jam } = formatWaktuWIB(j.waktu);
      const ulang =
        j.ulang === 1 ? " (harian)" : j.ulang === 7 ? " (mingguan)" : "";
      return `#${j.id}: ${tanggal} ${jam} WIB${ulang} - ${j.pesan}`;
    })
    .join("\n");
};

// Hapus pengingat otomatis milik chat berdasarkan #id, jam (HH:MM / HH.MM), atau kata kunci unik
export const hapusJadwalOtomatis = (
  chatId: Message["chatId"] | string,
  target: string
): Jadwal | null => {
  const kunci = target.trim();
  if (!kunci) return null;

  const milikChat = daftar
    .filter((j) => String(j.chatId) === String(chatId))
    .sort((a, b) => a.waktu - b.waktu);
  if (!milikChat.length) return null;

  let terpilih: Jadwal | undefined;

  const cocokId = kunci.match(/^#?(\d+)$/);
  if (cocokId) {
    const idTarget = Number(cocokId[1]);
    terpilih = milikChat.find((j) => j.id === idTarget);
  } else {
    const cocokJam = kunci.match(/^([01]?\d|2[0-3])[:.]([0-5]\d)$/);
    if (cocokJam) {
      const jamTarget = `${cocokJam[1].padStart(2, "0")}:${cocokJam[2]}`;
      terpilih = milikChat.find((j) => formatWaktuWIB(j.waktu).jam === jamTarget);
    } else {
      const kata = kunci.toLowerCase();
      const cocokTeks = milikChat.filter((j) =>
        j.pesan.toLowerCase().includes(kata)
      );
      if (cocokTeks.length === 1) {
        terpilih = cocokTeks[0];
      }
    }
  }

  if (!terpilih) return null;

  daftar = daftar.filter((j) => j.id !== terpilih!.id);
  simpan();
  logWithColor.green(
    `Jadwal otomatis #${terpilih.id} dibatalkan: ${terpilih.pesan}`
  );
  return terpilih;
};

export const perintahJadwal = async (client: Client, message: Message) => {
  const balas = (teks: string) => client.sendText(message.chatId, teks);
  const [cmd, ...args] = message.body.split(" ");
  const milik = (j: Jadwal) => message.fromMe || j.chatId === message.chatId;

  if (cmd === "!listjadwal") {
    const isi = daftar.filter(milik).map((j) => {
      const ulang = j.ulang === 1 ? " (harian)" : j.ulang ? " (mingguan)" : "";
      return `${j.id}: ${format(j.waktu)}${ulang} - ${j.pesan}`;
    });
    return balas(isi.join("\n") || "Tidak ada jadwal.");
  }

  if (cmd === "!batal") {
    daftar = daftar.filter((j) => j.id !== Number(args[0]) || !milik(j));
    simpan();
    return balas("Selesai.");
  }

  const cocok = args
    .join(" ")
    .match(
      /^(?:(harian|senin|selasa|rabu|kamis|jumat|sabtu|minggu) |(\d{4})-(\d\d)-(\d\d) )?([01]?\d|2[0-3]):([0-5]\d) ([\s\S]+)$/i
    );
  if (!cocok) return balas("Format: !jadwal 07:00 isi pesan");

  const [, ulangTeks, th, bl, tg, jam, menit, pesan] = cocok;
  if (pesan.startsWith("!")) return balas("Pesan tidak boleh diawali !");

  const waktu = new Date();
  if (th) waktu.setFullYear(+th, +bl - 1, +tg);
  waktu.setHours(+jam, +menit, 0, 0);

  const hari = HARI.indexOf((ulangTeks || "").toLowerCase());
  if (hari >= 0) {
    waktu.setDate(waktu.getDate() + ((hari - waktu.getDay() + 7) % 7));
  }
  const ulang = hari >= 0 ? 7 : ulangTeks ? 1 : undefined;

  if (waktu.getTime() <= Date.now()) {
    if (th) return balas("Waktunya sudah lewat.");
    waktu.setDate(waktu.getDate() + (ulang ?? 1));
  }

  const id = Math.max(0, ...daftar.map((j) => j.id)) + 1;
  daftar.push({
    id,
    chatId: message.chatId,
    waktu: waktu.getTime(),
    pesan,
    ulang,
  });
  simpan();
  return balas(`Terjadwal #${id}: ${format(waktu.getTime())}`);
};

export const jalankanJadwal = (client: Client) =>
  setInterval(async () => {
    const tempo = daftar.filter((j) => j.waktu <= Date.now());
    if (!tempo.length) return;

    const kirim = tempo.filter((j) => Date.now() - j.waktu <= 600_000);
    for (const j of tempo) {
      if (!j.ulang) continue;
      const w = new Date(j.waktu);
      while (w.getTime() <= Date.now()) w.setDate(w.getDate() + j.ulang);
      j.waktu = w.getTime();
    }
    daftar = daftar.filter((j) => j.ulang || !tempo.includes(j));
    simpan();

    for (const j of kirim) {
      try {
        await client.sendText(j.chatId, j.pesan);
      } catch (error) {
        logWithColor.red(`Jadwal #${j.id} gagal: ${String(error)}`);
      }
    }
  }, 15_000);