import { ok, readJson, requireApiAdmin, fail } from "@/lib/api";
import { getSettings, setSettings } from "@/lib/settings";

const ALLOWED_PREFIXES = ["site.", "practice.", "ai.", "webpush.", "notify."];

export async function GET() {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;
  const settings = await getSettings();
  return ok({ settings });
}

export async function PUT(request: Request) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;

  const body = await readJson<{ values?: Record<string, string> }>(request);
  const values = body.values || {};
  const entries = Object.entries(values).filter(
    ([key, value]) =>
      ALLOWED_PREFIXES.some((prefix) => key.startsWith(prefix)) && typeof value === "string"
  );
  if (entries.length === 0) return fail("没有可保存的配置项");

  await setSettings(Object.fromEntries(entries));
  return ok({ saved: entries.length });
}
