
"use client";

import { useEffect, useRef, useState } from "react";
import { homeFor, login, type UserRole } from "../../lib/auth";
import { EyeIcon, EyeOffIcon } from "../components/ui/Icons";

type Field = "email" | "password";

// Last email that signed in successfully for each role, on this computer only.
// Passwords are never stored here; the browser's password manager fills them.
const REMEMBERED_EMAILS_KEY = "loginEmailByRole_v1";

function readRememberedEmails(): Partial<Record<UserRole, string>> {
  try {
    return JSON.parse(localStorage.getItem(REMEMBERED_EMAILS_KEY) || "{}");
  } catch {
    return {};
  }
}

function rememberEmail(role: UserRole, email: string) {
  try {
    localStorage.setItem(
      REMEMBERED_EMAILS_KEY,
      JSON.stringify({ ...readRememberedEmails(), [role]: email })
    );
  } catch {
    // Storage full or blocked: remembering is only a convenience.
  }
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Returns an error message for the field, or "" when it is valid. */
function validate(field: Field, value: string) {
  if (field === "email") {
    const email = value.trim();
    if (!email) return "Enter your official email.";
    if (!EMAIL_PATTERN.test(email)) return "Enter a valid email address, e.g. name@company.com.";
    return "";
  }
  if (!value) return "Enter your password.";
  return "";
}

export default function LoginPage() {
  const [role, setRole] = useState<UserRole>("Manager");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const [touched, setTouched] = useState<Record<Field, boolean>>({ email: false, password: false });
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  // On first load, fill the email last used for the selected role (Manager).
  useEffect(() => {
    const remembered = readRememberedEmails().Manager;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is only readable after mount
    if (remembered) setEmail((current) => current || remembered);
  }, []);

  // Switching role shows that role's account: its remembered email, empty password.
  const selectRole = (next: UserRole) => {
    setMessage("");
    if (next === role) return;
    setRole(next);
    setEmail(readRememberedEmails()[next] ?? "");
    setPassword("");
    setShowPassword(false);
    setTouched({ email: false, password: false });
  };

  // Field errors show once the field was left or the form was submitted.
  const errors: Record<Field, string> = {
    email: touched.email ? validate("email", email) : "",
    password: touched.password ? validate("password", password) : "",
  };

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage("");
    setTouched({ email: true, password: true });

    const emailError = validate("email", email);
    const passwordError = validate("password", password);
    if (emailError || passwordError) {
      (emailError ? emailRef : passwordRef).current?.focus();
      return;
    }

    setLoading(true);

    try {
      const user = await login(email.trim(), password, role);

      if (user.role !== "Manager" && user.role !== "Team Leader") {
        throw new Error("Invalid user role.");
      }

      rememberEmail(role, email.trim());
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
              onClick={() => selectRole("Manager")}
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
              onClick={() => selectRole("Team Leader")}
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
          <form onSubmit={handleLogin} noValidate className="space-y-1.5">
            <div>
              <label htmlFor="login-email" className="block text-xs font-semibold text-[#3F4759] mb-0.5">
                Official email
              </label>

              <input
                ref={emailRef}
                id="login-email"
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                placeholder="Enter your official email"
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? "login-email-error" : undefined}
                className={`w-full border rounded-lg px-3 py-1.5 text-sm text-[#1B2433] outline-none focus:ring-2 ${
                  errors.email
                    ? "border-red-400 focus:border-red-500 focus:ring-red-100"
                    : "border-[#DDE3EE] focus:border-[#7B4A9A] focus:ring-purple-100"
                }`}
              />
              {errors.email && (
                <p id="login-email-error" className="mt-0.5 text-xs text-red-600">
                  {errors.email}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-semibold text-[#3F4759] mb-0.5">
                Password
              </label>

              <div className="relative">
                <input
                  ref={passwordRef}
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                  placeholder="Enter your password"
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? "login-password-error" : undefined}
                  className={`w-full border rounded-lg pl-3 pr-10 py-1.5 text-sm text-[#1B2433] outline-none focus:ring-2 ${
                    errors.password
                      ? "border-red-400 focus:border-red-500 focus:ring-red-100"
                      : "border-[#DDE3EE] focus:border-[#7B4A9A] focus:ring-purple-100"
                  }`}
                />

                {/* Show / hide password */}
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  title={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-gray-400 hover:bg-purple-50 hover:text-[#70417F]"
                >
                  {showPassword ? <EyeOffIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && (
                <p id="login-password-error" className="mt-0.5 text-xs text-red-600">
                  {errors.password}
                </p>
              )}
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
