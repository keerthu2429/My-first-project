"use client";

import { usePathname } from "next/navigation";
import AppSidebar from "../../components/AppSidebar";
import { signOut } from "../../../lib/auth";

const menuItems = [
  {
    name: "Manager Dashboard",
    icon: "▦",
    href: "/manager/dashboard",
  },
  {
    name: "Projects and Work",
    icon: "▣",
    href: "/manager/projects-work",
  },
  {
    name: "Resource Directory",
    icon: "♙",
    href: "/manager/resource-directory",
  },
  {
    name: "Utilization Gaps",
    icon: "▥",
    href: "/manager/utilization-gaps",
  },
  {
    name: "Requests",
    icon: "✉",
    href: "/manager/requests",
  },
  {
    name: "Reports",
    icon: "▤",
    href: "/manager/reports",
  },
  {
    name: "Audit Trail",
    icon: "◷",
    href: "/manager/audit-trail",
  },
  {
    name: "Settings",
    icon: "⚙",
    href: "/manager/settings",
  },
  {
    name: "Notifications",
    icon: "♢",
    href: null,
  },
];

interface ManagerSidebarProps {
  activeMenu: string;
  setActiveMenu: (menu: string) => void;
}

export default function ManagerSidebar({
  activeMenu,
  setActiveMenu,
}: ManagerSidebarProps) {
  const pathname = usePathname();

  return (
    <AppSidebar
      heading="Main Menu"
      items={menuItems.map((item) => ({
        name: item.name,
        icon: item.icon,
        href: item.href,
        // The Employee Profile page is opened from Resource Directory.
        active: item.href
          ? pathname === item.href ||
            (item.href === "/manager/resource-directory" &&
              pathname.startsWith("/manager/employee-profile"))
          : activeMenu === item.name,
        onClick: () => setActiveMenu(item.name),
      }))}
      onSignOut={signOut}
    />
  );
}
