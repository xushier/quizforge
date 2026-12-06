import { fail, ok, requireApiUser } from "@/lib/api";
import { createDailyAttempt, getStudyPlan } from "@/lib/daily";

export async function POST() {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;

  const plan = await getStudyPlan(auth.user.id);
  if (!plan.enabled) return fail("每日一练已关闭，请先在学习计划中开启");

  const result = await createDailyAttempt(auth.user);
  if (!result) return fail("暂无可练习的题目，请先配置题库或等待题库授权");
  return ok(result);
}
