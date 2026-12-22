import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

export function Shell({ children }: { children: ReactNode }) {
  return <div className="mx-auto min-h-screen w-full max-w-6xl px-4 py-6 sm:px-6">{children}</div>;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-3xl border border-white/10 bg-ink-800/80 p-5 shadow-glow backdrop-blur ${className}`}>
      {children}
    </section>
  );
}

export function Button({
  children,
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" }) {
  const styles = {
    primary: "bg-copper-400 text-ink-950 hover:bg-copper-300",
    ghost: "bg-white/5 text-white hover:bg-white/10",
    danger: "bg-red-500/90 text-white hover:bg-red-400",
  }[variant];
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${styles} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Field({
  label,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="block space-y-2 text-sm text-white/70">
      <span>{label}</span>
      <input
        className="w-full rounded-2xl border border-white/10 bg-ink-900 px-4 py-3 text-white outline-none ring-copper-400/40 placeholder:text-white/30 focus:ring-2"
        {...props}
      />
    </label>
  );
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-white/10 px-4 py-8 text-center">
      <p className="font-medium text-white">{title}</p>
      <p className="mt-1 text-sm text-white/50">{description}</p>
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`skeleton rounded-2xl ${className}`} />;
}
