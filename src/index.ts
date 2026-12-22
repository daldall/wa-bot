import fs from "fs";
import {
  Client,
  Message,
  create as createWAClient,
} from "@open-wa/wa-automate";
import askAi from "./helpers/askAi";
import { bacaFile, bisaDibaca } from "./helpers/bacaFile";
import { jalankanJadwal, perintahJadwal } from "./helpers/jadwal";
import isCommand from "./utils/isCommand";
import { logWithColor } from "./utils/logger";
import { commands } from "./utils/userCommands";

const disabledCommands = ["!dox", "!open_sesame", "!spam"];
const jadwalCommands = ["!jadwal", "!listjadwal", "!batal"];
const allowedChats: string[] = [
  "6281289980562@c.us",
  "150401550676184@lid",
];
const lastReply = new Map<string, number>();
const FILE_OFF = "off.flag";

const MENU = `Halo! 👋 Saya asisten otomatis (AI).
Ini yang bisa saya bantu:

1️⃣ *Tanya apa saja*
Langsung ketik pertanyaannya.
👉 _apa itu website?_

2️⃣ *Jelaskan foto atau PDF*
Kirim filenya, tulis pertanyaan di keterangan.
👉 _rangkum isi dokumen ini_

3️⃣ *Buat stiker*
Kirim foto, tulis keterangan:
👉 _stiker_

4️⃣ *Pasang pengingat* ⏰
Saya kirim pesannya ke chat ini sesuai jam.
Salin contoh, lalu ganti jam dan isinya.

Sekali saja:
👉 !jadwal 19:00 ikut meeting

Setiap hari:
👉 !jadwal harian 06:00 bangun pagi

Setiap Senin:
👉 !jadwal senin 09:00 rapat mingguan

Tanggal tertentu (tahun-bulan-tanggal):
👉 !jadwal 2026-12-25 08:00 selamat natal

_19:00 artinya jam 7 malam._

5️⃣ *Cek pengingat*
👉 !listjadwal

6️⃣ *Hapus pengingat*
👉 !batal 1
_(angka sesuai nomor di daftar)_

Ketik *menu* kapan saja untuk melihat ini lagi.`;

const MENU_PEMILIK = `${MENU}

🔒 *Khusus pemilik*
!askai pertanyaan
!stickerify (balas gambar)
!baca (balas gambar/PDF)
!off = matikan balasan otomatis
!on = nyalakan lagi`;

const bootstrap = (client: Client) => {
  logWithColor.green("BOT SIAP");
  jalankanJadwal(client);

  client.onAnyMessage(async (message: Message) => {
    const media = message.type === "image" || message.type === "document";
    if (message.type !== "chat" && !media) return;
    const teks = (media ? message.caption : message.body) || "";
    const [cmd] = teks.split(" ");
    const kata = teks.trim().toLowerCase();

    if (message.fromMe) {
      if (disabledCommands.includes(cmd)) return;
      if (kata === "!menu" || kata === "!bantuan") {
        await client.sendText(message.chatId, MENU_PEMILIK);
      } else if (kata === "!off") {
        fs.writeFileSync(FILE_OFF, "");
        await client.sendText(message.chatId, "Balasan otomatis mati.");
      } else if (kata === "!on") {
        if (fs.existsSync(FILE_OFF)) fs.unlinkSync(FILE_OFF);
        await client.sendText(message.chatId, "Balasan otomatis nyala.");
      } else if (jadwalCommands.includes(cmd)) {
        await perintahJadwal(client, message);
      } else if (cmd === "!baca") {
        const target = media ? message : (message.quotedMsg as Message);
        if (target && bisaDibaca(target)) {
          await bacaFile(client, message.chatId, target, teks.slice(6));
        }
      } else if (isCommand(cmd)) {
        await commands[cmd as keyof typeof commands].function(client, message);
      }
      return;
    }

    if (message.isGroupMsg) return;
    if (!allowedChats.includes(message.from)) return;

    if (["menu", "!menu", "!bantuan"].includes(kata)) {
      await client.sendText(message.chatId, MENU);
      return;
    }
    if (jadwalCommands.includes(cmd)) {
      await perintahJadwal(client, message);
      return;
    }
    if (teks.startsWith("!") || fs.existsSync(FILE_OFF)) return;

    const now = Date.now();
    if (now - (lastReply.get(message.from) ?? 0) < 10000) return;
    lastReply.set(message.from, now);

    if (media) {
      if (!bisaDibaca(message)) return;
      if (message.type === "image" && kata === "stiker") {
        const gambar = String(await client.decryptMedia(message));
        await client.sendImageAsSticker(message.chatId, gambar);
      } else {
        await bacaFile(client, message.chatId, message, teks);
      }
    } else {
      await askAi(client, { ...message, body: `!askai ${teks}` });
    }
  });
};

createWAClient({
  useChrome: true,
  deleteSessionDataOnLogout: true,
  headless: false,
  authTimeout: 0,
  qrTimeout: 0,
})
  .then((client) => bootstrap(client))
  .catch((err) => logWithColor.red(String(err)));