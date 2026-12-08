"use client";

import { usePathname } from "next/navigation";
import { signOut } from "../../../lib/auth";
import AppSidebar from "../../components/AppSidebar";

const menuItems = [
  {
    name: "Resource Directory",
    path: "/teamleader/resource-directory",
    icon: "♙",
  },

  {
    name: "Requests",
    path: "/teamleader/requests",
    icon: "✉",
  },
  {
    name: "My Team Update",
    path: "/teamleader/my-team-update",
    icon: "▤",
  },
  {
    name: "Notifications",
    path: "/teamleader/notifications",
    icon: "♢",
  },
];

export default function TeamLeaderSidebar() {
  const pathname = usePathname();

  return (
    <AppSidebar
      heading="Team Leader"
      items={menuItems.map((item) => ({
        name: item.name,
        icon: item.icon,
        href: item.path,
        // The Employee Profile page is opened from Resource Directory.
        active:
          pathname === item.path ||
          (item.path === "/teamleader/resource-directory" &&
            pathname.startsWith("/teamleader/employee-profile")),
      }))}
      onSignOut={signOut}
    />
  );
}
