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
  const itemBase = `w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-[13px] font-medium transition ${
    collapsed ? "lg:justify-center lg:px-0" : ""
  }`;

  return (
    <>
      {/* Backdrop (mobile/tablet only) */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={closeMobileSidebar}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label={heading}
        className={`fixed inset-y-0 left-0 z-50 w-[240px] max-w-[85vw] bg-white border-r border-[#E8E1ED] flex flex-col transition-[transform,width] duration-200 ease-in-out
          ${mobileOpen ? "translate-x-0 shadow-xl" : "-translate-x-full"}
          lg:sticky lg:top-[72px] lg:bottom-auto lg:z-20 lg:h-[calc(100dvh-72px)] lg:max-w-none lg:shrink-0 lg:translate-x-0 lg:shadow-none
          ${collapsed ? "lg:w-16" : "lg:w-[220px]"}`}
      >
        {/* Top bar: collapse toggle (desktop) / close (mobile) */}
        <div className={`h-12 px-3 flex items-center border-b border-[#E8E1ED] ${collapsed ? "justify-end lg:justify-center" : "justify-end"}`}>
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden lg:flex w-8 h-8 rounded-md items-center justify-center text-[#68438A] hover:bg-[#F7F3FA]"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`transition-transform ${collapsed ? "rotate-180" : ""}`}>
              <path d="M11 17l-5-5 5-5M18 17l-5-5 5-5" />
            </svg>
          </button>
          <button
            type="button"
            onClick={closeMobileSidebar}
            aria-label="Close sidebar"
            className="lg:hidden w-8 h-8 rounded-md text-xl text-gray-500 hover:bg-gray-100"
          >
            ×
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden px-2.5 py-3 flex flex-col">
          <nav className="flex flex-col gap-1">
            {items.map((item) => {
              const className = `${itemBase} ${
                item.active
                  ? "bg-[#EEE6F4] text-[#68438A] border-l-[3px] border-[#68438A]"
                  : "text-[#5D5366] hover:bg-[#F7F3FA]"
              }`;
              const content = (
                <>
                  <span className="text-base w-5 text-center shrink-0">{item.icon}</span>
                  <span className={`truncate ${label}`}>{item.name}</span>
                </>
              );

              return item.href ? (
                <Link key={item.name} href={item.href} onClick={() => { item.onClick?.(); closeMobileSidebar(); }} title={item.name} className={className}>
                  {content}
                </Link>
              ) : (
                <button key={item.name} type="button" onClick={() => { item.onClick?.(); closeMobileSidebar(); }} title={item.name} className={className}>
                  {content}
                </button>
              );
            })}
          </nav>

          <div className="mt-auto pt-3 border-t border-[#E8E1ED]">
            <button
              type="button"
              onClick={onSignOut}
              title="Sign out"
              className={`${itemBase} text-red-600 hover:bg-red-50`}
            >
              <span className="text-base w-5 text-center shrink-0">↪</span>
              <span className={label}>Sign out</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
