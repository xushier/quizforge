import { requirePageAdmin } from "@/lib/page";
import { getSettings, DEFAULT_EXTRACT_PROMPT, DEFAULT_ANALYSIS_PROMPT } from "@/lib/settings";
import { PageHeader } from "@/components/ui/misc";
import { BackupPanel } from "@/components/backup-panel";
import { SettingsForm } from "./settings-form";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  await requirePageAdmin();
  const settings = await getSettings();

  return (
    <div>
      <PageHeader
        title="系统设置"
        description="自定义站点品牌、练习评分规则、AI 接口与浏览器推送"
      />
      <SettingsForm
        settings={settings}
        defaults={{
          extractPrompt: DEFAULT_EXTRACT_PROMPT,
          analysisPrompt: DEFAULT_ANALYSIS_PROMPT,
        }}
      />
      <BackupPanel />
    </div>
  );
}
