import "dotenv/config";
import axios from "axios";
import { Client, Message } from "@open-wa/wa-automate";
import { logWithColor } from "../utils/logger";
import openaiClient from "../utils/openai";

const MODEL = "gemini-3.5-flash-lite";
const URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

export const bisaDibaca = (msg: any) =>
  !msg.isViewOnce &&
  (msg.type === "image" || msg.mimetype === "application/pdf");

const bacaGambar = async (dataUrl: string, tanya: string) => {
  const r = await openaiClient.chat.completions.create({
    model: MODEL,
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: tanya },
          { type: "image_url", image_url: { url: dataUrl } },
        ],
      },
    ],
  });
  return r.choices[0].message.content;
};

const bacaPdf = async (data: string, tanya: string) => {
  const res = await axios.post(
    URL,
    {
      contents: [
        {
          parts: [
            { inline_data: { mime_type: "application/pdf", data } },
            { text: tanya },
          ],
        },
      ],
    },
    { headers: { "x-goog-api-key": process.env.GEMINI_API_KEY! } }
  );
  return res.data.candidates?.[0]?.content?.parts
    ?.map((p: any) => p.text || "")
    .join("");
};

export const bacaFile = async (
  client: Client,
  chatId: Message["chatId"],
  media: Message,
  tanya: string
) => {
  try {
    const dataUrl = String(await client.decryptMedia(media));
    const data = dataUrl.split(",")[1];

    if (data.length > 14_000_000) {
      await client.sendText(chatId, "File terlalu besar (maks sekitar 10 MB).");
      return;
    }

    const pertanyaan = tanya || "Jelaskan isi file ini dengan singkat.";
    const jawab =
      media.type === "image"
        ? await bacaGambar(dataUrl, pertanyaan)
        : await bacaPdf(data, pertanyaan);

    await client.sendText(chatId, jawab || "File tidak bisa dibaca.");
  } catch (error: any) {
    logWithColor.red(
      JSON.stringify(error.response?.data ?? error.message ?? String(error))
    );
    await client.sendText(chatId, "Gagal membaca file, coba lagi.");
  }
};