import fs from "fs";
import { ChatId, Client } from "@open-wa/wa-automate";
import { buatPesanAutoChatAi } from "../helpers/askAi";
import { daftarJadwalChat } from "../helpers/jadwal";
import { logWithColor } from "../utils/logger";
import {
  FILE_OFF,
  allowedGroups,
  ambilAlertBelumDirespons,
  ambilWaktuChatGrup,
  botConfig,
  catatWaktuChatGrup,
  hapusBold,
  konteksSuasanaWIB,
  sedangTakeoverPemilik,
  simpanConfig,
  tidur,
} from "./config";
import {
  buatTeksRekap,
  catatanMap,
  konversiRiwayatKePesan,
} from "./storage";

const buatPromptAutoChat = (groupId: string) => {
  const waktu = konteksSuasanaWIB();
  const catatan =
    (catatanMap[groupId] ?? []).join("\n") || "(belum ada catatan)";
  const agenda = daftarJadwalChat(groupId);

  return `Kamu adalah asisten AI yang mewakili pemilik PT Ciptadra Softindo (Pa Mansur) di grup WhatsApp internal.
Waktu sekarang: ${waktu.label} (${waktu.tanggal} ${waktu.jam} WIB, ${waktu.hariKerja ? "Hari kerja" : "Akhir pekan"}).
Suasana waktu saat ini: ${waktu.suasana}

Agenda/jadwal tersimpan:
${agenda}

Catatan penting grup ini:
${catatan}

Tugas: Grup sudah sepi selama sekitar ${botConfig.autoChatMenit} menit. Kirim 1 bubble chat singkat (maksimal 1–2 kalimat) yang santai, akrab, dan natural seperti pemilik usaha asli yang ngecek grup — bisa nanyain progres/kendala, nyambungin obrolan terakhir, atau nyapa ringan sesuai jam saat ini.
Aturan:
- Bahasa Indonesia santai ala bos di WA.
- JANGAN pakai format bold (*teks* atau **teks**) atau tag sistem seperti [REACT], [SKIP], [CATATAN], [JADWAL].
- JANGAN mengulang kalimat yang sama persis dengan pesan sebelumnya di riwayat.
- Jangan pakai kalimat template kaku seperti "Apakah ada yang bisa dibantu?".`;
};

const dalamJamAktif = (jam: string, mulai: string, selesai: string) =>
  mulai <= selesai
    ? jam >= mulai && jam < selesai
    : jam >= mulai || jam < selesai;

const jalankanAutoChatSepi = async (client: Client) => {
  const { jam } = konteksSuasanaWIB();
  const mulai = botConfig.autoChatMulai || "08:00";
  const selesai = botConfig.autoChatSelesai || "23:50";
  const jamAktif = dalamJamAktif(jam, mulai, selesai);
  if (!botConfig.autoChatSepi || !jamAktif || fs.existsSync(FILE_OFF)) return;

  const jedaMenit = Math.max(1, Number(botConfig.autoChatMenit) || 30);
  const jedaMs = jedaMenit * 60_000;

  for (const groupId of allowedGroups) {
    if (sedangTakeoverPemilik(groupId)) continue;
    const terakhir = ambilWaktuChatGrup(groupId);
    if (Date.now() - terakhir < jedaMs) continue;

    // Reset timer lebih dulu agar tidak kirim dobel saat AI sedang memproses
    catatWaktuChatGrup(groupId);

    const riwayat = konversiRiwayatKePesan(groupId);
    const hasil = await buatPesanAutoChatAi(
      buatPromptAutoChat(groupId),
      riwayat
    );
    const pesanBersih = hasil
      ? hapusBold(hasil)
          .replace(/\[[^\]]*\]/g, "")
          .trim()
      : "";
    if (!pesanBersih) continue;

    try {
      try {
        await (client as any).simulateTyping?.(groupId, true);
      } catch {}
      await tidur(1000 + Math.floor(Math.random() * 1200));
      try {
        await (client as any).simulateTyping?.(groupId, false);
      } catch {}

      await client.sendText(groupId as ChatId, pesanBersih);
      logWithColor.green(
        `[AUTO-CHAT] Grup ${groupId} sepi ${jedaMenit} menit, mengirim bubble: "${pesanBersih.slice(0, 80)}"`
      );
    } catch (err) {
      logWithColor.red(`Gagal kirim auto-chat grup sepi: ${String(err)}`);
    }
  }
};

export const mulaiProaktif = (client: Client) => {
  // Inisialisasi timer sepi grup saat bot baru menyala agar tidak langsung chat
  for (const groupId of allowedGroups) {
    ambilWaktuChatGrup(groupId);
  }

  setInterval(async () => {
    const { tanggal, jam, hariKerja, jamKerja } = konteksSuasanaWIB();

    // Briefing pagi otomatis untuk grup internal (Senin–Jumat jam 09:00 WIB)
    if (
      hariKerja &&
      jam === "09:00" &&
      botConfig.briefingPagi &&
      botConfig.briefingGroupId &&
      botConfig.terakhirBriefing !== tanggal
    ) {
      botConfig.terakhirBriefing = tanggal;
      simpanConfig();
      try {
        await client.sendText(
          botConfig.briefingGroupId as ChatId,
          "Pagi tim, gimana progres kerjaan hari ini? Kalau ada kendala atau jadwal meeting yang perlu diinfo, kabarin di sini ya."
        );
      } catch (err) {
        logWithColor.red(`Gagal kirim briefing pagi: ${String(err)}`);
      }
    }

    // Rekap sore otomatis ke chat pemilik (jam 17:00 WIB)
    if (
      jam === "17:00" &&
      botConfig.rekapSore &&
      botConfig.ownerChatId &&
      botConfig.terakhirRekap !== tanggal
    ) {
      botConfig.terakhirRekap = tanggal;
      simpanConfig();
      const rekap = buatTeksRekap();
      if (rekap) {
        try {
          await client.sendText(botConfig.ownerChatId as ChatId, rekap);
        } catch (err) {
          logWithColor.red(`Gagal kirim rekap sore: ${String(err)}`);
        }
      }
    }

    // Pengingat ringan jika alert [PERLU_OWNER] belum dibalas manual setelah 2 jam
    if (jamKerja && botConfig.ownerChatId) {
      const tertunda = ambilAlertBelumDirespons();
      for (const item of tertunda) {
        try {
          await client.sendText(
            botConfig.ownerChatId as ChatId,
            `Pengingat: pesan dari ${item.pengirim} (${item.peran}) belum sempat dibalas ya:\n"${item.pesan}"`
          );
        } catch (err) {
          logWithColor.red(`Gagal kirim follow-up owner: ${String(err)}`);
        }
      }
    }

    // Auto-chat santai bila grup sepi selama autoChatMenit (default 30 menit, 08:00–21:00 WIB)
    await jalankanAutoChatSepi(client);
  }, 60_000);
};
