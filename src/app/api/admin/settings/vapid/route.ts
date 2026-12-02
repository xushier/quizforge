import { ok, requireApiAdmin } from "@/lib/api";
import { generateVapidKeys } from "@/lib/notify";
import { setSettings } from "@/lib/settings";

export async function POST() {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;

  const keys = generateVapidKeys();
  await setSettings({
    "webpush.publicKey": keys.publicKey,
    "webpush.privateKey": keys.privateKey,
  });
  return ok({ publicKey: keys.publicKey });
}
