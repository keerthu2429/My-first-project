"use client";

import { useState } from "react";
import ManagerHeader from "../components/ManagerHeader";
import ManagerSidebar from "../components/ManagerSidebar";
import SettingsScreen from "./SettingsScreen";
import { useRequireRole } from "../../../lib/auth";

// Settings: Reporting Manager only. Anyone else is sent to their own home page.
export default function SettingsPage() {
  const [activeMenu, setActiveMenu] = useState("Settings");
  const user = useRequireRole("Manager");

  return (
    <div className="min-h-screen bg-[#F8F6FA]">
      <ManagerHeader />

      <div className="flex">
        <ManagerSidebar activeMenu={activeMenu} setActiveMenu={setActiveMenu} />

        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
          {user ? <SettingsScreen /> : null}
        </main>
      </div>
    </div>
  );
}
