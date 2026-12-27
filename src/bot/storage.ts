import fs from "fs";
import { angka, infoWaktuWIB, muatJson, simpanJson } from "./config";

// ==========================================
// 1. DATA KONTAK & PERAN (kontak.json)
// ==========================================
export type PeranKontak = "internal" | "klien" | "umum";
export interface InfoKontak {
  nama: string;
  peran: PeranKontak;
  catatan?: string;
}

export const FILE_KONTAK = "kontak.json";
if (!fs.existsSync(FILE_KONTAK)) {
  simpanJson(FILE_KONTAK, {});
}
export const kontakMap: Record<string, InfoKontak> = muatJson(FILE_KONTAK, {});

export const cariKontak = (
  chatId: string,
  pengirimId?: string
): InfoKontak | null => {
  const kandidat = [pengirimId, chatId].filter(Boolean) as string[];
  for (const id of kandidat) {
    if (kontakMap[id]) return kontakMap[id];
    const nomor = angka(id);
    for (const [k, v] of Object.entries(kontakMap)) {
      if (angka(k) === nomor) return v;
    }
  }
  return null;
};

export const instruksiPeran = (peran: PeranKontak) => {
  if (peran === "internal") {
    return "Lawan bicara adalah TIM INTERNAL. Pakai gaya bos yang santai, akrab, langsung ke inti, boleh agak gaul, fokus ke progres/koordinasi kerja.";
  }
  if (peran === "klien") {
    return "Lawan bicara adalah KLIEN / CALON MITRA. Pakai gaya direktur/pemilik PT yang tenang, tegas, sopan, singkat, dan meyakinkan (bukan gaya CS yang kaku).";
  }
  return "Lawan bicara adalah KONTAK UMUM / BARU. Jawab sopan, hangat, singkat seperti pemilik usaha, dan tanyakan kebutuhannya bila belum jelas.";
};

// ==========================================
// 2. INGATAN PERCAKAPAN (ingatan.json)
// ==========================================
const FILE_INGATAN = "ingatan.json";
const MAKS_INGATAN = 14;

const muatIngatan = (): Map<string, string[]> => {
  const raw = muatJson<Record<string, unknown>>(FILE_INGATAN, {});
  return new Map(
    Object.entries(raw).map(([chatId, daftar]) => [
      chatId,
      Array.isArray(daftar) ? daftar.map(String).slice(-MAKS_INGATAN) : [],
    ])
  );
};

export const ingatan = muatIngatan();
export const simpanIngatan = () =>
  simpanJson(FILE_INGATAN, Object.fromEntries(ingatan));

const stempelWaktuWIB = () => {
  const { tanggal, jam } = infoWaktuWIB();
  const [, bl, tg] = tanggal.split("-");
  return `${tg}/${bl} ${jam}`;
};

export const ingat = (chatId: string, siapa: string, isi: string) => {
  const bersih = isi.trim();
  if (!bersih) return;
  const daftar = ingatan.get(chatId) ?? [];
  daftar.push(`[${stempelWaktuWIB()}] ${siapa}: ${bersih.slice(0, 1000)}`);
  ingatan.set(chatId, daftar.slice(-MAKS_INGATAN));
  simpanIngatan();
};

export interface PesanRiwayat {
  role: "user" | "assistant";
  content: string;
}

// Konversi ingatan.json menjadi riwayat multi-turn role user/assistant
// (tetap kompatibel dengan baris lama tanpa timestamp [DD/MM HH:MM])
export const konversiRiwayatKePesan = (chatId: string): PesanRiwayat[] => {
  const daftar = ingatan.get(chatId) ?? [];
  const hasil: PesanRiwayat[] = [];

  for (const baris of daftar) {
    const cocok = baris.match(/^(?:\[[^\]]+\]\s*)?([^:]+):\s*([\s\S]+)$/);
    const role: "user" | "assistant" =
      cocok && cocok[1].trim().toLowerCase() === "bot" ? "assistant" : "user";
    const teks = role === "assistant" && cocok ? cocok[2].trim() : baris.trim();
    if (!teks) continue;

    const terakhir = hasil[hasil.length - 1];
    if (terakhir && terakhir.role === role) {
      terakhir.content += `\n${teks}`;
    } else {
      hasil.push({ role, content: teks });
    }
  }

  return hasil;
};

// ==========================================
// 3. CATATAN PENTING (catatan.json)
// ==========================================
export const FILE_CATATAN = "catatan.json";
const MAKS_CATATAN = 15;
export const catatanMap: Record<string, string[]> = muatJson(FILE_CATATAN, {});

export const tambahCatatan = (chatId: string, isi: string) => {
  const bersih = isi.trim();
  if (!bersih) return;
  const daftar = catatanMap[chatId] ?? [];
  const tgl = infoWaktuWIB().tanggal;
  const item = `[${tgl}] ${bersih.slice(0, 300)}`;
  if (!daftar.includes(item)) {
    daftar.push(item);
    catatanMap[chatId] = daftar.slice(-MAKS_CATATAN);
    simpanJson(FILE_CATATAN, catatanMap);
  }
};

// ==========================================
// 4. LOG AKTIVITAS HARIAN (aktivitas-harian.json)
// ==========================================
export interface LogAktivitas {
  tanggal: string;
  waktu: string;
  chatId: string;
  pengirim: string;
  peran: string;
  pesan: string;
  perluOwner: boolean;
}

const FILE_LOG = "aktivitas-harian.json";
let logHarian: LogAktivitas[] = muatJson(FILE_LOG, []);

export const catatAktivitas = (
  chatId: string,
  pengirim: string,
  peran: string,
  pesan: string,
  perluOwner = false
) => {
  const { tanggal, jam } = infoWaktuWIB();
  logHarian = logHarian.filter(
    (l) => l.tanggal >= tanggal || logHarian.length <= 100
  );
  logHarian.push({
    tanggal,
    waktu: jam,
    chatId,
    pengirim,
    peran,
    pesan: pesan.slice(0, 200),
    perluOwner,
  });
  if (logHarian.length > 200) logHarian = logHarian.slice(-200);
  simpanJson(FILE_LOG, logHarian);
};

export const buatTeksRekap = (): string | null => {
  const { tanggal, label } = infoWaktuWIB();
  const hariIni = logHarian.filter((l) => l.tanggal === tanggal);
  if (hariIni.length === 0) return null;

  const penting = hariIni.filter((l) => l.perluOwner);
  const perPengirim = new Map<string, LogAktivitas[]>();
  for (const item of hariIni) {
    const kunci = `${item.pengirim} (${item.peran})`;
    const list = perPengirim.get(kunci) ?? [];
    list.push(item);
    perPengirim.set(kunci, list);
  }

  const barisRingkasan = [...perPengirim.entries()].map(([nama, daftar]) => {
    const terakhir = daftar[daftar.length - 1];
    return `- ${nama}: ${daftar.length} pesan (terakhir jam ${terakhir.waktu}: "${terakhir.pesan}")`;
  });

  let teks = `Rekap harian (${label})\nTotal chat masuk: ${hariIni.length}\n\nRingkasan per kontak:\n${barisRingkasan.join("\n")}`;
  if (penting.length > 0) {
    const barisPenting = penting.map(
      (p) => `- [${p.waktu}] ${p.pengirim}: "${p.pesan}"`
    );
    teks += `\n\nButuh perhatian pemilik:\n${barisPenting.join("\n")}`;
  }
  return teks;
};
