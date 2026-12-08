
"use client";

import TeamLeaderHeader from "../components/TeamLeaderHeader";
import TeamLeaderSidebar from "../components/TeamLeaderSidebar";

export default function TeamLeaderDashboard() {
  return (
    <main className="min-h-screen bg-[#F7F5FA]">
      <TeamLeaderHeader />
      <div className="flex">
        {/* Team Leader Sidebar */}
        <TeamLeaderSidebar />

        {/* Main Content */}
        <section className="flex-1 min-w-0 p-4 sm:p-8">
          <h1 className="text-2xl font-bold text-purple-800">
            Welcome
          </h1>

          <p className="mt-2 text-gray-600">
            Select a menu from the sidebar to continue.
          </p>
        </section>
      </div>
    </main>
  );
}
