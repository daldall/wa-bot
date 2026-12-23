import { ChatId, Client } from "@open-wa/wa-automate";
import { logWithColor } from "../utils/logger";
import { botConfig, infoWaktuWIB, simpanConfig } from "./config";
import { buatTeksRekap } from "./storage";

export const mulaiProaktif = (client: Client) => {
  setInterval(async () => {
    const { tanggal, jam, hariKerja } = infoWaktuWIB();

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
  }, 60_000);
};
