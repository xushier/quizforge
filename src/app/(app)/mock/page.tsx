import { prisma } from "@/lib/db";
import { requirePageUser } from "@/lib/page";
import { getVisibleBanks } from "@/lib/access";
import { getSettings } from "@/lib/settings";
import { MockConfigForm } from "./mock-config-form";

export const dynamic = "force-dynamic";

export default async function MockPage({ searchParams }: { searchParams: Promise<{ bank?: string }> }) {
  const user = await requirePageUser();
  const query = await searchParams;
  const [banks, settings] = await Promise.all([getVisibleBanks(user), getSettings()]);

  const counts = banks.length
    ? await prisma.question.groupBy({
        by: ["bankId", "type"],
        where: { bankId: { in: banks.map((bank) => bank.id) }, status: "active" },
        _count: { _all: true },
      })
    : [];

  const countMap = new Map<string, Record<string, number>>();
  for (const item of counts) {
    const record = countMap.get(item.bankId) || {};
    record[item.type] = item._count._all;
    countMap.set(item.bankId, record);
  }

  const options = banks
    .map((bank) => ({ id: bank.id, name: bank.name, counts: countMap.get(bank.id) || {} }))
    .filter((bank) => Object.values(bank.counts).some((value) => value > 0));

  const preselect = query.bank && options.some((bank) => bank.id === query.bank) ? [query.bank] : [];

  return (
    <MockConfigForm
      banks={options}
      preselect={preselect}
      defaultShuffleOptions={settings["practice.defaultShuffleOptions"] !== "false"}
    />
  );
}
