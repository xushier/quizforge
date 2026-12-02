import { prisma } from "@/lib/db";
import { fail, ok, readJson, requireApiUser } from "@/lib/api";

interface SubscriptionBody {
  endpoint?: string;
  keys?: { p256dh?: string; auth?: string };
}

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;

  const body = await readJson<SubscriptionBody>(request);
  if (!body.endpoint || !body.keys?.p256dh || !body.keys?.auth) {
    return fail("订阅信息不完整");
  }

  await prisma.pushSubscription.upsert({
    where: { endpoint: body.endpoint },
    update: {
      userId: auth.user.id,
      p256dh: body.keys.p256dh,
      auth: body.keys.auth,
    },
    create: {
      userId: auth.user.id,
      endpoint: body.endpoint,
      p256dh: body.keys.p256dh,
      auth: body.keys.auth,
    },
  });
  return ok({ ok: true });
}

export async function DELETE(request: Request) {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;

  const body = await readJson<{ endpoint?: string }>(request);
  if (!body.endpoint) return fail("缺少订阅端点");
  await prisma.pushSubscription.deleteMany({
    where: { endpoint: body.endpoint, userId: auth.user.id },
  });
  return ok({ ok: true });
}
