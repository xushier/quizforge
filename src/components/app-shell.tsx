"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Bell,
  BookOpenCheck,
  ClipboardList,
  FileCheck2,
  Flag,
  LayoutDashboard,
  Library,
  LogOut,
  Menu,
  NotebookPen,
  Settings,
  Star,
  Users,
  Info,
  UserRound,
  Send,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { LogoMark } from "@/components/logo";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { ExamFocusContext } from "@/components/exam-focus";
import { Button } from "@/components/ui/button";
import { DialogTitle, Sheet, SheetContent } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { SessionUser } from "@/lib/auth";

interface SiteInfo {
  name: string;
  subtitle: string;
  logo: string;
}

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  exact?: boolean;
}

const USER_NAV: NavItem[] = [
  { href: "/dashboard", label: "工作台", icon: LayoutDashboard, exact: true },
  { href: "/banks", label: "题库练习", icon: Library },
  { href: "/exams", label: "考试中心", icon: FileCheck2 },
  { href: "/wrong-book", label: "错题本", icon: NotebookPen },
  { href: "/favorites", label: "我的收藏", icon: Star },
  { href: "/notifications", label: "通知中心", icon: Bell },
];

const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "管理概览", icon: LayoutDashboard, exact: true },
  { href: "/admin/banks", label: "题库管理", icon: Library },
  { href: "/admin/users", label: "用户与分组", icon: Users },
  { href: "/admin/exams", label: "考试管理", icon: ClipboardList },
  { href: "/admin/reports", label: "题库纠错", icon: Flag },
  { href: "/admin/notifications", label: "通知配置", icon: Send },
  { href: "/admin/settings", label: "系统设置", icon: Settings },
];

function isActive(pathname: string, item: NavItem) {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function SidebarContent({
  user,
  site,
  unreadCount,
  onNavigate,
}: {
  user: SessionUser;
  site: SiteInfo;
  unreadCount: number;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  const renderNav = (items: NavItem[], section?: string) => (
    <div className="space-y-1">
      {section && <p className="px-3 pb-1 pt-4 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{section}</p>}
      {items.map((item) => {
        const Icon = item.icon;
        const active = isActive(pathname, item);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-accent hover:text-foreground"
            )}
          >
            <Icon className={cn("h-[18px] w-[18px]", active ? "text-primary" : "text-muted-foreground group-hover:text-foreground")} />
            <span>{item.label}</span>
            {item.href === "/notifications" && unreadCount > 0 && (
              <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground">
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
          </Link>
        );
      })}
    </div>
  );

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center gap-3 border-b px-4">
        <Link href="/dashboard" onClick={onNavigate} className="flex min-w-0 items-center gap-3">
          {site.logo ? (
            <img src={site.logo} alt={site.name} className="h-9 w-9 rounded-xl object-cover" />
          ) : (
            <LogoMark size={36} />
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-bold leading-tight">{site.name}</p>
            <p className="truncate text-[11px] text-muted-foreground">{site.subtitle}</p>
          </div>
        </Link>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-3 scrollbar-thin">
        {renderNav(USER_NAV)}
        {user.role === "admin" && renderNav(ADMIN_NAV, "管理后台")}
      </div>

      <div className="border-t p-3">
        <Link
          href="/profile"
          onClick={onNavigate}
          className="flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-accent"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary to-primary/60 text-sm font-semibold text-primary-foreground">
            {user.displayName.slice(0, 1).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{user.displayName}</span>
            <span className="block truncate text-[11px] text-muted-foreground">
              {user.role === "admin" ? "管理员" : user.groupName || "普通用户"}
            </span>
          </span>
        </Link>
        <div className="mt-1 flex items-center justify-between px-2 pt-1 text-[11px] text-muted-foreground">
          <Link href="/about" onClick={onNavigate} className="flex items-center gap-1 hover:text-foreground">
            <Info className="h-3 w-3" /> 关于
          </Link>
          <span>v1.0.0</span>
        </div>
      </div>
    </div>
  );
}

export function AppShell({
  user,
  site,
  unreadCount,
  children,
}: {
  user: SessionUser;
  site: SiteInfo;
  unreadCount: number;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [examFocus, setExamFocus] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (!examFocus) return;
    const blockNavigation = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.("a");
      if (!link) return;
      event.preventDefault();
      event.stopPropagation();
      toast.error("考试进行中，请先交卷再离开");
    };
    document.addEventListener("click", blockNavigation, true);
    return () => document.removeEventListener("click", blockNavigation, true);
  }, [examFocus]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  return (
    <ExamFocusContext.Provider value={setExamFocus}>
      <div className="min-h-screen">
        <aside
          className={cn(
            "fixed inset-y-0 left-0 z-30 w-64 border-r bg-card",
            examFocus ? "hidden" : "hidden lg:block"
          )}
        >
          <SidebarContent user={user} site={site} unreadCount={unreadCount} />
        </aside>

        {!examFocus && (
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetContent side="left" className="w-72 p-0">
              <DialogTitle className="sr-only">导航菜单</DialogTitle>
              <SidebarContent
                user={user}
                site={site}
                unreadCount={unreadCount}
                onNavigate={() => setMobileOpen(false)}
              />
            </SheetContent>
          </Sheet>
        )}

        <div className={cn(!examFocus && "lg:pl-64")}>
          {!examFocus && (
            <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b bg-background/85 px-4 backdrop-blur-md lg:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="打开菜单">
            <Menu className="h-5 w-5" />
          </Button>
          <div className="flex items-center gap-2 lg:hidden">
            {site.logo ? (
              <img src={site.logo} alt={site.name} className="h-7 w-7 rounded-lg object-cover" />
            ) : (
              <LogoMark size={28} />
            )}
            <span className="text-sm font-semibold">{site.name}</span>
          </div>

          <div className="ml-auto flex items-center gap-1">
            <Link href="/notifications" className="relative">
              <Button variant="ghost" size="icon" aria-label="通知中心">
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-destructive ring-2 ring-background" />
                )}
              </Button>
            </Link>
            <ThemeSwitcher />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="ml-1 gap-2 px-1.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-primary to-primary/60 text-xs font-semibold text-primary-foreground">
                    {user.displayName.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="hidden max-w-24 truncate text-sm font-medium sm:inline">{user.displayName}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuLabel>
                  <span className="block text-sm font-medium text-foreground">{user.displayName}</span>
                  <span className="block text-xs">@{user.username}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/profile">
                    <UserRound /> 个人设置
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/about">
                    <Info /> 关于系统
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => void logout()} className="text-destructive focus:text-destructive">
                  <LogOut /> 退出登录
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
          )}

          <main className="mx-auto w-full max-w-[1440px] px-4 py-6 lg:px-8 lg:py-8">{children}</main>
        </div>
      </div>
    </ExamFocusContext.Provider>
  );
}
