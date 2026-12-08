
"use client";

import { useState } from "react";
import { homeFor, login, type UserRole } from "../../lib/auth";

export default function LoginPage() {
  const [role, setRole] = useState<UserRole>("Manager");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [logoError, setLogoError] = useState(false);

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage("");
    setLoading(true);

    try {
      const user = await login(email, password, role);

      if (user.role !== "Manager" && user.role !== "Team Leader") {
        throw new Error("Invalid user role.");
      }

      setMessage("Login successful! Redirecting...");
      window.location.href = homeFor(user.role);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-dvh w-full flex flex-col bg-[#F7F5FA]">
     {/* Top Banner */}
<header className="w-full shrink-0 bg-gradient-to-br from-[#3F2467] via-[#7B4A9A] to-[#B56B7B] text-white text-center px-5 py-6 sm:py-8">
  <div className="max-w-3xl mx-auto">

    <h1 className="text-3xl md:text-4xl font-bold tracking-wide leading-tight mb-3">
  RESOURCE ONE
</h1>

    <div className="w-[80px] h-[2px] bg-[#E08A50] mx-auto my-2" />

    <p className="text-sm md:text-base font-semibold leading-relaxed">
      One Platform. Complete Resource Visibility.
    </p>

    <p className="text-xs md:text-sm leading-relaxed opacity-90 max-w-2xl mx-auto mt-2">
      Plan, allocate, track, and optimize your team resources across projects.
    </p>

  </div>
</header>

      {/* Login Section */}
      <section className="flex-1 min-h-0 w-full flex justify-center items-center px-4 py-4">
        <div className="w-full max-w-[720px] bg-white border border-[#DDE3EE] rounded-xl px-4 sm:px-8 py-3 shadow-[0_10px_30px_rgba(60,30,90,0.15)]">

          <p className="text-sm font-semibold text-[#4B5568] text-center mb-2">
            Choose your role, then sign in
          </p>

          {/* Role Selection */}
          <div className="grid grid-cols-2 gap-3 mb-1.5">
            <button
              type="button"
              onClick={() => {
                setRole("Manager");
                setMessage("");
              }}
              className={`rounded-xl border-2 p-1.5 text-center transition ${
                role === "Manager"
                  ? "border-[#7B4A9A] shadow-[0_0_0_3px_rgba(123,74,154,0.15)]"
                  : "border-[#DDE3EE]"
              }`}
            >
              <span className="mx-auto mb-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-[#3F2467] to-[#B56B7B] text-white text-xs font-bold">
                M
              </span>

              <span className="block font-bold text-sm text-[#1B2433]">
                Manager
              </span>

              <span className="block text-[11px] text-[#4B5568] mt-0.5">
                Allocate people, send requests, review reports
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setRole("Team Leader");
                setMessage("");
              }}
              className={`rounded-xl border-2 p-1.5 text-center transition ${
                role === "Team Leader"
                  ? "border-[#7B4A9A] shadow-[0_0_0_3px_rgba(123,74,154,0.15)]"
                  : "border-[#DDE3EE]"
              }`}
            >
              <span className="mx-auto mb-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-[#3F2467] to-[#B56B7B] text-white text-xs font-bold">
                T
              </span>

              <span className="block font-bold text-sm text-[#1B2433]">
                Team Leader
              </span>

              <span className="block text-[11px] text-[#4B5568] mt-0.5">
                Update my team every month
              </span>
            </button>
          </div>

          {/* Login Form */}
          <form onSubmit={handleLogin} className="space-y-1.5">
            <div>
              <label className="block text-xs font-semibold text-[#3F4759] mb-0.5">
                Official email
              </label>

              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your official email"
                className="w-full border border-[#DDE3EE] rounded-lg px-3 py-1.5 text-sm text-[#1B2433] outline-none focus:border-[#7B4A9A] focus:ring-2 focus:ring-purple-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#3F4759] mb-0.5">
                Password
              </label>

              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full border border-[#DDE3EE] rounded-lg px-3 py-1.5 text-sm text-[#1B2433] outline-none focus:border-[#7B4A9A] focus:ring-2 focus:ring-purple-100"
              />
            </div>

            <div className="text-center">
              <button
                type="button"
                onClick={() =>
                  setMessage("Password reset will be connected later.")
                }
                className="text-xs font-bold text-[#70417F] hover:underline"
              >
                Forgot password?
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#70417F] hover:bg-[#5B326B] disabled:opacity-60 text-white text-sm font-semibold py-2 transition"
            >
              {loading ? "Signing in..." : `Sign in as ${role}`}
            </button>

            {message && (
              <p className="text-xs text-[#70417F] bg-purple-50 rounded-lg p-2">
                {message}
              </p>
            )}
          </form>
        </div>
      </section>
    </main>
  );
}
