import { APP_AUTHOR, APP_NAME, APP_REPO, APP_VERSION, CHANGELOG } from "@/lib/constants";
import { getSettings } from "@/lib/settings";
import { requirePageUser } from "@/lib/page";
import { Badge, PageHeader } from "@/components/ui/misc";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Logo } from "@/components/logo";

export const dynamic = "force-dynamic";

export default async function AboutPage() {
  await requirePageUser();
  const settings = await getSettings();
  const name = settings["site.name"] || APP_NAME;
  const subtitle = settings["site.subtitle"] || "";

  return (
    <div>
      <PageHeader title="关于" description="版本信息、作者与更新记录" />

      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <Card>
          <CardContent className="flex flex-col items-center py-10 text-center">
            <Logo className="h-20 w-20" logoUrl={settings["site.logo"] || undefined} />
            <h2 className="mt-4 text-2xl font-bold">{name}</h2>
            {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
            <Badge variant="soft" className="mt-3">
              v{APP_VERSION}
            </Badge>
            <div className="mt-6 w-full space-y-2 text-sm">
              <div className="flex items-center justify-between rounded-lg border px-4 py-2">
                <span className="text-muted-foreground">作者</span>
                <span className="font-medium">{APP_AUTHOR}</span>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-lg border px-4 py-2">
                <span className="shrink-0 text-muted-foreground">GitHub</span>
                <a
                  href={APP_REPO}
                  target="_blank"
                  rel="noreferrer"
                  className="truncate font-medium text-primary hover:underline"
                >
                  {APP_REPO}
                </a>
              </div>
              <div className="flex items-center justify-between rounded-lg border px-4 py-2">
                <span className="text-muted-foreground">技术栈</span>
                <span className="font-medium">Next.js · Prisma · SQLite</span>
              </div>
              <div className="flex items-center justify-between rounded-lg border px-4 py-2">
                <span className="text-muted-foreground">开源协议</span>
                <span className="font-medium">MIT</span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>版本更新记录</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="relative space-y-6 border-l pl-5">
              {CHANGELOG.map((entry) => (
                <div key={entry.version} className="relative">
                  <span className="absolute -left-[27px] top-1 h-3 w-3 rounded-full border-2 border-background bg-primary" />
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">v{entry.version}</span>
                    <span className="text-xs text-muted-foreground">{entry.date}</span>
                  </div>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-muted-foreground">
                    {entry.changes.map((change) => (
                      <li key={change}>{change}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
