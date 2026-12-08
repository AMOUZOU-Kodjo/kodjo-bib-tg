import { useCallback, useEffect, useRef, useState } from "react";
import { useSiteSettings } from "../../context/SiteSettingsContext";

/*
 * Protection anti-robots côté navigateur.
 *
 * - `Honeypot` affiche un champ invisible que les humains ne voient pas mais
 *   que les robots qui remplissent tous les champs renseignent. Le champ est
 *   volontairement non contrôlé : sa valeur est lue au moment de l'envoi, ce
 *   qui attrape aussi les scripts qui écrivent directement dans le DOM.
 * - `Turnstile` charge Cloudflare Turnstile uniquement si une clé publique est
 *   configurée. Turnstile ne dépose pas de cookie publicitaire et ne suit pas
 *   l'utilisateur : c'est la solution retenue pour rester respectueux de la
 *   vie privée.
 */

let turnstileLoader = null;

function loadTurnstile() {
  if (typeof window === "undefined") return Promise.reject(new Error("navigateur requis"));
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (turnstileLoader) return turnstileLoader;

  turnstileLoader = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-turnstile-script="true"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(window.turnstile), { once: true });
      existing.addEventListener("error", () => reject(new Error("Turnstile indisponible")), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.dataset.turnstileScript = "true";
    script.onload = () => resolve(window.turnstile);
    script.onerror = () => reject(new Error("Turnstile indisponible"));
    document.head.appendChild(script);
  });

  return turnstileLoader;
}

export function Honeypot({ inputRef, id = "spam-website" }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute -left-[9999px] top-0 h-px w-px overflow-hidden">
      <label htmlFor={id}>Site web</label>
      <input
        ref={inputRef}
        id={id}
        name="website"
        type="text"
        tabIndex={-1}
        autoComplete="off"
        data-lpignore="true"
        data-1p-ignore="true"
      />
    </div>
  );
}

export function Turnstile({ onToken, resetKey = 0, siteKey = "" }) {
  const containerRef = useRef(null);
  const widgetId = useRef(null);
  const onTokenRef = useRef(onToken);

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    if (!siteKey) return undefined;
    let cancelled = false;

    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || !containerRef.current || !turnstile) return;
        widgetId.current = turnstile.render(containerRef.current, {
          sitekey: siteKey,
          theme: "auto",
          size: "flexible",
          callback: (token) => onTokenRef.current?.(token),
          "expired-callback": () => onTokenRef.current?.(""),
          "error-callback": () => onTokenRef.current?.("")
        });
      })
      .catch(() => {
        if (!cancelled) onTokenRef.current?.("");
      });

    return () => {
      cancelled = true;
      if (widgetId.current !== null && window.turnstile) {
        try {
          window.turnstile.remove(widgetId.current);
        } catch {
          // ignore : le widget peut déjà avoir été démonté
        }
        widgetId.current = null;
      }
    };
  }, [resetKey, siteKey]);

  if (!siteKey) return null;
  return <div ref={containerRef} className="mt-1 min-h-[65px]" />;
}

export default function SpamProtection({ inputRef, onToken, resetKey = 0, className = "" }) {
  const settings = useSiteSettings();
  const siteKey = settings.turnstileSiteKey || "";
  return (
    <div className={className}>
      <Honeypot inputRef={inputRef} />
      <Turnstile siteKey={siteKey} onToken={onToken} resetKey={resetKey} />
    </div>
  );
}

/**
 * Regroupe l'état du honeypot et du jeton Turnstile pour un formulaire.
 * `spam` est à étaler dans la charge utile envoyée à l'API. C'est un getter :
 * il lit le champ piège au moment exact de l'envoi.
 */
export function useSpamProtection() {
  const honeypotRef = useRef(null);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [resetKey, setResetKey] = useState(0);

  const reset = useCallback(() => {
    if (honeypotRef.current) honeypotRef.current.value = "";
    setTurnstileToken("");
    setResetKey((value) => value + 1);
  }, []);

  return {
    get spam() {
      return {
        website: honeypotRef.current?.value ?? "",
        turnstileToken
      };
    },
    spamProps: {
      inputRef: honeypotRef,
      onToken: setTurnstileToken,
      resetKey
    },
    reset
  };
}
