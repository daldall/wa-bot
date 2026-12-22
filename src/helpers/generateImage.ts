import "dotenv/config";
import { Client, Message } from "@open-wa/wa-automate";
import { logWithColor } from "../utils/logger";
import { sendTextMessage } from "../utils/sender";
import openaiClient from "../utils/openai";

/**
 * Membuat gambar dari prompt, hasilnya berupa data URL.
 * @param {string} prompt Deskripsi gambar.
 */
const generateImage = async (prompt: string) => {
  try {
    const response = await openaiClient.images.generate({
      model: "gpt-image-2.6-flare",
      prompt,
      size: "1024x1024",
      quality: "low",
      n: 1,
    });

    const b64 = response.data?.[0]?.b64_json;
    return b64 ? `data:image/png;base64,${b64}` : undefined;
  } catch (error) {
    logWithColor.red(String(error));
  }
};

/**
 * Membuat gambar lalu mengirimnya ke chat WhatsApp.
 * @param {Client} client Client WhatsApp.
 * @param {Message} message Pesan dari pengirim.
 */
const killArtists = async (client: Client, message: Message) => {
  const prompt = message.body.split(" ").slice(1).join(" ");
  try {
    const response = await generateImage(prompt);

    if (response) {
      await client.sendImage(message.chatId, response, "art.png", prompt);
    } else {
      await sendTextMessage(client, message.chatId, "Gagal membuat gambar");
    }
  } catch (error) {
    logWithColor.red(String(error));
  }
};

export default killArtists;