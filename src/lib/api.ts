import { NextResponse } from "next/server";
import { getCurrentUser, isStaff, type SessionUser } from "./auth";

export function ok<T>(data: T, status = 200) {
  return NextResponse.json(data as unknown as Record<string, unknown>, { status });
}

export function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function readJson<T = Record<string, unknown>>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    return {} as T;
  }
}

export async function requireApiUser(): Promise<
  { user: SessionUser; response?: never } | { user?: never; response: NextResponse }
> {
  const user = await getCurrentUser();
  if (!user) return { response: fail("请先登录", 401) };
  return { user };
}

export async function requireApiAdmin(): Promise<
  { user: SessionUser; response?: never } | { user?: never; response: NextResponse }
> {
  const user = await getCurrentUser();
  if (!user) return { response: fail("请先登录", 401) };
  if (user.role !== "admin") return { response: fail("需要管理员权限", 403) };
  return { user };
}

/** 后台工作人员（超级管理员 / 题库管理员）；题库作用域需再调用 canManageBank 校验。 */
export async function requireApiStaff(): Promise<
  { user: SessionUser; response?: never } | { user?: never; response: NextResponse }
> {
  const user = await getCurrentUser();
  if (!user) return { response: fail("请先登录", 401) };
  if (!isStaff(user)) return { response: fail("需要管理员权限", 403) };
  return { user };
}

export function getBaseUrl(request: Request): string {
  const url = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedProto = request.headers.get("x-forwarded-proto");
  if (forwardedHost) {
    return `${forwardedProto || url.protocol.replace(":", "")}://${forwardedHost}`;
  }
  return url.origin;
}
