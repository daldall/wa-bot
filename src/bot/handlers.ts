import fs from "fs";
import { Client, Message } from "@open-wa/wa-automate";
import askAi from "../helpers/askAi";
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
  allowedChats,
  allowedGroups,
  angka,
  botConfig,
  disabledCommands,
  idBot,
  jadwalCommands,
  offKlien,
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

const prosesBufferAi = async (kunci: string) => {
  const entry = bufferPesan.get(kunci);
  if (!entry) return;
  bufferPesan.delete(kunci);

  const tanya = entry.items.join("\n").trim();
  if (!tanya) return;

  try {
    const riwayat = (ingatan.get(entry.chatId) ?? []).join("\n");
    const teksReply = (entry.quoted?.body || entry.quoted?.caption || "").trim();
    const konteksReply = teksReply
      ? `\nPesan yang sedang di-reply: "${teksReply.slice(0, 600)}"\n`
      : "";

    const persona = buatPromptPersona(
      entry.peran,
      entry.infoKontak,
      entry.chatId
    );
    const isi = `${persona}

Riwayat percakapan terakhir:
${riwayat || "(belum ada riwayat)"}
${konteksReply}
Pesan terbaru dari ${entry.namaPengirim}: ${tanya}

Instruksi: Jawab pesan terbaru dengan nyambung ke riwayat percakapan, catatan penting, atau pesan yang di-reply. Jangan gunakan format bold (*teks* atau **teks**) sama sekali.`;

    ingat(entry.chatId, entry.namaPengirim, tanya);
    catatAktivitas(entry.chatId, entry.namaPengirim, entry.peran, tanya);

    const clientAi = buatClientAi(
      entry.client,
      entry.message,
      entry.chatId,
      entry.namaPengirim,
      entry.peran,
      tanya
    );
    await askAi(clientAi, { ...entry.message, body: `!askai ${isi}` });
  } catch (err) {
    logWithColor.red(`Gagal memproses buffer pesan AI: ${String(err)}`);
  }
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
  if (message.author) tambahIdBot(message.author);
  if (message.from) tambahIdBot(message.from);

  // Simpan jawaban bot ke ingatan (menu dan perintah dilewati)
  const diizinkan =
    allowedChats.includes(chatIni) || allowedGroups.includes(chatIni);
  const adalahMenu =
    teks === MENU || teks === MENU_BOS || teks === MENU_PEMILIK;
  if (
    diizinkan &&
    !media &&
    !adalahMenu &&
    !/^(!|Balasan otomatis|Ingatan percakapan|Catatan|Kontak|Daftar kontak|Rekap harian|Briefing|Chat ini disetel|Info perlu perhatian)/.test(
      teks
    )
  ) {
    ingat(chatIni, "Bot", teks);
  }

  if (kata === "!id") {
    await client.sendText(message.chatId, String(message.chatId));
  } else if (kata === "!menu" || kata === "!bantuan") {
    await client.sendText(message.chatId, MENU_PEMILIK);
  } else if (kata === "!menubos" || kata === "!fitur") {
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
      "Chat ini disetel sebagai tujuan rekap harian (17:00 WIB) dan alert pemilik."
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
  } else if (!allowedChats.includes(message.from)) return;

  if (!audio) {
    if (["menu", "!menu", "!bantuan"].includes(kata)) {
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

  let teks = teksAwal;
  if (audio) {
    const transkrip = await transkripAudio(client, message);
    if (!transkrip) return;
    teks = transkrip;
  }

  const quoted = (message.quotedMsg || (message as any).quotedMsgObj) as
    | QuotedMsg
    | undefined;

  const chatId = String(message.chatId);
  const pengirimKey = String(message.author || message.from);
  const bufferKey = `${chatId}::${pengirimKey}`;
  const adaBufferAktif = !media && bufferPesan.has(bufferKey);

  // Di grup: balas kalau diawali "bot", menyebut "pak mansur"/"pa mansur", me-reply bot, men-tag bot, tag all,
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
    let tagAll =
      /@(all|everyone|semua)\b/i.test(teks) ||
      mentioned.some((id) => /^(all|everyone)$/i.test(angka(id)));

    // Deteksi tag-all yang men-tag seluruh anggota grup lewat mentionedJidList
    if (
      !dipanggil &&
      !sebutMansur &&
      !direply &&
      !ditag &&
      !tagAll &&
      !adaBufferAktif &&
      mentioned.length >= 3
    ) {
      try {
        const anggota = await (client as any).getGroupMembersId?.(
          message.chatId
        );
        if (
          Array.isArray(anggota) &&
          anggota.length > 0 &&
          mentioned.length >= anggota.length - 1
        ) {
          tagAll = true;
        }
      } catch {}
    }

    if (
      !dipanggil &&
      !sebutMansur &&
      !direply &&
      !ditag &&
      !tagAll &&
      !adaBufferAktif
    ) {
      return;
    }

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
