import { getIdToken } from "firebase/auth";
import { auth, waitForAuthReady } from "../firebase/auth.js";
import { getApiEndpoints } from "../config/apiBase.js";

const inFlightSelects = new Map();

function getAtfalDbEndpoints() {
  return getApiEndpoints("/api/atfal-db");
}

async function getBearerToken(forceRefresh = false) {
  try {
    await waitForAuthReady();
    let user = auth?.currentUser;
    if (!user) {
      for (let attempt = 0; attempt < 15; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        user = auth?.currentUser;
        if (user) break;
      }
    }
    if (!user) return null;
    return await getIdToken(user, forceRefresh);
  } catch (_) {
    return null;
  }
}

export async function callAtfalDb(payload) {
  const action = payload?.action || "";
  const dedupeKey =
    action === "select" ? JSON.stringify(payload) : null;

  if (dedupeKey && inFlightSelects.has(dedupeKey)) {
    return await inFlightSelects.get(dedupeKey);
  }

  const run = (async () => {
    const endpoints = getAtfalDbEndpoints();
    let token = await getBearerToken(false);
    const isPublicRankingRead =
      action === "select" &&
      (payload?.table === "atfal_gem_league" || payload?.table === "gem_league");

    if (!token && !isPublicRankingRead) {
      return {
        success: false,
        data: action === "select" && !payload.single ? [] : null,
        error: { message: "Authentication required", code: "UNAUTHORIZED" },
      };
    }

    let lastErr = null;
    for (let i = 0; i < endpoints.length; i++) {
      const url = endpoints[i];
      try {
        const headers = {
          "Content-Type": "application/json",
        };
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }
        let res = await fetch(url, {
          method: "POST",
          headers,
          body: JSON.stringify(payload),
        });

        if (res.status === 401) {
          const refreshed = await getBearerToken(true);
          if (refreshed && refreshed !== token) {
            token = refreshed;
            res = await fetch(url, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify(payload),
            });
          }
        }

        const ct = res.headers.get("content-type") || "";
        const json = ct.includes("application/json")
          ? await res.json()
          : { success: false, error: await res.text() };

        if (!res.ok || json?.success === false) {
          lastErr = new Error(json?.error || `Database request failed (${res.status})`);
          if (i < endpoints.length - 1) {
            console.warn(`[Atfal DB] Request to ${url} returned ${res.status}, trying fallback endpoint ${endpoints[i + 1]}...`);
            continue;
          }
          return {
            success: false,
            data: null,
            error: {
              message: json?.error || `Database request failed (${res.status})`,
              code: json?.code || String(res.status),
            },
          };
        }

        return json;
      } catch (err) {
        lastErr = err;
        if (i < endpoints.length - 1) {
          console.warn(`[Atfal DB] Exception calling ${url}, trying fallback ${endpoints[i + 1]}...`, err);
          continue;
        }
      }
    }

    return {
      success: false,
      data: null,
      error: { message: lastErr?.message || "Unable to reach Atfal database API" },
    };
  })();

  if (dedupeKey) {
    inFlightSelects.set(dedupeKey, run);
    try {
      return await run;
    } finally {
      inFlightSelects.delete(dedupeKey);
    }
  }

  return await run;
}
