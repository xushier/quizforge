"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  BarChart3,
  Bell,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FileCheck2,
  Flag,
  History,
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
import { APP_VERSION } from "@/lib/constants";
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

const SIDEBAR_COLLAPSED_KEY = "quizforge.sidebar.collapsed";

const USER_NAV: NavItem[] = [
  { href: "/dashboard", label: "工作台", icon: LayoutDashboard, exact: true },
  { href: "/banks", label: "题库练习", icon: Library },
  { href: "/exams", label: "考试中心", icon: FileCheck2 },
  { href: "/daily", label: "每日一练", icon: CalendarCheck },
  { href: "/wrong-book", label: "错题本", icon: NotebookPen },
  { href: "/favorites", label: "我的收藏", icon: Star },
  { href: "/notifications", label: "通知中心", icon: Bell },
];

const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "管理概览", icon: LayoutDashboard, exact: true },
  { href: "/admin/banks", label: "题库管理", icon: Library },
  { href: "/admin/analytics", label: "学情分析", icon: BarChart3 },
  { href: "/admin/users", label: "用户与分组", icon: Users },
  { href: "/admin/exams", label: "考试管理", icon: ClipboardList },
  { href: "/admin/reports", label: "题库纠错", icon: Flag },
  { href: "/admin/notifications", label: "通知配置", icon: Send },
  { href: "/admin/settings", label: "系统设置", icon: Settings },
  { href: "/admin/audit", label: "审计日志", icon: History },
];

function isActive(pathname: string, item: NavItem) {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function SidebarContent({
  user,
  site,
  unreadCount,
  collapsed,
  onNavigate,
}: {
  user: SessionUser;
  site: SiteInfo;
  unreadCount: number;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  const renderNav = (items: NavItem[], section?: string) => (
    <div className="space-y-1">
      {section &&
        (collapsed ? (
          <div className="mx-2 my-2 h-px bg-border" />
        ) : (
          <p className="px-3 pb-1 pt-4 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            {section}
          </p>
        ))}
      {items.map((item) => {
        const Icon = item.icon;
        const active = isActive(pathname, item);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            title={collapsed ? item.label : undefined}
            className={cn(
              "group relative flex items-center rounded-lg py-2 text-sm font-medium transition-colors",
              collapsed ? "justify-center px-0" : "gap-3 px-3",
              active
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-accent hover:text-foreground"
            )}
          >
            <Icon
              className={cn(
                "h-[18px] w-[18px] shrink-0",
                active ? "text-primary" : "text-muted-foreground group-hover:text-foreground"
              )}
            />
            {!collapsed && <span className="truncate">{item.label}</span>}
            {!collapsed && item.href === "/notifications" && unreadCount > 0 && (
              <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground">
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
            {collapsed && item.href === "/notifications" && unreadCount > 0 && (
              <span className="absolute right-2 top-1.5 h-1.5 w-1.5 rounded-full bg-primary" />
            )}
          </Link>
        );
      })}
    </div>
  );

  return (
    <div className="flex h-full flex-col">
      <div
        className={cn(
          "flex h-16 items-center border-b",
          collapsed ? "justify-center px-2" : "gap-3 px-4"
        )}
      >
        <Link href="/dashboard" onClick={onNavigate} className="flex min-w-0 items-center gap-3">
          {site.logo ? (
            <img src={site.logo} alt={site.name} className="h-9 w-9 shrink-0 rounded-xl object-cover" />
          ) : (
            <LogoMark size={36} />
          )}
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-sm font-bold leading-tight">{site.name}</p>
              <p className="truncate text-[11px] text-muted-foreground">{site.subtitle}</p>
            </div>
          )}
        </Link>
      </div>

      <div
        className={cn(
          "flex-1 space-y-1 overflow-y-auto py-3 scrollbar-thin",
          collapsed ? "px-2" : "px-3"
        )}
      >
        {renderNav(USER_NAV)}
        {user.role === "admin" && renderNav(ADMIN_NAV, "管理后台")}
        {user.role === "bank_admin" &&
          renderNav(
            ADMIN_NAV.filter((item) => item.href === "/admin/banks" || item.href === "/admin/analytics"),
            "题库管理"
          )}
      </div>

      <div className={cn("border-t", collapsed ? "p-2" : "p-3")}>
        <Link
          href="/about"
          onClick={onNavigate}
          title={collapsed ? "关于系统" : undefined}
          className={cn(
            "group flex items-center rounded-lg text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
            collapsed ? "justify-center p-2" : "gap-3 px-3 py-2"
          )}
        >
          <Info className="h-[18px] w-[18px] shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" />
          {!collapsed && (
            <>
              <span className="flex-1">关于系统</span>
              <span className="text-[11px] font-normal text-muted-foreground">v{APP_VERSION}</span>
              <ChevronRight className="h-3.5 w-3.5 opacity-60 transition-transform group-hover:translate-x-0.5" />
            </>
          )}
        </Link>
        <Link
          href="/profile"
          onClick={onNavigate}
          title={collapsed ? user.displayName : undefined}
          className={cn(
            "mt-2 flex items-center rounded-lg transition-colors hover:bg-accent",
            collapsed ? "justify-center p-2" : "gap-3 px-2 py-2"
          )}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary to-primary/60 text-sm font-semibold text-primary-foreground">
            {user.displayName.slice(0, 1).toUpperCase()}
          </span>
          {!collapsed && (
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{user.displayName}</span>
              <span className="block truncate text-[11px] text-muted-foreground">
                {user.role === "admin"
                  ? "超级管理员"
                  : user.role === "bank_admin"
                    ? "题库管理员"
                    : user.groupName || "普通用户"}
              </span>
            </span>
          )}
        </Link>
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
  const [collapsed, setCollapsed] = useState(false);
  const [examFocus, setExamFocus] = useState({ active: false, hideShell: false });
  const router = useRouter();

  const hideShell = examFocus.active && examFocus.hideShell;

  useEffect(() => {
    setCollapsed(window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1");
  }, []);

  // 进入考试专注模式（未开启防作弊）时自动折叠侧边栏
  useEffect(() => {
    if (examFocus.active && !examFocus.hideShell) setCollapsed(true);
  }, [examFocus]);

  useEffect(() => {
    if (!hideShell) return;
    const blockNavigation = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.("a");
      if (!link) return;
      event.preventDefault();
      event.stopPropagation();
      toast.error("考试进行中，请先交卷再离开");
    };
    document.addEventListener("click", blockNavigation, true);
    return () => document.removeEventListener("click", blockNavigation, true);
  }, [hideShell]);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, prev ? "0" : "1");
      return !prev;
    });
  }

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
            "fixed inset-y-0 left-0 z-30 border-r bg-card transition-[width] duration-200",
            collapsed ? "w-[72px]" : "w-64",
            hideShell ? "hidden" : "hidden lg:block"
          )}
        >
          <SidebarContent user={user} site={site} unreadCount={unreadCount} collapsed={collapsed} />
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? "展开侧边栏" : "折叠侧边栏"}
            title={collapsed ? "展开侧边栏" : "折叠侧边栏"}
            className="absolute -right-3 top-16 hidden h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full border bg-background text-muted-foreground shadow-sm transition-colors hover:text-foreground lg:flex"
          >
            {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
          </button>
        </aside>

        {!hideShell && (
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

        <div className={cn("transition-[padding] duration-200", !hideShell && (collapsed ? "lg:pl-[72px]" : "lg:pl-64"))}>
          {!hideShell && (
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
