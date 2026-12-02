import { ok, requireApiUser } from "@/lib/api";
import { getSettings } from "@/lib/settings";

export async function GET() {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;

  const settings = await getSettings();
  return ok({
    publicKey: settings["webpush.publicKey"] || "",
    enabled: Boolean(settings["webpush.publicKey"] && settings["webpush.privateKey"]),
  });
}
