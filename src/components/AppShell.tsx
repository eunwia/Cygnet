"use client";

import React, { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookHeart,
  CalendarDays,
  CheckSquare,
  FolderKanban,
  Home,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  ShieldCheck,
  X,
} from "lucide-react";
import { SwanLogo } from "@/components/SwanLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { LogoutButton } from "@/components/LogoutButton";
import { InactivityGuard } from "@/components/InactivityGuard";
import type { Workspace } from "@/lib/types";

interface AppShellProps {
  title: string;
  userEmail: string;
  aal: string;
  workspaces: Workspace[];
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/search", label: "Search", icon: Search },
  { href: "/schedule", label: "Schedule", icon: CalendarDays },
  { href: "/workspaces", label: "My Workspaces", icon: FolderKanban },
  { href: "/reflection", label: "Reflection", icon: BookHeart },
  { href: "/habits", label: "Habits", icon: CheckSquare },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

export function AppShell({
  title,
  userEmail,
  aal,
  workspaces,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const [mobileOpenForPath, setMobileOpenForPath] = useState<string | null>(
    null
  );
  const mobileOpen = mobileOpenForPath === pathname;

  const collapsed = useSyncExternalStore(
    (cb) => {
      window.addEventListener("storage", cb);
      window.addEventListener("cygnet-sidebar-change", cb);
      return () => {
        window.removeEventListener("storage", cb);
        window.removeEventListener("cygnet-sidebar-change", cb);
      };
    },
    () => localStorage.getItem("cygnet-sidebar-collapsed") === "true",
    () => false
  );

  function setMobileOpen(open: boolean) {
    setMobileOpenForPath(open ? pathname : null);
  }

  function toggleCollapse() {
    try {
      localStorage.setItem("cygnet-sidebar-collapsed", String(!collapsed));
      window.dispatchEvent(new Event("cygnet-sidebar-change"));
    } catch {
      // Ignore storage errors
    }
  }

  function isNavActive(href: string) {
    if (href === "/") return pathname === "/";
    if (href === "/workspaces") return pathname === "/workspaces";
    return pathname.startsWith(href);
  }

  function renderSidebarContent(isMobile: boolean) {
    const isExpanded = isMobile || !collapsed;

    return (
      <div className="flex h-full flex-col">
        {/* Brand row */}
        <div
          className={`flex items-center border-b border-[var(--border)] bg-[var(--header)] px-3.5 py-3 ${
            isExpanded ? "justify-between" : "justify-center"
          }`}
        >
          <Link
            href="/"
            className="flex items-center gap-2.5 min-w-0"
            title="Cygnet Home"
          >
            <SwanLogo size={24} className="shrink-0" />
            {isExpanded && (
              <span className="font-semibold tracking-tight text-base truncate">
                Cygnet
              </span>
            )}
          </Link>

          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation drawer"
              className="rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-[var(--card-muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" strokeWidth={1.7} />
            </button>
          ) : (
            isExpanded && (
              <button
                type="button"
                onClick={toggleCollapse}
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
                className="rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-[var(--card-muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
              >
                <PanelLeftClose className="h-4 w-4" strokeWidth={1.7} />
              </button>
            )
          )}
        </div>

        {/* Expand button when collapsed on desktop */}
        {!isMobile && !isExpanded && (
          <div className="flex justify-center pt-3">
            <button
              type="button"
              onClick={toggleCollapse}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="rounded-xl p-2 text-[var(--text-muted)] hover:bg-[var(--card-muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
            >
              <PanelLeftOpen className="h-4 w-4" strokeWidth={1.7} />
            </button>
          </div>
        )}

        {/* Navigation links */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.href);

            return (
              <React.Fragment key={item.href}>
                <Link
                  href={item.href}
                  title={!isExpanded ? item.label : undefined}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors ${
                    active
                      ? "bg-[var(--header)] text-[var(--text)] font-medium border border-[var(--border)]"
                      : "text-[var(--text-muted)] hover:bg-[var(--card-muted)] hover:text-[var(--text)] border border-transparent"
                  } ${!isExpanded ? "justify-center px-2" : ""}`}
                >
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={1.7} />
                  {isExpanded && <span className="truncate">{item.label}</span>}
                </Link>

                {/* Nested workspaces under My Workspaces */}
                {item.href === "/workspaces" &&
                  isExpanded &&
                  workspaces.length > 0 && (
                    <div className="ml-3 pl-3 border-l border-[var(--border)] space-y-0.5 py-1">
                      {workspaces.map((ws) => {
                        const wsPath = `/workspaces/${ws.id}`;
                        const wsActive = pathname === wsPath;
                        return (
                          <Link
                            key={ws.id}
                            href={wsPath}
                            className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
                              wsActive
                                ? "bg-[var(--card-muted)] text-[var(--text)] font-medium"
                                : "text-[var(--text-muted)] hover:bg-[var(--card-muted)]/60 hover:text-[var(--text)]"
                            }`}
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0 border border-black/10"
                              style={{ backgroundColor: ws.color }}
                            />
                            {ws.emoji && (
                              <span className="text-xs leading-none shrink-0">
                                {ws.emoji}
                              </span>
                            )}
                            <span className="truncate">{ws.name}</span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
              </React.Fragment>
            );
          })}
        </nav>

        {/* Bottom user/security pill */}
        <div className="border-t border-[var(--border)] p-3">
          {isExpanded ? (
            <div className="rounded-xl bg-[var(--bg)] border border-[var(--border)] px-3 py-2">
              <p className="text-xs font-medium truncate">{userEmail}</p>
              <p className="text-[11px] text-[var(--success)] inline-flex items-center gap-1 mt-0.5">
                <ShieldCheck className="h-3 w-3" strokeWidth={1.8} />
                {aal.toUpperCase()} verified
              </p>
            </div>
          ) : (
            <div
              className="flex justify-center"
              title={`${userEmail} (${aal.toUpperCase()} verified)`}
            >
              <ShieldCheck
                className="h-4 w-4 text-[var(--success)]"
                strokeWidth={1.8}
              />
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <InactivityGuard>
      <div className="min-h-screen flex bg-[var(--bg)] text-[var(--text)]">
        {/* Desktop Sidebar */}
        <aside
          className={`hidden md:flex flex-col shrink-0 border-r border-[var(--border)] bg-[var(--card)] transition-[width] duration-200 ${
            collapsed ? "w-[68px]" : "w-64"
          }`}
        >
          {renderSidebarContent(false)}
        </aside>

        {/* Mobile Slide-out Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex md:hidden">
            <div
              className="fixed inset-0 bg-black/30 backdrop-blur-[1px]"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative z-10 flex w-72 max-w-[82vw] flex-col border-r border-[var(--border)] bg-[var(--card)] shadow-xl">
              {renderSidebarContent(true)}
            </aside>
          </div>
        )}

        {/* Main Column */}
        <div className="flex-1 flex flex-col min-w-0">
          <header className="w-full bg-[var(--header)] border-b border-[var(--border)] px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
                className="md:hidden inline-flex items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--card)] p-2 text-[var(--text)] hover:bg-[var(--card-muted)] transition-colors cursor-pointer"
              >
                <Menu className="h-4 w-4" strokeWidth={1.7} />
              </button>
              <h1 className="font-semibold tracking-tight text-base truncate">
                {title}
              </h1>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <ThemeToggle />
              <LogoutButton />
            </div>
          </header>

          <main
            className={`flex-1 w-full mx-auto px-4 sm:px-6 py-7 ${
              pathname.startsWith("/workspaces/") ? "max-w-7xl" : "max-w-4xl"
            }`}
          >
            {children}
          </main>
        </div>
      </div>
    </InactivityGuard>
  );
}
