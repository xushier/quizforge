import { fail, ok, requireApiAdmin } from "@/lib/api";
import { saveUpload } from "@/lib/storage";
import { setSettings } from "@/lib/settings";

const MAX_SIZE = 2 * 1024 * 1024;
const ALLOWED = ["image/png", "image/jpeg", "image/webp", "image/svg+xml", "image/gif", "image/x-icon"];

export async function POST(request: Request) {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return fail("请选择 Logo 文件");
  if (file.size > MAX_SIZE) return fail("Logo 不能超过 2MB");
  if (file.type && !ALLOWED.includes(file.type)) {
    return fail("仅支持 PNG、JPG、WEBP、SVG、GIF、ICO 格式");
  }

  const stored = await saveUpload(Buffer.from(await file.arrayBuffer()), file.name || "logo.png", "logo");
  await setSettings({ "site.logo": stored.url });
  return ok({ url: stored.url });
}

export async function DELETE() {
  const auth = await requireApiAdmin();
  if (auth.response) return auth.response;
  await setSettings({ "site.logo": "" });
  return ok({ ok: true });
}
