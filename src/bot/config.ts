import fs from "fs";
import { logWithColor } from "../utils/logger";

export const disabledCommands = ["!dox", "!open_sesame", "!spam"];
export const jadwalCommands = ["!jadwal", "!listjadwal", "!batal"];
export const allowedChats: string[] = [
  "6281289980562@c.us",
  "150401550676184@lid",
];
export const allowedGroups: string[] = ["120363415965142063@g.us"];

// Hapus format bold (*teks* dan **teks**) sebelum dikirim ke WhatsApp
export const hapusBold = (teks: string) =>
  teks
    .replace(/\*\*(?!\s)(.+?)(?<!\s)\*\*/gs, "$1")
    .replace(/\*(?!\s)([^*\n]+?)(?<!\s)\*/g, "$1");

export const tidur = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms));

export const angka = (id: unknown) =>
  String(id || "")
    .split("@")[0]
    .split(":")[0];

// Helper waktu Asia/Jakarta (WIB)
export const infoWaktuWIB = () => {
  const now = new Date();
  const bagian = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hour12: false,
  }).formatToParts(now);

  const ambil = (tipe: string) =>
    bagian.find((p) => p.type === tipe)?.value ?? "";
  const tanggal = `${ambil("year")}-${ambil("month")}-${ambil("day")}`;
  const jam = `${ambil("hour")}:${ambil("minute")}`;
  const hariEn = ambil("weekday");
  const hariKerja = !["Sat", "Sun"].includes(hariEn);
  const label = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(now);

  return { tanggal, jam, hariKerja, label: `${label} WIB` };
};

// Helper baca/tulis JSON
export const muatJson = <T>(file: string, fallback: T): T => {
  try {
    if (!fs.existsSync(file)) return fallback;
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch (err) {
    logWithColor.red(`Gagal membaca ${file}: ${String(err)}`);
    return fallback;
  }
};

export const simpanJson = (file: string, data: unknown) => {
  try {
    fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf8");
  } catch (err) {
    logWithColor.red(`Gagal menyimpan ${file}: ${String(err)}`);
  }
};

// ==========================================
// 1. PENGETAHUAN PT DARI FILE LUAR (info-pt.txt)
// ==========================================
const FILE_INFO_PT = "info-pt.txt";
const DEFAULT_INFO_PT = `Perusahaan: PT Ciptadra Softindo
Profil singkat: Perusahaan rekayasa perangkat lunak (creative engineering company) berdiri sejak 1999, fokus pada solusi digital, customer experience, dan sistem pemerintahan/korporasi.

Produk & layanan utama:
1. Onebox CRM / CX: Contact center omnichannel (WhatsApp, email, media sosial, voice), manajemen tiket, AI Chatbot 24/7, telemarketing/telecollection, CSAT & media monitoring.
2. Onebox E-Government / Smart City: Digitalisasi layanan publik, pusat data kota, super apps kota, dashboard SPBE.
3. Onebox Insurance: Core system asuransi jiwa & kesehatan, manajemen prospek/sales, komisi agen, BI asuransi.
4. Onebox Public Relation: Pemantauan pemberitaan dan analisis sentimen publik secara real-time.
5. Layanan lainnya: Pembuatan website, company profile, integrasi sistem/API, pengelolaan media sosial, BPO contact center.

Harga: Custom sesuai kebutuhan dan skala proyek/perusahaan (tidak ada daftar harga tetap di publik). Jika ditanya biaya atau penawaran, sampaikan akan dicek/diteruskan dulu.
Jam operasional: Senin–Jumat, pukul 08.00–17.00 WIB.
Alamat: Ciptadra Innovation Tower (Margonda Raya), Jl. STM Mandiri No. 1A, Kec. Pancoran Mas, Kota Depok, Jawa Barat 16431.
Kontak resmi: Website ciptadrasoft.com | Email marketing@ciptadrasoft.com | Telepon (021) 7919 2525.`;

if (!fs.existsSync(FILE_INFO_PT)) {
  fs.writeFileSync(FILE_INFO_PT, DEFAULT_INFO_PT, "utf8");
}

export const bacaInfoPt = () => {
  try {
    return fs.readFileSync(FILE_INFO_PT, "utf8").trim() || DEFAULT_INFO_PT;
  } catch {
    return DEFAULT_INFO_PT;
  }
};

// ==========================================
// 2. BACA AGENDA JADWAL (jadwal.json)
// ==========================================
export const bacaAgenda = (): string => {
  const kandidatFile = [
    "jadwal.json",
    "data/jadwal.json",
    "schedules.json",
    "src/jadwal.json",
  ];
  for (const file of kandidatFile) {
    if (!fs.existsSync(file)) continue;
    try {
      const isi = fs.readFileSync(file, "utf8").trim();
      if (!isi || isi === "[]" || isi === "{}") continue;
      return isi.slice(0, 1200);
    } catch {}
  }
  return "(belum ada agenda terjadwal)";
};

// ==========================================
// 3. KONFIGURASI PROAKTIF, ID BOT, & SAKLAR OFF
// ==========================================
export interface BotConfig {
  ownerChatId: string;
  briefingGroupId: string;
  briefingPagi: boolean;
  rekapSore: boolean;
  autoChatSepi: boolean;
  autoChatMenit: number;
  autoChatMulai: string;
  autoChatSelesai: string;
  terakhirBriefing: string;
  terakhirRekap: string;
}

const FILE_CONFIG = "bot-config.json";
export const botConfig: BotConfig = {
  ownerChatId: "",
  briefingGroupId: allowedGroups[0] || "",
  briefingPagi: false,
  rekapSore: true,
  autoChatSepi: true,
  autoChatMenit: 30,
  autoChatMulai: "08:00",
  autoChatSelesai: "23:50",
  terakhirBriefing: "",
  terakhirRekap: "",
  ...muatJson<Partial<BotConfig>>(FILE_CONFIG, {}),
};
export const simpanConfig = () => simpanJson(FILE_CONFIG, botConfig);

// Nomor/ID bot (termasuk @lid), untuk mengenali tag & reply di grup
export const idBot = new Set<string>();
export const tambahIdBot = (id: unknown) => {
  const raw = String(id || "");
  if (!raw || raw.endsWith("@g.us")) return;
  const bersih = angka(raw);
  if (/^\d{7,}$/.test(bersih)) idBot.add(bersih);
};

// Saklar pemilik (semua klien) dan saklar tiap klien
export const FILE_OFF = "off.flag";
export const FILE_OFF_KLIEN = "off-klien.json";
export const offKlien = new Set<string>(
  fs.existsSync(FILE_OFF_KLIEN)
    ? JSON.parse(fs.readFileSync(FILE_OFF_KLIEN, "utf8"))
    : []
);

// ==========================================
// 4. SUASANA WAKTU WIB, DETEKSI TAKEOVER, & FOLLOW-UP OWNER
// ==========================================
export const konteksSuasanaWIB = () => {
  const { tanggal, jam, hariKerja, label } = infoWaktuWIB();
  const jamKerja = hariKerja && jam >= "08:00" && jam < "17:00";

  let suasana: string;
  if (!hariKerja) {
    suasana =
      "Akhir pekan. Nada santai dan singkat; kalau urusan kerja berat bilang dicek hari kerja.";
  } else if (jam >= "05:00" && jam < "11:00") {
    suasana = "Pagi hari kerja. Segar, sigap, langsung ke inti.";
  } else if (jam >= "12:00" && jam < "13:00") {
    suasana = "Jam istirahat siang. Santai, singkat, tidak kaku.";
  } else if (jam >= "11:00" && jam < "17:00") {
    suasana = "Jam kerja aktif. Fokus, tegas, dan cepat tanggap.";
  } else if (jam >= "17:00" && jam < "22:00") {
    suasana =
      "Malam di luar jam kerja. Tetap ramah tapi lebih santai dan singkat; urusan teknis/penawaran boleh bilang dicek besok pagi.";
  } else {
    suasana =
      "Larut malam. Sangat singkat dan sopan; kalau bukan darurat bilang dilanjutkan besok pagi.";
  }

  return { tanggal, jam, hariKerja, jamKerja, label, suasana };
};

// Lacak pesan keluar dari bot supaya onAnyMessage tidak mengira balasan bot sebagai ketikan manual pemilik
const normalisasiTeks = (teks: string) =>
  hapusBold(teks).replace(/\s+/g, " ").trim();

const pesanBotTerkirim = new Map<string, { teks: string; exp: number }[]>();

export const tandaiPesanBot = (chatId: string, teks: string) => {
  const norm = normalisasiTeks(teks);
  if (!norm) return;
  const now = Date.now();
  const list = (pesanBotTerkirim.get(chatId) ?? []).filter(
    (p) => p.exp > now
  );
  list.push({ teks: norm, exp: now + 45_000 });
  pesanBotTerkirim.set(chatId, list.slice(-30));
};

export const adalahPesanBot = (chatId: string, teks: string): boolean => {
  const norm = normalisasiTeks(teks);
  if (!norm) return false;
  const now = Date.now();
  const list = (pesanBotTerkirim.get(chatId) ?? []).filter(
    (p) => p.exp > now
  );
  const idx = list.findIndex((p) => p.teks === norm);
  if (idx >= 0) {
    list.splice(idx, 1);
    pesanBotTerkirim.set(chatId, list);
    return true;
  }
  pesanBotTerkirim.set(chatId, list);
  return false;
};

// Cooldown otomatis ketika pemilik asli membalas manual di suatu chat (15 menit)
export const COOLDOWN_PEMILIK_MS = 15 * 60_000;
const takeoverSampai = new Map<string, number>();

export const aktifkanTakeoverPemilik = (chatId: string) => {
  takeoverSampai.set(chatId, Date.now() + COOLDOWN_PEMILIK_MS);
};

export const hapusTakeoverPemilik = (chatId: string) => {
  takeoverSampai.delete(chatId);
};

export const sedangTakeoverPemilik = (chatId: string): boolean => {
  const batas = takeoverSampai.get(chatId);
  if (!batas) return false;
  if (Date.now() >= batas) {
    takeoverSampai.delete(chatId);
    return false;
  }
  return true;
};

// Pelacak waktu chat terakhir di tiap grup (untuk auto-chat saat grup sepi)
const aktivitasTerakhirGrup = new Map<string, number>();

export const catatWaktuChatGrup = (chatId: string, waktu = Date.now()) => {
  aktivitasTerakhirGrup.set(chatId, waktu);
};

export const ambilWaktuChatGrup = (chatId: string): number => {
  if (!aktivitasTerakhirGrup.has(chatId)) {
    aktivitasTerakhirGrup.set(chatId, Date.now());
  }
  return aktivitasTerakhirGrup.get(chatId)!;
};

// Pengingat ringan ke pemilik kalau alert [PERLU_OWNER] belum dibalas manual setelah 2 jam
export interface AlertPending {
  chatId: string;
  pengirim: string;
  peran: string;
  pesan: string;
  waktu: number;
  sudahDiingatkan: boolean;
}

const alertPending = new Map<string, AlertPending>();
const TUNDA_FOLLOWUP_MS = 2 * 60 * 60_000;

export const catatMenungguOwner = (
  chatId: string,
  pengirim: string,
  peran: string,
  pesan: string
) => {
  alertPending.set(chatId, {
    chatId,
    pengirim,
    peran,
    pesan: pesan.slice(0, 200),
    waktu: Date.now(),
    sudahDiingatkan: false,
  });
};

export const selesaikanMenungguOwner = (chatId: string) => {
  alertPending.delete(chatId);
};

export const ambilAlertBelumDirespons = (): AlertPending[] => {
  const now = Date.now();
  const hasil: AlertPending[] = [];
  for (const item of alertPending.values()) {
    if (!item.sudahDiingatkan && now - item.waktu >= TUNDA_FOLLOWUP_MS) {
      item.sudahDiingatkan = true;
      hasil.push(item);
    }
  }
  return hasil;
};
