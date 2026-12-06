import { redirect } from "next/navigation";
import { getCurrentUser, isStaff } from "./auth";

export async function requirePageUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requirePageAdmin() {
  const user = await requirePageUser();
  if (user.role !== "admin") redirect("/dashboard");
  return user;
}

/** 后台工作人员（超级管理员 / 题库管理员）；题库作用域需再调用 canManageBank 校验。 */
export async function requirePageStaff() {
  const user = await requirePageUser();
  if (!isStaff(user)) redirect("/dashboard");
  return user;
}
