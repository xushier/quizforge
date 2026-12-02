import { NextResponse } from "next/server";
import { getMimeType, readUpload } from "@/lib/storage";

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await params;
  const filename = segments?.[segments.length - 1] || "";
  const buffer = await readUpload(filename);
  if (!buffer) return NextResponse.json({ error: "文件不存在" }, { status: 404 });

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "content-type": getMimeType(filename),
      "cache-control": "public, max-age=31536000, immutable",
    },
  });
}
