import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";

export function AdminCard({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-3xl border-2 border-brand-charcoal bg-white p-5 shadow-comic-sm ${className}`}>
      {children}
    </div>
  );
}

export function AdminLabel({ children }: { children: ReactNode }) {
  return (
    <span className="mb-1 block text-xs font-bold uppercase tracking-wide text-brand-pink">
      {children}
    </span>
  );
}

export function AdminInput({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`h-11 w-full rounded-xl border-2 border-brand-charcoal bg-brand-cream px-3 text-sm text-brand-charcoal outline-none placeholder:text-muted/70 ${className}`}
    />
  );
}

export function AdminTextArea({ className = "", ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={`w-full rounded-xl border-2 border-brand-charcoal bg-brand-cream px-3 py-2 text-sm text-brand-charcoal outline-none placeholder:text-muted/70 ${className}`}
    />
  );
}

export function SaveButton({
  onClick,
  children,
  saving,
  tone = "pink",
}: {
  onClick: () => void;
  children: ReactNode;
  saving?: boolean;
  tone?: "pink" | "teal" | "green";
}) {
  const tones = {
    pink: "bg-brand-pink text-white",
    teal: "bg-brand-teal text-white",
    green: "bg-brand-whatsapp text-white",
  };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={saving}
      className={`inline-flex items-center justify-center gap-2 rounded-full border-2 border-brand-charcoal px-5 py-2.5 font-display text-sm font-bold shadow-comic-sm transition-all hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60 ${tones[tone]}`}
    >
      {saving ? "Salvando..." : children}
    </button>
  );
}

export function SmallButton({
  onClick,
  children,
  ariaLabel,
  tone = "white",
}: {
  onClick: () => void;
  children: ReactNode;
  ariaLabel?: string;
  tone?: "white" | "pink" | "danger";
}) {
  const tones = {
    white: "bg-white text-brand-charcoal",
    pink: "bg-brand-light-pink text-brand-charcoal",
    danger: "bg-brand-pink text-white",
  };
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={`inline-flex h-8 min-w-8 items-center justify-center rounded-full border-2 border-brand-charcoal px-2 text-xs font-bold shadow-comic-sm transition-transform hover:scale-105 ${tones[tone]}`}
    >
      {children}
    </button>
  );
}
