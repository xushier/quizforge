import { prisma } from "@/lib/db";
import { requirePageUser } from "@/lib/page";
import { PageHeader } from "@/components/ui/misc";
import { WrongBookList } from "./wrong-book-list";

export const dynamic = "force-dynamic";

export default async function WrongBookPage() {
  const user = await requirePageUser();
  const items = await prisma.wrongQuestion.findMany({
    where: { userId: user.id },
    include: {
      question: { include: { bank: { select: { id: true, name: true } } } },
    },
    orderBy: { lastWrongAt: "desc" },
  });

  return (
    <div>
      <PageHeader
        title="错题本"
        description="普通练习、模拟考试和正式考试中答错的题目会自动收录；未作答的题目不会计入"
      />
      <WrongBookList
        items={items.map((item) => ({
          id: item.id,
          mode: item.mode,
          wrongCount: item.wrongCount,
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
