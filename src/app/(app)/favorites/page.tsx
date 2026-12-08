import { prisma } from "@/lib/db";
import { requirePageUser } from "@/lib/page";
import { PageHeader } from "@/components/ui/misc";
import { FavoritesList } from "./favorites-list";

export const dynamic = "force-dynamic";

export default async function FavoritesPage() {
  const user = await requirePageUser();
  const items = await prisma.favorite.findMany({
    where: { userId: user.id },
    include: { question: { include: { bank: { select: { id: true, name: true } } } } },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div>
      <PageHeader
        title="我的收藏" description="收藏的题目会集中显示在这里，方便随时复习" />
      <FavoritesList
        items={items.map((item) => ({
          id: item.id,
          createdAt: item.createdAt.toISOString(),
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
