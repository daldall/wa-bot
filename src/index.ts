import { Client, create as createWAClient } from "@open-wa/wa-automate";
import { hapusBold, tambahIdBot } from "./bot/config";
import { tanganiPesan } from "./bot/handlers";
import { mulaiProaktif } from "./bot/proaktif";
import { jalankanJadwal } from "./helpers/jadwal";
import { logWithColor } from "./utils/logger";

const bootstrap = (client: Client) => {
  // Pastikan semua balasan sendText dan reply bebas dari teks bold
  const originalSendText = client.sendText.bind(client) as (
    ...args: any[]
  ) => any;
  client.sendText = ((to: any, content: any, ...rest: any[]) =>
    originalSendText(
      to,
      typeof content === "string" ? hapusBold(content) : content,
      ...rest
    )) as typeof client.sendText;

  const originalReply = client.reply.bind(client) as (...args: any[]) => any;
  client.reply = ((to: any, content: any, ...rest: any[]) =>
    originalReply(
      to,
      typeof content === "string" ? hapusBold(content) : content,
      ...rest
    )) as typeof client.reply;

  logWithColor.green("BOT SIAP");
  jalankanJadwal(client);
  mulaiProaktif(client);

  // Kumpulkan nomor HP & LID bot sejak awal
  client
    .getHostNumber()
    .then((nomor) => tambahIdBot(nomor))
    .catch(() => {});
  (client as any)
    .getMe?.()
    .then((me: any) => {
      tambahIdBot(me?.wid);
      tambahIdBot(me?.lid);
      tambahIdBot(me?.id);
      tambahIdBot(me?.me?._serialized);
      tambahIdBot(me?.me?.user);
    })
    .catch(() => {});

  client.onAnyMessage((message) => tanganiPesan(client, message));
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
