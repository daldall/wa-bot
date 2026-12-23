import "dotenv/config";
import axios from "axios";
import { Client, Message } from "@open-wa/wa-automate";
import { logWithColor } from "../utils/logger";

const MODEL = "gemini-3.5-flash-lite";
const URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

export const adalahAudio = (msg: any) =>
  !msg.isViewOnce && (msg.type === "ptt" || msg.type === "audio");

export const transkripAudio = async (
  client: Client,
  media: Message
): Promise<string | null> => {
  try {
    const dataUrl = String(await client.decryptMedia(media));
    const [meta, data] = dataUrl.split(",");

    if (!data || data.length > 14_000_000) {
      logWithColor.red("Voice note/audio kosong atau terlalu besar.");
      return null;
    }

    const rawMime =
      media.mimetype || meta?.match(/^data:([^;]+)/)?.[1] || "audio/ogg";
    const mimeType = rawMime.split(";")[0].trim() || "audio/ogg";

    const res = await axios.post(
      URL,
      {
        contents: [
          {
            parts: [
              { inline_data: { mime_type: mimeType, data } },
              {
                text: "Transkripkan isi audio/voice note ini ke teks sesuai bahasa pembicara apa adanya. Hanya tulis hasil transkripsinya saja tanpa komentar atau tanda kutip. Jika tidak ada suara atau tidak jelas, balas kosong.",
              },
            ],
          },
        ],
      },
      { headers: { "x-goog-api-key": process.env.GEMINI_API_KEY! } }
    );

    const hasil = res.data.candidates?.[0]?.content?.parts
      ?.map((p: any) => p.text || "")
      .join("")
      .trim();

    if (!hasil) return null;
    logWithColor.green(`Transkrip audio: ${hasil}`);
    return hasil;
  } catch (error: any) {
    logWithColor.red(
      `Gagal transkrip audio: ${JSON.stringify(error.response?.data ?? error.message ?? String(error))}`
    );
    return null;
  }
};
