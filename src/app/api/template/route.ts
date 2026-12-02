import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { buildTemplateCsv, buildTemplateTxt, buildTemplateXlsx } from "@/lib/import-parse";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "无权限" }, { status: 403 });
  }

  const params = new URL(request.url).searchParams;
  const rawFormat = params.get("format") || params.get("type") || "xlsx";
  const format = ["xlsx", "csv", "txt"].includes(rawFormat) ? rawFormat : "xlsx";
  const encodedName = encodeURIComponent(`题库导入模板.${format}`);

  if (format === "csv") {
    return new NextResponse(buildTemplateCsv(), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="template.csv"; filename*=UTF-8''${encodedName}`,
      },
    });
  }

  if (format === "txt") {
    return new NextResponse(buildTemplateTxt(), {
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "content-disposition": `attachment; filename="template.txt"; filename*=UTF-8''${encodedName}`,
      },
    });
  }

  const buffer = await buildTemplateXlsx();
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="template.xlsx"; filename*=UTF-8''${encodeURIComponent("题库导入模板.xlsx")}`,
      "content-length": String(buffer.length),
    },
  });
}
