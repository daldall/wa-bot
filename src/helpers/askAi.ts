import { Client, Message } from "@open-wa/wa-automate";
import { logWithColor } from "../utils/logger";
import { sendTextMessage } from "../utils/sender";
import openaiClient from "../utils/openai";

type Pesan = { role: "user" | "assistant"; content: string };
const ingatan = new Map<string, Pesan[]>();

const askAi = async (client: Client, message: Message) => {
  const prompt = message.body.split(" ").slice(1).join(" ");
  if (!prompt) return;

  const riwayat = ingatan.get(message.chatId) ?? [];
  const tanya: Pesan = { role: "user", content: prompt };

  try {
    const hasil = await openaiClient.chat.completions.create({
      model: "gemini-3.5-flash-lite",
      messages: [
        {
          role: "system",
          content:
            "Jawab dalam bahasa penanya, singkat dan jelas. Kamu asisten AI, jangan berjanji atau menyetujui apa pun atas nama pemilik nomor.",
        },
        ...riwayat,
        tanya,
      ],
    });
    const jawab = hasil.choices[0].message.content;
    if (jawab) {
      // Simpan 10 pesan terakhir
      ingatan.set(
        message.chatId,
        [...riwayat, tanya, { role: "assistant" as const, content: jawab }].slice(-10)
      );
    }
    await sendTextMessage(client, message.chatId, jawab || "Coba lagi ya.");
  } catch (error) {
    logWithColor.red(String(error));
    await sendTextMessage(client, message.chatId, "AI sedang sibuk, coba lagi.");
  }
};

export default askAi;