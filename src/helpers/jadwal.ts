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
let daftar: Jadwal[] = fs.existsSync(FILE)
  ? JSON.parse(fs.readFileSync(FILE, "utf8"))
  : [];
const simpan = () => fs.writeFileSync(FILE, JSON.stringify(daftar));
const format = (w: number) => new Date(w).toLocaleString("id-ID");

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