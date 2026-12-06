import { prisma } from "@/lib/db";
import { requirePageUser } from "@/lib/page";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/ui/misc";
import { WrongBookList } from "./wrong-book-list";

export const dynamic = "force-dynamic";

export default async function WrongBookPage() {
  const user = await requirePageUser();
  const [items, settings] = await Promise.all([
    prisma.wrongQuestion.findMany({
      where: { userId: user.id },
      include: {
        question: { include: { bank: { select: { id: true, name: true } } } },
      },
      orderBy: { lastWrongAt: "desc" },
    }),
    getSettings(),
  ]);
  const masteryStreak = Math.max(1, Number(settings["practice.masteryStreak"]) || 3);

  return (
    <div>
      <PageHeader
        title="错题本"
        description={`普通练习、模拟考试和正式考试中答错的题目会自动收录；连续答对 ${masteryStreak} 次即视为已掌握，不再出现在默认练习范围`}
      />
      <WrongBookList
        masteryStreak={masteryStreak}
        items={items.map((item) => ({
          id: item.id,
          mode: item.mode,
          wrongCount: item.wrongCount,
          streak: item.streak,
          masteredAt: item.masteredAt ? item.masteredAt.toISOString() : null,
          nextReviewAt: item.nextReviewAt ? item.nextReviewAt.toISOString() : null,
          firstWrongAt: item.firstWrongAt.toISOString(),
          lastWrongAt: item.lastWrongAt.toISOString(),
          questionId: item.questionId,
          bankId: item.question.bankId,
          bankName: item.question.bank.name,
          type: item.question.type,
          content: item.question.content,
          options: item.question.options,
          answer: item.question.answer,
          analysis: item.question.analysis,
        }))}
      />
    </div>
  );
}
