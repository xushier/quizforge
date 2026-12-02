import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getPublicSettings } from "@/lib/settings";
import { LoginForm } from "./login-form";
import { LogoMark } from "@/components/logo";
import { BookOpenCheck, CheckCircle2, ShieldCheck, Sparkles } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");
  const site = await getPublicSettings();

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 py-10">
      <div className="pointer-events-none absolute -left-40 -top-40 h-96 w-96 rounded-full bg-primary/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-48 -right-32 h-[28rem] w-[28rem] rounded-full bg-primary/10 blur-3xl" />

      <div className="relative grid w-full max-w-5xl overflow-hidden rounded-3xl border bg-card shadow-xl lg:grid-cols-[1.1fr_1fr]">
        <div className="hidden flex-col justify-between bg-gradient-to-br from-primary to-primary/70 p-10 text-primary-foreground lg:flex">
          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-white/15 p-1.5 backdrop-blur">
              {site.logo ? (
                <img src={site.logo} alt={site.name} className="h-11 w-11 rounded-xl object-cover" />
              ) : (
                <LogoMark size={44} />
              )}
            </div>
            <div>
              <p className="text-lg font-bold">{site.name}</p>
              <p className="text-sm text-primary-foreground/80">{site.subtitle}</p>
            </div>
          </div>

          <div className="space-y-6 py-10">
            <h2 className="text-3xl font-bold leading-snug">
              让每一次学习与考试
              <br />
              都更高效、更可靠
            </h2>
            <ul className="space-y-3 text-sm text-primary-foreground/85">
              {[
                { icon: BookOpenCheck, text: "多题型题库，支持导入、AI 提取与派生" },
                { icon: Sparkles, text: "背题、练习、模拟考试与正式考试一体化" },
                { icon: ShieldCheck, text: "分组授权，题库可见范围精准控制" },
                { icon: CheckCircle2, text: "成绩自动统计、排序与导出" },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.text} className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.text}</span>
                  </li>
                );
              })}
            </ul>
          </div>

          <p className="text-xs text-primary-foreground/60">开源通用题库与考试系统 · 支持 Docker 部署</p>
        </div>

        <div className="flex flex-col justify-center p-8 sm:p-12">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            {site.logo ? (
              <img src={site.logo} alt={site.name} className="h-10 w-10 rounded-xl object-cover" />
            ) : (
              <LogoMark size={40} />
            )}
            <div>
              <p className="font-bold">{site.name}</p>
              <p className="text-xs text-muted-foreground">{site.subtitle}</p>
            </div>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">登录</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">使用管理员分配的账号登录系统</p>
          <LoginForm />
          <p className="mt-8 text-center text-xs text-muted-foreground">
            首次部署请使用环境变量 ADMIN_USERNAME / ADMIN_PASSWORD 配置的初始管理员账号
          </p>
        </div>
      </div>
    </div>
  );
}
