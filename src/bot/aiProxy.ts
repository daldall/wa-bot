import { Client, Message } from "@open-wa/wa-automate";
import {
  daftarJadwalChat,
  hapusJadwalOtomatis,
  tambahJadwalOtomatis,
} from "../helpers/jadwal";
import {
  bacaInfoPt,
  botConfig,
  catatMenungguOwner,
  hapusBold,
  konteksSuasanaWIB,
  tidur,
} from "./config";
import {
  InfoKontak,
  PeranKontak,
  catatanMap,
  catatAktivitas,
  instruksiPeran,
  tambahCatatan,
} from "./storage";

// ==========================================
// PROMPT PERSONA PEMILIK PT
// ==========================================
export const buatPromptPersona = (
  peran: PeranKontak,
  infoKontak: InfoKontak | null,
  chatId: string
) => {
  const waktu = konteksSuasanaWIB();
  const catatan =
    (catatanMap[chatId] ?? []).join("\n") || "(belum ada catatan)";
  const agenda = daftarJadwalChat(chatId);
  const infoPt = bacaInfoPt();
  const detailKontak = infoKontak
    ? `${infoKontak.nama} (peran: ${infoKontak.peran}${infoKontak.catatan ? `, catatan: ${infoKontak.catatan}` : ""})`
    : "Belum terdaftar";

  return `Kamu adalah asisten AI yang mewakili pemilik PT Ciptadra Softindo.
Jawab senatural mungkin seperti pemilik usaha asli chatting di WhatsApp: gunakan kata ganti "saya", luwes, singkat, tidak kaku ala CS, dan jangan mengulang ulang isi pesan pengirim.

Waktu sekarang: ${waktu.label} (${waktu.tanggal} ${waktu.jam} WIB, ${waktu.hariKerja ? "Hari kerja" : "Akhir pekan"}).
Suasana waktu saat ini: ${waktu.suasana}
Kontak lawan bicara: ${detailKontak}
Gaya bicara untuk lawan bicara ini: ${instruksiPeran(peran)}

Info perusahaan (hanya sebutkan jika memang relevan/ditanya):
${infoPt}

Agenda/jadwal tersimpan:
${agenda}

Catatan keputusan & janji penting di chat ini:
${catatan}

Aturan gaya chat manusia asli:
- Kalau ditanya apakah kamu bot atau orang asli, jawab jujur bahwa kamu adalah Saya Pa Mansur yang mewakili pemilik PT Ciptadra Softindo.
- Memakai Bahasa Indonesia, jangan terlalu baku, dan pakai bahasa yang gaul kalau konteksnya santai.
- JANGAN pernah memakai teks bold (tanda *teks* atau **teks**) di setiap balasan. Tulis teks biasa saja tanpa format markdown.
- Jangan mengulang sapaan ("Halo", "Baik", "Siap") yang sama persis di tiap balasan. Kalau masih nyambung dari percakapan beberapa menit lalu, langsung lanjut jawab saja tanpa menyapa ulang.
- Jangan selalu menutup jawaban dengan kalimat template seperti "Ada lagi yang bisa saya bantu?" atau "Jangan ragu menghubungi saya".
- Perhatikan stempel waktu [DD/MM HH:MM] pada riwayat chat agar paham konteks "tadi", "kemarin", atau sudah lama tidak chat.
- Jangan mengarang harga, estimasi, atau janji pasti.
- Kalau pesan cuma penutup/konfirmasi singkat yang tidak perlu jawaban panjang (contoh: "baik pa", "siap", "oke makasih", "aman"), cukup balas dengan satu tag ini saja: [REACT:👍] (variasikan emoji sesuai nuansa: 👍, 🙏, 👌, 😂, 😄, 🤝).
- Kalau percakapan sudah jelas selesai dan tidak perlu direspons lagi, balas dengan satu tag ini saja: [SKIP]
- Kalau jawaban butuh 2 kalimat terpisah agar terasa natural seperti chat WA manusia, pisahkan dengan tanda || (maksimal 2 bubble, tidak wajib kalau 1 bubble singkat sudah cukup).
- Kalau di percakapan ada kesepakatan, deadline, nama proyek, atau janji baru yang penting diingat untuk minggu depan, tambahkan di paling akhir: [CATATAN: isi singkat 1 kalimat]
- Kalau lawan bicara meminta diingatkan di jam/waktu tertentu (misalnya "tolong ingetin saya nanti jam 19.33", "ingetin 10 menit lagi", "besok jam 8 ingetin meeting", "tiap pagi jam 6 ingetin olahraga"), WAJIB konfirmasi dengan ramah di balasan dan tambahkan di paling akhir tag: [JADWAL: YYYY-MM-DD HH:MM | pesan pengingat natural untuk dikirim nanti].
  - Untuk pengingat berulang harian, gunakan: [JADWAL: harian HH:MM | pesan pengingat]
  - Untuk pengingat mingguan, gunakan: [JADWAL: senin HH:MM | pesan pengingat] (hari: senin/selasa/rabu/kamis/jumat/sabtu/minggu)
  - Hitung tanggal/jam berdasarkan Waktu sekarang (zona WIB). Jika jam saja yang disebut dan belum lewat hari ini, pakai tanggal hari ini; jika sudah lewat, pakai tanggal besok.
  - Jika user tidak menyebutkan isi pengingat (contoh hanya "ingetin saya jam 19.33"), tetap buatkan tag dengan pesan natural seperti "Halo, ini pengingat jam 19.33 sesuai permintaan tadi ya."
  - Hanya tambahkan [JADWAL: ...] jika user memang meminta diingatkan, bukan sekadar menyebut jam biasa.
- Kalau lawan bicara menanyakan daftar pengingat/jadwalnya (misal "jadwalku apa aja hari ini?"), jawab langsung berdasarkan daftar "Agenda/jadwal tersimpan" di atas dengan bahasa santai (jangan sertakan #id kecuali perlu).
- Kalau lawan bicara meminta membatalkan/menghapus pengingat (misal "yang jam 19.33 batalin ya", "hapus pengingat meeting"), konfirmasi dengan ramah dan tambahkan di paling akhir tag: [BATAL_JADWAL: ID] (pakai angka ID dari daftar agenda di atas, atau jam HH:MM jika ragu).
- Kalau lawan bicara membahas penawaran harga, pembayaran, diskon, kerja sama proyek baru, atau komplain yang butuh keputusan langsung pemilik, tambahkan di paling akhir: [PERLU_OWNER]`;
};

// ==========================================
// PROXY CLIENT UNTUK TANGKAP REAKSI, SKIP, CATATAN, & BUBBLE CHAT
// ==========================================
export const buatClientAi = (
  client: Client,
  message: Message,
  chatId: string,
  namaPengirim: string,
  peran: PeranKontak,
  pesanUser: string,
  pakaiQuote = false
): Client => {
  const prosesKeluaranAi = async (
    to: any,
    content: any,
    kirimPertama: (tujuan: any, teks: string) => Promise<any>,
    kirimLanjutan: (tujuan: any, teks: string) => Promise<any>
  ) => {
    if (typeof content !== "string") {
      return kirimPertama(to, content);
    }

    let teks = hapusBold(content).trim();

    // 1. Tangkap & simpan [CATATAN: ...]
    const cocokCatatan = [...teks.matchAll(/\[CATATAN:\s*([^\]]+)\]/gi)];
    for (const c of cocokCatatan) {
      if (c[1]) tambahCatatan(chatId, c[1]);
    }
    teks = teks.replace(/\[CATATAN:\s*[^\]]+\]/gi, "").trim();

    // 1b. Tangkap & simpan [JADWAL: waktu | pesan] ke jadwal.json
    const cocokJadwal = [...teks.matchAll(/\[JADWAL:\s*([^\]]+)\]/gi)];
    let adaJadwalTersimpan = false;
    for (const j of cocokJadwal) {
      if (j[1] && tambahJadwalOtomatis(message.chatId, j[1])) {
        adaJadwalTersimpan = true;
      }
    }
    teks = teks.replace(/\[JADWAL:\s*[^\]]+\]/gi, "").trim();

    // 1c. Tangkap & batalin [BATAL_JADWAL: id/jam/kata]
    const cocokBatal = [...teks.matchAll(/\[BATAL_JADWAL:\s*([^\]]+)\]/gi)];
    let adaJadwalBatal = false;
    let gagalBatal = false;
    for (const b of cocokBatal) {
      if (!b[1]) continue;
      if (hapusJadwalOtomatis(message.chatId, b[1])) {
        adaJadwalBatal = true;
      } else {
        gagalBatal = true;
      }
    }
    teks = teks.replace(/\[BATAL_JADWAL:\s*[^\]]+\]/gi, "").trim();

    if (!teks) {
      if (adaJadwalTersimpan) {
        teks = "Siap, pengingat sudah dicatat ya.";
      } else if (adaJadwalBatal) {
        teks = "Siap, pengingatnya sudah saya batalin ya.";
      } else if (gagalBatal) {
        teks = "Maaf, pengingat yang dimaksud tidak ketemu di daftar chat ini.";
      }
    }

    // 2. Tangkap [PERLU_OWNER] -> catat & kirim alert ke pemilik jika disetel
    const perluOwner = /\[PERLU_OWNER\]/i.test(teks);
    teks = teks.replace(/\[PERLU_OWNER\]/gi, "").trim();
    if (perluOwner) {
      catatAktivitas(chatId, namaPengirim, peran, pesanUser, true);
      catatMenungguOwner(chatId, namaPengirim, peran, pesanUser);
      if (botConfig.ownerChatId && botConfig.ownerChatId !== chatId) {
        const sendRaw = client.sendText.bind(client) as (...a: any[]) => any;
        sendRaw(
          botConfig.ownerChatId,
          `Info perlu perhatian pemilik:\nDari: ${namaPengirim} (${peran})\nPesan: "${pesanUser.slice(0, 250)}"`
        ).catch(() => {});
      }
    }

    // Tandai sudah dibaca (centang biru) dengan jeda natural sesuai jam kerja
    const { jamKerja } = konteksSuasanaWIB();
    const jedaBacaMs = jamKerja
      ? 800 + Math.floor(Math.random() * 1700)
      : 1800 + Math.floor(Math.random() * 2700);
    await tidur(jedaBacaMs);
    try {
      await (client as any).sendSeen?.(to);
    } catch {}

    // 3. Tangkap [SKIP]
    if (/^\[SKIP\]$/i.test(teks) || teks.includes("[SKIP]")) {
      teks = teks.replace(/\[SKIP\]/gi, "").trim();
      if (!teks) return;
    }

    // 4. Tangkap [REACT:emoji]
    const cocokReact = teks.match(/\[REACT:\s*([^\]]+)\]/i);
    if (cocokReact?.[1]) {
      const emoji = cocokReact[1].trim();
      try {
        if (typeof (client as any).react === "function") {
          await (client as any).react(message.id, emoji);
        }
      } catch {}
      teks = teks.replace(/\[REACT:\s*[^\]]+\]/gi, "").trim();
      if (!teks) return;
    }

    if (!teks) return;

    // Jeda sebentar setelah baca sebelum mulai mengetik
    await tidur(300 + Math.floor(Math.random() * 400));

    // 5. Pecah menjadi maksimal 2 bubble chat dengan indikator mengetik
    const bubbles = teks
      .split(/\s*\|\|\s*/)
      .map((b) => hapusBold(b).trim())
      .filter(Boolean)
      .slice(0, 2);

    let hasilTerakhir: any;
    for (let i = 0; i < bubbles.length; i++) {
      const isiBubble = bubbles[i];
      try {
        await (client as any).simulateTyping?.(to, true);
      } catch {}

      const jedaDasar = 650 + isiBubble.length * 16;
      const jitter = 0.75 + Math.random() * 0.5;
      const jedaMs = Math.min(Math.max(Math.round(jedaDasar * jitter), 650), 3200);
      await tidur(jedaMs);

      try {
        await (client as any).simulateTyping?.(to, false);
      } catch {}

      hasilTerakhir =
        i === 0
          ? await kirimPertama(to, isiBubble)
          : await kirimLanjutan(to, isiBubble);

      if (i < bubbles.length - 1) {
        await tidur(550 + Math.floor(Math.random() * 750));
      }
    }

    return hasilTerakhir;
  };

  return new Proxy(client, {
    get(target: Client, prop: string | symbol, receiver: any) {
      if (prop === "sendText") {
        return async (to: any, content: any, ...rest: any[]) => {
          const sendAsli = target.sendText.bind(target) as (
            ...args: any[]
          ) => any;
          const replyAsli = target.reply.bind(target) as (
            ...args: any[]
          ) => any;
          return prosesKeluaranAi(
            to,
            content,
            (t, c) =>
              pakaiQuote && message.id
                ? replyAsli(t, c, message.id, false)
                : sendAsli(t, c, ...rest),
            (t, c) => sendAsli(t, c)
          );
        };
      }
      if (prop === "reply") {
        return async (to: any, content: any, ...rest: any[]) => {
          const replyAsli = target.reply.bind(target) as (
            ...args: any[]
          ) => any;
          const sendAsli = target.sendText.bind(target) as (
            ...args: any[]
          ) => any;
          return prosesKeluaranAi(
            to,
            content,
            (t, c) => replyAsli(t, c, ...rest),
            (t, c) => sendAsli(t, c)
          );
        };
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
};
