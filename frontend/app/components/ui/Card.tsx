import type { ComponentType, ReactNode, SVGProps } from "react";
import Link from "next/link";
import { ArrowRightIcon, CheckCircleIcon } from "./Icons";

/*
 * Shared building blocks for every screen, so cards, headings, KPI tiles and
 * empty / loading states look the same everywhere.
 * Brand: primary #68438A, heading #38234F, border #E8E1ED, tint #F5F0F9.
 */

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

export function Card({
  children,
  className = "",
  as: Tag = "div",
}: {
  children: ReactNode;
  className?: string;
  as?: "div" | "section";
}) {
  return <Tag className={`rounded-xl border border-[#E8E1ED] bg-white shadow-sm ${className}`}>{children}</Tag>;
}

export function SectionHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
      <div>
        <h3 className="text-lg font-bold text-[#38234F]">{title}</h3>
        {description && <p className="text-sm text-gray-500">{description}</p>}
      </div>
      {action}
    </div>
  );
}

/** Colour sets for icons, badges and bars. */
export const TONES = {
  purple: { soft: "bg-[#F1EAF7] text-[#68438A]", solid: "bg-[#68438A]", text: "text-[#68438A]" },
  green: { soft: "bg-green-50 text-green-700", solid: "bg-green-500", text: "text-green-700" },
  blue: { soft: "bg-blue-50 text-blue-700", solid: "bg-blue-500", text: "text-blue-700" },
  amber: { soft: "bg-amber-50 text-amber-700", solid: "bg-amber-500", text: "text-amber-700" },
  red: { soft: "bg-red-50 text-red-700", solid: "bg-red-500", text: "text-red-700" },
  slate: { soft: "bg-slate-100 text-slate-700", solid: "bg-slate-400", text: "text-slate-700" },
} as const;
export type Tone = keyof typeof TONES;

/** KPI tile: icon, big number, label and an optional note. Becomes a link when href is given. */
export function StatCard({
  label,
  value,
  icon: IconCmp,
  tone = "purple",
  note,
  href,
  className = "",
}: {
  className?: string;
  label: string;
  value: ReactNode;
  icon: Icon;
  tone?: Tone;
  note?: string;
  href?: string;
}) {
  const body = (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-gray-500">{label}</p>
        <p className="mt-1 text-2xl font-bold tracking-tight text-[#38234F] sm:text-3xl">{value}</p>
        {note && <p className="mt-1 text-xs text-gray-500">{note}</p>}
      </div>
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg sm:h-10 sm:w-10 ${TONES[tone].soft}`}>
        <IconCmp className="h-5 w-5" />
      </span>
    </div>
  );
  const base = `block rounded-xl border border-[#E8E1ED] bg-white p-4 shadow-sm sm:p-5 ${className}`;
  return href ? (
    <Link
      href={href}
      className={`${base} transition hover:border-[#C9B5DA] hover:shadow-md focus-visible:outline-2 focus-visible:outline-[#68438A]`}
    >
      {body}
    </Link>
  ) : (
    <div className={base}>{body}</div>
  );
}

/** Friendly message instead of a blank area. */
export function EmptyState({
  title,
  description,
  icon: IconCmp = CheckCircleIcon,
  tone = "green",
  action,
  compact = false,
}: {
  title: string;
  description?: string;
  icon?: Icon;
  tone?: Tone;
  /** A link ({ href }) or a button ({ onClick }). */
  action?: { label: string; href: string } | { label: string; onClick: () => void };
  compact?: boolean;
}) {
  return (
    <div className={`flex flex-1 flex-col items-center justify-center text-center ${compact ? "py-5" : "py-10"}`}>
      <span className={`flex h-10 w-10 items-center justify-center rounded-full ${TONES[tone].soft}`}>
        <IconCmp className="h-5 w-5" />
      </span>
      <p className="mt-3 text-sm font-semibold text-gray-800">{title}</p>
      {description && <p className="mt-1 max-w-xs text-sm text-gray-500">{description}</p>}
      {action &&
        ("href" in action ? (
          <Link href={action.href} className="mt-3 text-sm font-semibold text-[#68438A] hover:underline">
            {action.label}
          </Link>
        ) : (
          <button
            type="button"
            onClick={action.onClick}
            className="mt-3 rounded-lg border border-[#68438A] px-3 py-1.5 text-sm font-semibold text-[#68438A] hover:bg-[#F5F0F9]"
          >
            {action.label}
          </button>
        ))}
    </div>
  );
}

/** Grey placeholder block shown while data loads. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-[#EEE8F3] ${className}`} aria-hidden="true" />;
}

/** "Label →" link used at the bottom of cards. */
export function CardLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1 text-sm font-semibold text-[#68438A] hover:underline"
    >
      {children}
      <ArrowRightIcon className="h-4 w-4" />
    </Link>
  );
}
