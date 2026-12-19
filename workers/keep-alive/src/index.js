/**
 * Garde le backend Render éveillé en appelant /api/ping toutes les 5 minutes.
 *
 * /api/ping répond immédiatement sans toucher à la base Neon : le service web
 * reste actif (Render endort les plans gratuits après ~15 min d'inactivité)
 * sans réveiller la base ni épuiser son quota gratuit.
 *
 * Fiabilité : remplace le cron GitHub Actions (.github/workflows/keep-alive.yml)
 * dont les exécutions étaient retardées de plusieurs heures par GitHub.
 */

const DEFAULT_PING_URL = "https://archivia.onrender.com/api/ping";
const USER_AGENT = "ArchiviaKeepAlive/1.0";

async function ping(env) {
  const base = String(env.PING_URL || DEFAULT_PING_URL).replace(/\/+$/, "");
  // Cache-buster : la requête doit réellement atteindre Render, pas un cache.
  const url = `${base}?t=${Date.now()}`;
  const started = Date.now();

  const response = await fetch(url, {
    method: "GET",
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    redirect: "manual"
  });

  return { status: response.status, durationMs: Date.now() - started };
}

export default {
  async scheduled(controller, env, ctx) {
    try {
      const { status, durationMs } = await ping(env);
      if (status >= 200 && status < 300) {
        console.log(`[keep-alive] ok — HTTP ${status} en ${durationMs} ms`);
        return;
      }
      console.error(`[keep-alive] échec — HTTP ${status} en ${durationMs} ms`);
    } catch (error) {
      // On ne captive pas l'erreur silencieusement : Cloudflare journalise et
      // peut rejouer l'événement planifié en cas de défaillance réseau.
      console.error(`[keep-alive] erreur réseau — ${error?.message || error}`);
    }
  },

  // Endpoint de vérification manuelle du déploiement.
  async fetch(request, env) {
    try {
      const result = await ping(env);
      const ok = result.status >= 200 && result.status < 300;
      return Response.json(
        { ok, ...result },
        { status: ok ? 200 : 502 }
      );
    } catch (error) {
      return Response.json(
        { ok: false, error: String(error?.message || error) },
        { status: 502 }
      );
    }
  }
};
