import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { prisma } from "./db";

export const SESSION_COOKIE = "qf_session";
const SESSION_DAYS = 30;

export interface SessionUser {
  id: string;
  username: string;
  displayName: string;
  email: string | null;
  role: string;
  status: string;
  groupId: string | null;
  groupName: string | null;
}

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await prisma.session.create({ data: { token, userId, expiresAt } });
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
    secure: process.env.COOKIE_SECURE === "1",
  });
  await prisma.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });
  return token;
}

export async function destroySession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    await prisma.session.deleteMany({ where: { token } });
  }
  store.delete(SESSION_COOKIE);
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await prisma.session.findUnique({
    where: { token },
    include: { user: { include: { group: true } } },
  });
  if (!session) return null;
  if (session.expiresAt.getTime() < Date.now()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }
  if (session.user.status !== "active") return null;
  return {
    id: session.user.id,
    username: session.user.username,
    displayName: session.user.displayName,
    email: session.user.email,
    role: session.user.role,
    status: session.user.status,
    groupId: session.user.groupId,
    groupName: session.user.group?.name ?? null,
  };
}

export function isAdmin(user: SessionUser | null | undefined) {
  return user?.role === "admin";
}

export const ROLE_LABELS: Record<string, string> = {
  admin: "超级管理员",
  bank_admin: "题库管理员",
  user: "普通用户",
};

/** 超级管理员：拥有全部权限。 */
export function isSuperAdmin(user: SessionUser | null | undefined) {
  return user?.role === "admin";
}

/** 题库管理员：仅能管理被授权的题库。 */
export function isBankAdmin(user: SessionUser | null | undefined) {
  return user?.role === "bank_admin";
}

/** 后台工作人员：超级管理员或题库管理员。 */
export function isStaff(user: SessionUser | null | undefined) {
  return isSuperAdmin(user) || isBankAdmin(user);
}
