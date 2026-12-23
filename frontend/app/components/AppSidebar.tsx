"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useSidebar,
  toggleSidebar,
  closeMobileSidebar,
  DESKTOP_QUERY,
} from "../../lib/sidebarStore";
import {
  BarChartIcon,
  BellIcon,
  ChevronsLeftIcon,
  ClipboardIcon,
  FolderIcon,
  GridIcon,
  HistoryIcon,
  InboxIcon,
  LogOutIcon,
  SettingsIcon,
  TrendDownIcon,
  UsersIcon,
  XIcon,
} from "./ui/Icons";

// Line icon for each menu name; the item's own text icon is the fallback.
const MENU_ICONS: Record<string, (props: { className?: string }) => React.ReactElement> = {
  "Manager Dashboard": GridIcon,
  "Projects and Work": FolderIcon,
  "Resource Directory": UsersIcon,
  "Utilization Gaps": TrendDownIcon,
  Requests: InboxIcon,
  Reports: BarChartIcon,
  "Audit Trail": HistoryIcon,
  Settings: SettingsIcon,
  Notifications: BellIcon,
  "My Team Update": ClipboardIcon,
};

export interface SidebarItem {
  name: string;
  icon: string;
  active: boolean;
  href?: string | null;
  onClick?: () => void;
}

interface AppSidebarProps {
  heading: string;
  items: SidebarItem[];
  onSignOut: () => void;
}

/** Hamburger button for the header: collapses (desktop) or opens drawer (mobile). */
export function SidebarToggle() {
  const { collapsed, mobileOpen } = useSidebar();

  return (
    <button
      type="button"
      onClick={toggleSidebar}
      aria-label="Toggle sidebar"
      aria-expanded={mobileOpen || !collapsed}
      className="lg:hidden shrink-0 w-10 h-10 rounded-lg flex items-center justify-center text-[#68438A] hover:bg-[#F7F3FA]"
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M4 6h16M4 12h16M4 18h16" />
      </svg>
    </button>
  );
}

export default function AppSidebar({ heading, items, onSignOut }: AppSidebarProps) {
  const { collapsed, mobileOpen } = useSidebar();
  const pathname = usePathname();

  // Close the drawer after navigation.
  useEffect(() => {
    closeMobileSidebar();
  }, [pathname]);

  // While the drawer is open: lock page scroll, close on Escape or when resized to desktop.
  useEffect(() => {
    if (!mobileOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMobileSidebar();
    };
    const media = window.matchMedia(DESKTOP_QUERY);
    const onMedia = () => {
      if (media.matches) closeMobileSidebar();
    };

    window.addEventListener("keydown", onKey);
    media.addEventListener("change", onMedia);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
      media.removeEventListener("change", onMedia);
    };
  }, [mobileOpen]);

  const label = collapsed ? "lg:hidden" : "";
  const itemBase = `group relative w-full flex items-center gap-3 rounded-xl px-2.5 py-2 text-left text-[13.5px] transition-all duration-200 ${
    collapsed ? "lg:justify-center lg:px-0" : ""
  }`;

  return (
    <>
      {/* Backdrop (mobile/tablet only) */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#1E1230]/40 backdrop-blur-[1px] lg:hidden"
          onClick={closeMobileSidebar}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label={heading}
        className={`fixed inset-y-0 left-0 z-50 w-[268px] max-w-[85vw] bg-gradient-to-b from-[#FBF8FD] via-white to-[#FBF8FD] border-r border-[#EEE8F3] flex flex-col transition-[transform,width] duration-200 ease-in-out
          ${mobileOpen ? "translate-x-0 shadow-xl" : "-translate-x-full"}
          lg:sticky lg:top-[72px] lg:bottom-auto lg:z-20 lg:h-[calc(100dvh-72px)] lg:max-w-none lg:shrink-0 lg:translate-x-0 lg:shadow-none
          ${collapsed ? "lg:w-[76px]" : "lg:w-[256px]"}`}
      >
        {/* Top: menu label + collapse toggle (desktop) / close (mobile) */}
        <div className={`flex h-14 items-center px-5 ${collapsed ? "justify-between lg:justify-center lg:px-0" : "justify-between"}`}>
          <span className={`text-[11px] font-semibold uppercase tracking-[0.12em] text-[#A797B6] ${label}`}>{heading}</span>
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden h-7 w-7 items-center justify-center rounded-lg text-[#A797B6] transition hover:bg-[#F6F2F9] hover:text-[#68438A] lg:flex"
          >
            <ChevronsLeftIcon className={`h-4 w-4 transition-transform ${collapsed ? "rotate-180" : ""}`} />
          </button>
          <button
            type="button"
            onClick={closeMobileSidebar}
            aria-label="Close sidebar"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 lg:hidden"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden px-3.5 pb-4 flex flex-col">
          <nav className="flex flex-col gap-1">
            {items.map((item) => {
              const Icon = MENU_ICONS[item.name];
              const className = `${itemBase} ${
                item.active
                  ? "bg-white font-semibold text-[#3B2552] shadow-[0_1px_2px_rgba(42,26,59,0.06),0_4px_14px_-4px_rgba(104,67,138,0.22)] ring-1 ring-[#EDE4F4]"
                  : "font-medium text-[#6B6075] hover:bg-white/80 hover:text-[#2A1A3B] hover:shadow-sm"
              }`;
              const content = (
                <>
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] transition-all duration-200 ${
                      item.active
                        ? "bg-gradient-to-br from-[#5A3878] to-[#8A5AAE] text-white shadow-md shadow-[#68438A]/30"
                        : "bg-[#F3EEF7] text-[#8F7AA3] group-hover:bg-[#EDE4F4] group-hover:text-[#68438A]"
                    }`}
                  >
                    {Icon ? <Icon className="h-[17px] w-[17px]" /> : <span className="text-base">{item.icon}</span>}
                  </span>
                  <span className={`flex-1 truncate ${label}`}>{item.name}</span>
                  {item.active && (
                    <span aria-hidden="true" className={`mr-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#8A5AAE] ${label}`} />
                  )}
                </>
              );

              return item.href ? (
                <Link key={item.name} href={item.href} aria-current={item.active ? "page" : undefined} onClick={() => { item.onClick?.(); closeMobileSidebar(); }} title={item.name} className={className}>
                  {content}
                </Link>
              ) : (
                <button key={item.name} type="button" onClick={() => { item.onClick?.(); closeMobileSidebar(); }} title={item.name} className={className}>
                  {content}
                </button>
              );
            })}
          </nav>

          <div className="mt-auto border-t border-[#EEE6F3] pt-3.5">
            <button
              type="button"
              onClick={onSignOut}
              title="Sign out"
              className={`${itemBase} font-medium text-[#6B6075] hover:bg-red-50/80 hover:text-red-600`}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[#F3EEF7] text-[#8F7AA3] transition group-hover:bg-red-100 group-hover:text-red-500">
                <LogOutIcon className="h-[17px] w-[17px]" />
              </span>
              <span className={label}>Sign out</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
