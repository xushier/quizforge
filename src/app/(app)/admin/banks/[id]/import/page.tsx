import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePageStaff } from "@/lib/page";
import { canManageBank } from "@/lib/access";
import { PageHeader } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { ImportForm } from "./import-form";

export const dynamic = "force-dynamic";

export default async function ImportPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageStaff();
  const { id } = await params;
  const bank = await prisma.questionBank.findUnique({ where: { id } });
  if (!bank || !(await canManageBank(user, id))) notFound();

  return (
    <div>
      <PageHeader
        title={`导入题目 · ${bank.name}`}
        description="通过 Excel、CSV 或 TXT 批量导入题目，系统会自动查重并合并重复题目"
        actions={
          <Button variant="outline" asChild>
            <Link href={`/admin/banks/${bank.id}`}>
              <ArrowLeft /> 返回题库
            </Link>
          </Button>
        }
      />
      <ImportForm bankId={bank.id} />
    </div>
  );
}
