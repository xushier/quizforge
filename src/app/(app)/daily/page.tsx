import { getVisibleBanks } from "@/lib/access";
import { getDailyStatus } from "@/lib/daily";
import { requirePageUser } from "@/lib/page";
import { PageHeader } from "@/components/ui/misc";
import { DailyPlanForm } from "./daily-plan-form";

export const dynamic = "force-dynamic";

export default async function DailyPage() {
  const user = await requirePageUser();
  const [status, banks] = await Promise.all([getDailyStatus(user), getVisibleBanks(user)]);

  return (
    <div>
      <PageHeader
        title="每日一练"
        description="按学习计划每天推送固定题量，优先复习到期错题；完成练习自动打卡并累计连续天数"
      />
      <DailyPlanForm
        plan={status.plan}
        banks={banks.map((bank) => ({ id: bank.id, name: bank.name }))}
        today={status.today}
        streak={status.streak}
        dueCount={status.dueCount}
      />
    </div>
  );
}
