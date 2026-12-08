
"use client";

import { useState } from "react";
import ProjectsWork from "../components/ProjectsWork";
import ManagerHeader from "../components/ManagerHeader";
import ManagerSidebar from "../components/ManagerSidebar";

export default function ProjectsWorkPage() {
  const [activeMenu, setActiveMenu] = useState("Projects and Work");

  return (
    <main className="min-h-screen bg-[#F7F5FA]">
      <ManagerHeader />

      <div className="flex">
        <ManagerSidebar
          activeMenu={activeMenu}
          setActiveMenu={setActiveMenu}
        />

        <section className="flex-1 min-w-0 p-4 sm:p-6">
          <ProjectsWork />
        </section>
      </div>
    </main>
  );
}
