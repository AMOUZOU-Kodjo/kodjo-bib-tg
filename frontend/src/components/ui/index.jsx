import React, { useEffect, useRef, useState } from "react";

export { Pagination } from "./Pagination";
export { default as PageBackLink } from "./PageBackLink";
export { default as FieldError } from "./FieldError";
export { default as SpamProtection, useSpamProtection } from "./SpamProtection";

export function Button({ children, variant = "primary", className = "", ...props }) {
  const baseClasses = "px-6 py-2.5 rounded-lg font-medium transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2";
  const variants = {
    primary: "bg-primary-600 text-white hover:bg-primary-700 hover:shadow-lg hover:shadow-primary-500/25",
    secondary: "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700",
    outline: "border-2 border-primary-600 text-primary-600 dark:text-primary-100 hover:bg-primary-50 dark:hover:bg-primary-900/30",
    danger: "bg-red-600 text-white hover:bg-red-700"
  };
  return (
    <button className={`${baseClasses} ${variants[variant]} ${className}`} {...props}>
      {children}
    </button>
  );
}

export function Input({ className = "", ...props }) {
  return <input className={`w-full px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder-slate-500 dark:placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all ${className}`} {...props} />;
}

export function Select({ className = "", children, ...props }) {
  return (
    <select
      className={`w-full px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}

export function Toggle({ checked, onChange, label, description, disabled = false }) {
  return (
    <label className={`flex items-start justify-between gap-4 ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}>
      <span className="min-w-0">
        <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">{label}</span>
        {description && <span className="mt-0.5 block text-xs leading-relaxed text-slate-500 dark:text-slate-400">{description}</span>}
      </span>
      <span className="relative mt-0.5 inline-flex shrink-0 items-center">
        <input type="checkbox" className="peer sr-only" checked={checked} onChange={onChange} disabled={disabled} />
        <span className="h-6 w-11 rounded-full bg-slate-300 transition-colors duration-200 peer-focus-visible:ring-2 peer-focus-visible:ring-primary-500 peer-focus-visible:ring-offset-2 dark:bg-slate-600 dark:peer-focus-visible:ring-offset-slate-800 peer-checked:bg-teal-600" />
        <span className="pointer-events-none absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-200 peer-checked:translate-x-5" />
      </span>
    </label>
  );
}

export function Spinner({ size = "md", tone = "primary", className = "" }) {
  const sizes = { sm: "h-4 w-4", md: "h-6 w-6", lg: "h-8 w-8" };
  const colors = { primary: "border-primary-600", light: "border-white" };
  return <div className={`animate-spin ${sizes[size]} border-2 ${colors[tone] || colors.primary} border-t-transparent rounded-full ${className}`}></div>;
}

export function Skeleton({ className = "" }) {
  return <div className={`animate-pulse rounded-md bg-slate-200 dark:bg-slate-700 ${className}`} />;
}

export function SkeletonCard() {
  return (
    <div className="h-56 md:h-72 overflow-hidden rounded-2xl shadow-sm bg-slate-100 dark:bg-slate-800">
      <Skeleton className="h-full w-full rounded-none" />
    </div>
  );
}

function useInView({ amount = 0.15, once = false, enabled = true } = {}) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!enabled) return undefined;
    if (!node || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return undefined;
    }

    const threshold = Math.min(Math.max(amount, 0), 1);
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            if (once) observer.disconnect();
          } else if (!once) {
            setVisible(false);
          }
        }
      },
      { threshold, rootMargin: "0px 0px -60px 0px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [amount, enabled, once]);

  return [ref, visible];
}

/*
 * Ne monte son contenu que lorsqu'il approche du viewport (ou dès la première
 * interaction). Les sections situées sous la ligne de flottaison ne sont donc
 * pas construites au chargement : cela réduit le temps de blocage du fil
 * principal (TBT) sur mobile, sans décalage visible puisque le rendu se fait
 * avant que la section n'entre à l'écran.
 */
export function Deferred({ children, rootMargin = "200px 0px", className = "" }) {
  const ref = useRef(null);
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (show) return undefined;
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setShow(true);
      return undefined;
    }

    const reveal = () => setShow(true);
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setShow(true);
      },
      { rootMargin }
    );
    observer.observe(node);

    // Filet de sécurité pour les lecteurs d'écran et la navigation clavier :
    // la première interaction affiche le contenu même sans défilement.
    window.addEventListener("scroll", reveal, { passive: true, once: true });
    window.addEventListener("wheel", reveal, { passive: true, once: true });
    window.addEventListener("touchstart", reveal, { passive: true, once: true });
    window.addEventListener("keydown", reveal, { once: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", reveal);
      window.removeEventListener("wheel", reveal);
      window.removeEventListener("touchstart", reveal);
      window.removeEventListener("keydown", reveal);
    };
  }, [rootMargin, show]);

  return (
    <div ref={ref} className={className}>
      {show ? children : null}
    </div>
  );
}

function revealClass(visible, className) {
  const base = visible ? "reveal is-visible" : "reveal";
  return className ? `${base} ${className}` : base;
}

function revealStyle(y, delay) {
  return { "--reveal-y": `${y}px`, "--reveal-delay": `${Math.max(delay, 0)}ms` };
}

/*
 * Animations d'apparition légères (CSS + IntersectionObserver) : même rendu
 * que l'ancienne version framer-motion, sans embarquer la bibliothèque
 * (~40 Ko gzip) dans le bundle initial.
 */
export function Reveal({ children, className = "", delay = 0, y = 14, amount = 0.15, once = false, as = "div" }) {
  const [ref, visible] = useInView({ amount, once });
  const Tag = as;
  return (
    <Tag ref={ref} className={revealClass(visible, className)} style={revealStyle(y, delay)}>
      {children}
    </Tag>
  );
}

export function RevealGroup({ children, className = "", delay = 0, stagger = 0.06, amount = 0.15, once = false }) {
  const [ref, visible] = useInView({ amount, once });
  const items = React.Children.map(children, (child, index) => {
    if (!React.isValidElement(child) || child.type !== RevealItem) return child;
    return React.cloneElement(child, {
      __groupVisible: visible,
      __groupDelay: delay + index * stagger * 1000
    });
  });
  return (
    <div ref={ref} className={className}>
      {items}
    </div>
  );
}

export function RevealItem({ children, className = "", y = 14, __groupVisible, __groupDelay }) {
  const grouped = typeof __groupVisible === "boolean";
  const [ref, ownVisible] = useInView({ enabled: !grouped });
  const visible = grouped ? __groupVisible : ownVisible;
  return (
    <div
      ref={grouped ? undefined : ref}
      className={revealClass(visible, className)}
      style={revealStyle(y, __groupDelay ?? 0)}
    >
      {children}
    </div>
  );
}

export function ReadingProgress() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const update = () => {
      const scrollTop = window.scrollY || document.documentElement.scrollTop;
      const height = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(height > 0 ? Math.min(100, Math.max(0, (scrollTop / height) * 100)) : 0);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  return (
    <div className="fixed inset-x-0 top-0 z-[60] h-0.5 bg-transparent" aria-hidden="true">
      <div className="h-full bg-teal-400 transition-[width] duration-150 ease-out" style={{ width: `${progress}%` }} />
    </div>
  );
}

export function BackToTop() {
  const [show, setShow] = React.useState(false);
  useEffect(() => {
    const handler = () => {
      if (window.pageYOffset > 300) setShow(true);
      else setShow(false);
    };
    handler();
    window.addEventListener("scroll", handler);
    return () => window.removeEventListener("scroll", handler);
  }, []);
  return (
    <Button
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      className="fixed bottom-6 right-6 z-10 bg-teal-700 text-white rounded-full p-2 shadow-lg hover:bg-teal-800 transition-colors"
      disabled={!show}
    >
      ↑
    </Button>
  );
}

export function EmptyState({ message, title, description, icon: Icon }) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-10 text-center text-slate-500 dark:text-slate-400 sm:py-12">
      {Icon && <Icon className="w-12 h-12 text-slate-500 dark:text-slate-400" />}
      {(title || message) && <p className="text-base font-medium text-slate-900 dark:text-slate-100 sm:text-lg">{title || message}</p>}
      {description && <p className="max-w-md text-sm sm:text-base">{description}</p>}
    </div>
  );
}

export function Card({ children, className = "" }) {
  return (
    <div className={`bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-100 dark:border-slate-700 hover:shadow-md transition-shadow duration-200 ${className}`}>
      {children}
    </div>
  );
}

