import fs from "fs";
import { Client, Message } from "@open-wa/wa-automate";
import { tanyaPersonaAi } from "../helpers/askAi";
import { bacaFile, bisaDibaca } from "../helpers/bacaFile";
import { perintahJadwal } from "../helpers/jadwal";
import { adalahAudio, transkripAudio } from "../helpers/transkripAudio";
import isCommand from "../utils/isCommand";
import { logWithColor } from "../utils/logger";
import { commands } from "../utils/userCommands";
import { buatClientAi, buatPromptPersona } from "./aiProxy";
import {
  FILE_OFF,
  FILE_OFF_KLIEN,
  adalahPesanBot,
  aktifkanTakeoverPemilik,
  allowedChats,
  allowedGroups,
  angka,
  botConfig,
  catatWaktuChatGrup,
  disabledCommands,
  hapusTakeoverPemilik,
  idBot,
  jadwalCommands,
  offKlien,
  sedangTakeoverPemilik,
  selesaikanMenungguOwner,
  simpanConfig,
  simpanJson,
  tambahIdBot,
} from "./config";
import { MENU, MENU_BOS, MENU_PEMILIK } from "./menus";
import {
  FILE_CATATAN,
  FILE_KONTAK,
  PeranKontak,
  buatTeksRekap,
  cariKontak,
  catatanMap,
  catatAktivitas,
  ingat,
  ingatan,
  kontakMap,
  konversiRiwayatKePesan,
  simpanIngatan,
  tambahCatatan,
} from "./storage";

type QuotedMsg = Message & {
  author?: string;
  from?: string;
  fromMe?: boolean;
  caption?: string;
};

interface BufferPesan {
  items: string[];
  timer: ReturnType<typeof setTimeout>;
  mulai: number;
  client: Client;
  message: Message;
  quoted?: QuotedMsg;
  chatId: string;
  infoKontak: ReturnType<typeof cariKontak>;
  namaPengirim: string;
  peran: PeranKontak;
}

const DEBOUNCE_MS = 2800;
const MAX_TUNGGU_MS = 8000;
const bufferPesan = new Map<string, BufferPesan>();
const pengirimTerakhirGrup = new Map<string, string>();

const prosesBufferAi = async (kunci: string) => {
  const entry = bufferPesan.get(kunci);
  if (!entry) return;
  bufferPesan.delete(kunci);

  const tanya = entry.items.join("\n").trim();
  if (!tanya) return;

  try {
    const riwayatPesan = konversiRiwayatKePesan(entry.chatId);
    const teksReply = (entry.quoted?.body || entry.quoted?.caption || "").trim();
    const namaQuoted = entry.quoted
      ? entry.quoted.fromMe
        ? "Pa Mansur"
        : cariKontak(entry.chatId, entry.quoted.author || entry.quoted.from)
            ?.nama ||
          entry.quoted.sender?.pushname ||
          ""
      : "";
    const konteksReply = teksReply
      ? `\nPesan yang sedang di-reply${namaQuoted ? ` (dari ${namaQuoted})` : ""}: "${teksReply.slice(0, 600)}"\n`
      : "";

    const systemPrompt = buatPromptPersona(
      entry.peran,
      entry.infoKontak,
      entry.chatId
    );
    const userPrompt = `${konteksReply}${entry.namaPengirim}: ${tanya}`.trim();

    ingat(entry.chatId, entry.namaPengirim, tanya);
    catatAktivitas(entry.chatId, entry.namaPengirim, entry.peran, tanya);

    const pengirimKey = String(entry.message.author || entry.message.from);
    const pakaiQuote =
      entry.message.isGroupMsg &&
      pengirimTerakhirGrup.get(entry.chatId) !== pengirimKey;

    const clientAi = buatClientAi(
      entry.client,
      entry.message,
      entry.chatId,
      entry.namaPengirim,
      entry.peran,
      tanya,
      pakaiQuote
    );
    await tanyaPersonaAi(
      clientAi,
      entry.message.chatId,
      systemPrompt,
      userPrompt,
      riwayatPesan
    );
  } catch (err) {
    logWithColor.red(`Gagal memproses buffer pesan AI: ${String(err)}`);
  }
};

const adalahNomorPemilik = (message: Message) => {
  const pengirim = String(message.author || message.from || "");
  if (!pengirim) return false;
  const nomor = angka(pengirim);
  return allowedChats.some(
    (id) => id === pengirim || (nomor.length >= 7 && angka(id) === nomor)
  );
};

export const tanganiPesan = async (client: Client, message: Message) => {
  const media = message.type === "image" || message.type === "document";
  const audio = adalahAudio(message);
  if (message.type !== "chat" && !media && !audio) return;
  const teks = (media ? message.caption : message.body) || "";
  const [cmd] = teks.split(" ");
  const kata = teks.trim().toLowerCase();

  if (message.fromMe) {
    if (audio) return;
    await tanganiPesanPemilik(client, message, media, teks, cmd, kata);
    return;
  }

  // Izinkan nomor pemilik (allowedChats) menjalankan perintah pemilik (!autochat, !menubos, dll.)
  // dari HP pribadinya (termasuk di dalam grup yang diizinkan)
  const bolehDiChatIni = message.isGroupMsg
    ? allowedGroups.includes(message.chatId)
    : allowedChats.includes(message.from);
  if (
    !audio &&
    bolehDiChatIni &&
    adalahNomorPemilik(message) &&
    (teks.trim().startsWith("!") ||
      ["menu_bos", "menubos"].includes(kata) ||
      (!message.isGroupMsg && kata === "menu"))
  ) {
    await tanganiPesanPemilik(client, message, media, teks, cmd, kata);
    return;
  }

  await tanganiPesanMasuk(client, message, media, audio, teks, cmd, kata);
};

const tanganiPesanPemilik = async (
  client: Client,
  message: Message,
  media: boolean,
  teks: string,
  cmd: string,
  kata: string
) => {
  if (disabledCommands.includes(cmd)) return;
  const chatIni = String(message.chatId);
  if (message.fromMe) {
    if (message.author) tambahIdBot(message.author);
    if (message.from) tambahIdBot(message.from);
  }

  // Simpan jawaban bot/pemilik ke ingatan (menu dan perintah dilewati)
  const diizinkan =
    allowedChats.includes(chatIni) || allowedGroups.includes(chatIni);
  if (message.isGroupMsg && allowedGroups.includes(chatIni)) {
    catatWaktuChatGrup(chatIni);
  }
  const adalahMenu =
    teks === MENU || teks === MENU_BOS || teks === MENU_PEMILIK;
  const dariBot = message.fromMe && adalahPesanBot(chatIni, teks);
  const polaPesanSistem =
    /^(!|Balasan otomatis|Ingatan percakapan|Catatan|Kontak|Daftar kontak|Rekap harian|Briefing|Chat ini disetel|Info perlu perhatian|Pengingat|Status auto-chat|Auto-chat)/;

  if (
    message.fromMe &&
    diizinkan &&
    !media &&
    !adalahMenu &&
    !polaPesanSistem.test(teks)
  ) {
    ingat(chatIni, dariBot ? "Bot" : "Pa Mansur", teks);
  }

  // Deteksi balasan manual pemilik asli -> bot auto-diam 15 menit di chat ini & selesaikan alert pending
  if (
    message.fromMe &&
    diizinkan &&
    !dariBot &&
    !adalahMenu &&
    !teks.trim().startsWith("!") &&
    !polaPesanSistem.test(teks)
  ) {
    aktifkanTakeoverPemilik(chatIni);
    selesaikanMenungguOwner(chatIni);
    logWithColor.green(
      `Mode manual pemilik aktif di ${chatIni} (bot diam 15 menit).`
    );
  }

  if (kata === "!id") {
    await client.sendText(message.chatId, String(message.chatId));
  } else if (
    kata === "!menu" ||
    kata === "!bantuan" ||
    (!message.isGroupMsg && kata === "menu")
  ) {
    await client.sendText(message.chatId, MENU_PEMILIK);
  } else if (
    kata === "!menubos" ||
    kata === "!fitur" ||
    kata === "menu_bos" ||
    kata === "menubos"
  ) {
    await client.sendText(message.chatId, MENU_BOS);
  } else if (kata === "!reset") {
    ingatan.delete(chatIni);
    simpanIngatan();
    await client.sendText(
      message.chatId,
      "Ingatan percakapan di chat ini sudah dihapus."
    );
  } else if (kata === "!setowner") {
    botConfig.ownerChatId = chatIni;
    simpanConfig();
    await client.sendText(
      message.chatId,
      message.isGroupMsg
        ? "Chat grup ini disetel sebagai tujuan rekap harian (17:00 WIB) dan alert pemilik. Kalau tidak mau masuk ke grup, jalankan !setowner di chat pribadi Anda."
        : "Chat ini disetel sebagai tujuan rekap harian (17:00 WIB) dan alert pemilik."
    );
  } else if (kata === "!rekap") {
    const rekap = buatTeksRekap();
    await client.sendText(
      message.chatId,
      rekap || "Rekap harian: belum ada chat masuk hari ini."
    );
  } else if (kata === "!briefing on" || kata === "!briefing off") {
    const aktif = kata === "!briefing on";
    botConfig.briefingPagi = aktif;
    if (aktif && message.isGroupMsg) {
      botConfig.briefingGroupId = chatIni;
    }
    simpanConfig();
    await client.sendText(
      message.chatId,
      aktif
        ? "Briefing pagi otomatis aktif (Senin–Jumat jam 09:00 WIB)."
        : "Briefing pagi otomatis dimatikan."
    );
  } else if (cmd.toLowerCase() === "!autochat") {
    const bagian = teks.trim().split(/\s+/);
    const arg = (bagian[1] || "").toLowerCase();
    const labelJam = () =>
      `${botConfig.autoChatMulai}–${botConfig.autoChatSelesai} WIB`;

    if (arg === "on") {
      botConfig.autoChatSepi = true;
      simpanConfig();
      if (message.isGroupMsg) catatWaktuChatGrup(chatIni);
      await client.sendText(
        message.chatId,
        `Auto-chat grup sepi aktif (setiap ${botConfig.autoChatMenit} menit, jam ${labelJam()}).`
      );
    } else if (arg === "off") {
      botConfig.autoChatSepi = false;
      simpanConfig();
      await client.sendText(message.chatId, "Auto-chat grup sepi dimatikan.");
    } else if (arg === "jam") {
      const rentang = (bagian[2] || "").replace(/\./g, ":");
      const cocok = rentang.match(
        /^([01]?\d|2[0-3]):([0-5]\d)\s*-\s*([01]?\d|2[0-3]):([0-5]\d)$/
      );
      if (!cocok) {
        await client.sendText(
          message.chatId,
          "Format jam salah. Contoh: !autochat jam 08:00-23:50"
        );
      } else {
        const [, j1, m1, j2, m2] = cocok;
        botConfig.autoChatMulai = `${j1.padStart(2, "0")}:${m1}`;
        botConfig.autoChatSelesai = `${j2.padStart(2, "0")}:${m2}`;
        simpanConfig();
        await client.sendText(
          message.chatId,
          `Jam aktif auto-chat grup sepi diubah menjadi ${labelJam()}.`
        );
      }
    } else if (/^\d+$/.test(arg)) {
      const menit = Math.min(240, Math.max(1, Number(arg)));
      botConfig.autoChatMenit = menit;
      botConfig.autoChatSepi = true;
      simpanConfig();
      if (message.isGroupMsg) catatWaktuChatGrup(chatIni);
      await client.sendText(
        message.chatId,
        `Auto-chat grup sepi aktif setiap ${menit} menit (jam ${labelJam()}).`
      );
    } else {
      await client.sendText(
        message.chatId,
        `Status auto-chat grup sepi: ${botConfig.autoChatSepi ? "ON" : "OFF"} (${botConfig.autoChatMenit} menit, jam ${labelJam()}).\nPakai: !autochat on | !autochat off | !autochat 30 | !autochat jam 08:00-23:50`
      );
    }
  } else if (cmd.toLowerCase() === "!kontak") {
    const bagian = teks.trim().split(/\s+/);
    const peranInput = (bagian[1] || "").toLowerCase() as PeranKontak;
    const namaInput = bagian[2];
    const catatanInput = bagian.slice(3).join(" ");
    if (!["internal", "klien", "umum"].includes(peranInput) || !namaInput) {
      await client.sendText(
        message.chatId,
        "Kontak format salah. Contoh: !kontak internal Afdal tim website"
      );
    } else {
      kontakMap[chatIni] = {
        nama: namaInput,
        peran: peranInput,
        catatan: catatanInput || undefined,
      };
      simpanJson(FILE_KONTAK, kontakMap);
      await client.sendText(
        message.chatId,
        `Kontak tersimpan: ${namaInput} sebagai ${peranInput}.`
      );
    }
  } else if (kata === "!listkontak") {
    const daftar = Object.entries(kontakMap).map(
      ([id, k]) =>
        `- ${k.nama} (${k.peran})${k.catatan ? ` - ${k.catatan}` : ""} [${angka(id)}]`
    );
    await client.sendText(
      message.chatId,
      daftar.length
        ? `Daftar kontak:\n${daftar.join("\n")}`
        : "Daftar kontak masih kosong."
    );
  } else if (cmd.toLowerCase() === "!catat") {
    const isiCatatan = teks.slice(6).trim();
    if (!isiCatatan) {
      await client.sendText(
        message.chatId,
        "Catatan kosong. Contoh: !catat deadline website Jumat sore"
      );
    } else {
      tambahCatatan(chatIni, isiCatatan);
      await client.sendText(message.chatId, "Catatan penting tersimpan.");
    }
  } else if (kata === "!catatan") {
    const daftar = catatanMap[chatIni] ?? [];
    await client.sendText(
      message.chatId,
      daftar.length
        ? `Catatan chat ini:\n${daftar.map((c, i) => `${i + 1}. ${c}`).join("\n")}`
        : "Catatan chat ini masih kosong."
    );
  } else if (kata === "!hapuscatatan") {
    delete catatanMap[chatIni];
    simpanJson(FILE_CATATAN, catatanMap);
    await client.sendText(message.chatId, "Catatan chat ini sudah dihapus.");
  } else if (kata === "!off") {
    fs.writeFileSync(FILE_OFF, "");
    await client.sendText(message.chatId, "Balasan otomatis mati.");
  } else if (kata === "!on") {
    if (fs.existsSync(FILE_OFF)) fs.unlinkSync(FILE_OFF);
    hapusTakeoverPemilik(chatIni);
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
};

const tanganiPesanMasuk = async (
  client: Client,
  message: Message,
  media: boolean,
  audio: boolean,
  teksAwal: string,
  cmd: string,
  kata: string
) => {
  if (message.isGroupMsg) {
    if (!allowedGroups.includes(message.chatId)) return;
    catatWaktuChatGrup(String(message.chatId));
  } else if (!allowedChats.includes(message.from)) return;

  if (!audio) {
    if (
      ["!menu", "!bantuan"].includes(kata) ||
      (!message.isGroupMsg && kata === "menu")
    ) {
      await client.sendText(message.chatId, MENU);
      return;
    }
    if (kata === "!off" || kata === "!on") {
      if (kata === "!off") offKlien.add(message.from);
      else offKlien.delete(message.from);
      fs.writeFileSync(FILE_OFF_KLIEN, JSON.stringify([...offKlien]));
      await client.sendText(
        message.chatId,
        kata === "!off"
          ? "Balasan otomatis dimatikan. Ketik !on untuk menyalakan lagi."
          : "Balasan otomatis dinyalakan."
      );
      return;
    }
    if (jadwalCommands.includes(cmd)) {
      await perintahJadwal(client, message);
      return;
    }
    if (teksAwal.startsWith("!")) return;
  }

  if (fs.existsSync(FILE_OFF)) return;
  if (offKlien.has(message.from)) return;

  const quoted = (message.quotedMsg || (message as any).quotedMsgObj) as
    | QuotedMsg
    | undefined;

  const chatId = String(message.chatId);
  const pengirimKey = String(message.author || message.from);
  if (message.isGroupMsg) {
    pengirimTerakhirGrup.set(chatId, pengirimKey);
  }

  // Jika pemilik asli baru membalas manual di chat ini, catat saja tanpa menyela
  if (sedangTakeoverPemilik(chatId)) {
    const infoKontak = cariKontak(chatId, message.author || message.from);
    const namaPengirim =
      infoKontak?.nama ||
      (message.isGroupMsg
        ? message.sender?.pushname || message.sender?.formattedName || "Anggota"
        : message.sender?.pushname || "Pengguna");
    if (!media && !audio && teksAwal.trim()) {
      ingat(chatId, namaPengirim, teksAwal);
    }
    return;
  }

  const bufferKey = `${chatId}::${pengirimKey}`;
  const adaBufferAktif = !media && bufferPesan.has(bufferKey);

  // Di grup, voice note hanya ditranskrip bila me-reply atau men-tag bot
  if (audio && message.isGroupMsg) {
    const direplyAudio = Boolean(
      quoted &&
        (quoted.fromMe ||
          (quoted.author && idBot.has(angka(quoted.author))) ||
          (quoted.from && idBot.has(angka(quoted.from))))
    );
    const mentionedAudio = (message.mentionedJidList ?? []).map(String);
    const ditagAudio = mentionedAudio.some((id) => idBot.has(angka(id)));
    if (!direplyAudio && !ditagAudio && !adaBufferAktif) return;
  }

  let teks = teksAwal;
  if (audio) {
    const transkrip = await transkripAudio(client, message);
    if (!transkrip) return;
    teks = transkrip;
  }

  // Di grup: balas kalau diawali "bot", menyebut "pak mansur"/"pa mansur", me-reply bot, men-tag bot, @all,
  // atau jika pengirim sedang dalam jeda gabung pesan beruntun (debounce)
  let tanya = teks;
  if (message.isGroupMsg) {
    const dipanggil = /^bot\b/i.test(teks);
    const sebutMansur = /\b(?:pak|pa|p\.?)\s*mansur\b/i.test(teks);
    const direply = Boolean(
      quoted &&
        (quoted.fromMe ||
          (quoted.author && idBot.has(angka(quoted.author))) ||
          (quoted.from && idBot.has(angka(quoted.from))))
    );

    const mentioned = (message.mentionedJidList ?? []).map(String);
    const ditag =
      mentioned.some((id) => idBot.has(angka(id))) ||
      [...idBot].some((id) => teks.includes(`@${id}`));
    const tagAll =
      /@(all|everyone|semua)\b/i.test(teks) ||
      mentioned.some((id) => /^(all|everyone)$/i.test(angka(id)));

    const alasan: string[] = [];
    if (dipanggil) alasan.push("bot");
    if (sebutMansur) alasan.push("pak mansur");
    if (direply) alasan.push("reply");
    if (ditag) alasan.push("tag");
    if (tagAll) alasan.push("tag all");
    if (adaBufferAktif) alasan.push("debounce");

    if (!alasan.length) {
      return;
    }

    logWithColor.green(
      `[GRUP] Merespons (${alasan.join(", ")}) dari ${message.sender?.pushname || pengirimKey}: "${teks.slice(0, 80)}"`
    );

    tanya = teks
      .replace(/^bot\b[\s,:]*/i, "")
      .replace(/@(all|everyone|semua)\b/gi, "")
      .replace(/@\d+/g, (tag) => (idBot.has(tag.slice(1)) ? "" : tag))
      .trim();
  }
  if (!media && !tanya) return;

  const infoKontak = cariKontak(chatId, message.author || message.from);
  const peran: PeranKontak =
    infoKontak?.peran ?? (message.isGroupMsg ? "internal" : "umum");
  const namaPengirim =
    infoKontak?.nama ||
    (message.isGroupMsg
      ? message.sender?.pushname || message.sender?.formattedName || "Anggota"
      : message.sender?.pushname || "Pengguna");

  if (media) {
    if (!bisaDibaca(message)) return;
    if (message.type === "image" && tanya.trim().toLowerCase() === "stiker") {
      const gambar = String(await client.decryptMedia(message));
      await client.sendImageAsSticker(message.chatId, gambar);
    } else {
      ingat(chatId, namaPengirim, `[Kirim file] ${tanya || "jelaskan file"}`);
      catatAktivitas(
        chatId,
        namaPengirim,
        peran,
        `[Kirim file] ${tanya || "jelaskan file"}`
      );
      await bacaFile(client, message.chatId, message, tanya);
    }
    return;
  }

  const isiPesan = audio ? `[Voice note] ${tanya}` : tanya;
  const sekarang = Date.now();
  const lama = bufferPesan.get(bufferKey);

  if (lama) {
    clearTimeout(lama.timer);
    lama.items.push(isiPesan);
    lama.message = message;
    lama.client = client;
    if (!lama.quoted && quoted) lama.quoted = quoted;
    const sisaMax = Math.max(0, MAX_TUNGGU_MS - (sekarang - lama.mulai));
    const tunda = Math.min(DEBOUNCE_MS, sisaMax);
    lama.timer = setTimeout(() => void prosesBufferAi(bufferKey), tunda);
    return;
  }

  const timer = setTimeout(() => void prosesBufferAi(bufferKey), DEBOUNCE_MS);
  bufferPesan.set(bufferKey, {
    items: [isiPesan],
    timer,
    mulai: sekarang,
    client,
    message,
    quoted,
    chatId,
    infoKontak,
    namaPengirim,
    peran,
  });
};
