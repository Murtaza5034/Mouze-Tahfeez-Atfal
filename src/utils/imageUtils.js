/**
 * Image compression utility for Mauze Tahfeez.
 * Resizes and compresses images client-side to lightweight WebP / JPEG Data URLs (typically 15KB - 35KB).
 * Ensures instant, fault-tolerant profile photo uploads without hitting storage quota limits.
 */

export async function compressImageToDataUrl(fileOrBlob, maxDim = 380, quality = 0.82) {
  if (!fileOrBlob) return "";
  if (typeof fileOrBlob === "string") {
    if (fileOrBlob.startsWith("data:") || fileOrBlob.startsWith("http")) {
      return fileOrBlob;
    }
  }

  return new Promise((resolve, reject) => {
    try {
      const reader = new FileReader();
      reader.onload = (e) => {
        const rawResult = e.target?.result;
        if (!rawResult) {
          return resolve("");
        }

        const img = new Image();
        img.onload = () => {
          try {
            let w = img.width || 300;
            let h = img.height || 300;

            if (w > h) {
              if (w > maxDim) {
                h = Math.round((h * maxDim) / w);
                w = maxDim;
              }
            } else {
              if (h > maxDim) {
                w = Math.round((w * maxDim) / h);
                h = maxDim;
              }
            }

            const canvas = document.createElement("canvas");
            canvas.width = Math.max(1, w);
            canvas.height = Math.max(1, h);
            const ctx = canvas.getContext("2d");

            if (!ctx) {
              return resolve(rawResult);
            }

            // High-quality image smoothing
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = "high";
            ctx.drawImage(img, 0, 0, w, h);

            // Prefer webp for maximum compression and fidelity
            let dataUrl = canvas.toDataURL("image/webp", quality);
            if (!dataUrl || !dataUrl.startsWith("data:image/webp")) {
              dataUrl = canvas.toDataURL("image/jpeg", quality);
            }

            resolve(dataUrl);
          } catch (canvasErr) {
            console.warn("Canvas compression note, using original image:", canvasErr);
            resolve(rawResult);
          }
        };

        img.onerror = () => {
          resolve(rawResult);
        };

        img.src = rawResult;
      };

      reader.onerror = () => {
        reject(new Error("Could not read image file."));
      };

      reader.readAsDataURL(fileOrBlob);
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Converts a base64 Data URL to a native binary Blob for ultra-fast network uploads.
 */
export function dataUrlToBlob(dataUrl) {
  if (!dataUrl || typeof dataUrl !== "string" || !dataUrl.startsWith("data:")) return null;
  try {
    const parts = dataUrl.split(",");
    const mime = parts[0].match(/:(.*?);/)?.[1] || "image/jpeg";
    const bstr = atob(parts[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) {
      u8arr[n] = bstr.charCodeAt(n);
    }
    return new Blob([u8arr], { type: mime });
  } catch (e) {
    console.warn("dataUrlToBlob conversion note:", e);
    return null;
  }
}

const DEAD_PHOTO_HOSTS = [
  "xmlmfijikkptvwbkkoil.supabase.co",
  "medypnbcsjytbxiwenob.supabase.co",
  "firebasestorage.googleapis.com",
];

/**
 * Standardized profile photo URL resolver for Mauze Tahfeez.
 * Automatically resolves Oracle PostgreSQL media API paths, local data URLs,
 * and safe asset paths. Maps legacy cloud storage paths to Oracle PostgreSQL media.
 */
import { apiUrl } from "../config/apiBase.js";

function toAbsoluteMediaUrl(path) {
  if (!path || !path.startsWith("/")) return path;
  if (path.startsWith("/api/")) {
    return apiUrl(path);
  }
  return path;
}

export function cleanPhotoUrl(url) {
  if (!url) return "";
  try {
    if (typeof url !== "string") return "";
    const trimmed = url.trim();
    if (
      !trimmed ||
      trimmed === "null" ||
      trimmed === "undefined" ||
      trimmed === "/logo.png" ||
      trimmed === "LOGO.png"
    ) {
      return "";
    }

    // Direct Base64 Data URL or Blob URL: instant rendering without network requests
    if (trimmed.startsWith("data:") || trimmed.startsWith("blob:")) {
      return trimmed;
    }

    // Direct Oracle PostgreSQL media endpoint (rewrite legacy/Vercel origins to active API base)
    if (
      trimmed.includes("/api/atfal-db?media") ||
      trimmed.includes("/api/atfal-db?id=") ||
      trimmed.includes("/api/atfal-db?path=") ||
      trimmed.includes("/api/atfal-media") ||
      trimmed.includes("/api/image-proxy")
    ) {
      let resolved = trimmed.replace(/^https?:\/\/[^/]+/i, "");
      if (resolved.includes("/api/atfal-media")) {
        resolved = resolved.replace("/api/atfal-media", "/api/atfal-db?media=1");
      }
      if (!resolved.includes("media=")) {
        resolved = resolved.replace("/api/atfal-db?", "/api/atfal-db?media=1&");
      }
      return resolveCachedPhoto(toAbsoluteMediaUrl(resolved));
    }

    // Map legacy Firebase / Supabase Storage paths to Oracle PostgreSQL media
    if (
      trimmed.includes("firebasestorage.googleapis.com") ||
      trimmed.includes(".firebasestorage.app") ||
      trimmed.includes("medypnbcsjytbxiwenob.supabase.co") ||
      trimmed.includes("xmlmfijikkptvwbkkoil.supabase.co")
    ) {
      const match =
        trimmed.match(/\/o\/(.+?)(\?|$)/) ||
        trimmed.match(/\/storage\/v1\/object\/public\/(.+?)(\?|$)/);
      if (match && match[1]) {
        try {
          const decodedPath = decodeURIComponent(match[1]);
          return resolveCachedPhoto(
            toAbsoluteMediaUrl(
              `/api/atfal-db?media=1&path=${encodeURIComponent(decodedPath)}`
            )
          );
        } catch (_) {}
      }
      return "";
    }

    // Standard storage bucket patterns (relative paths)
    const storagePatterns = [
      "child profile pictures/",
      "child_profile_pictures/",
      "profiles/",
      "student-photos/",
      "student_photos/",
      "teacher_photos/",
      "teacher-photos/",
      "muhaffezat atfal/",
      "muhaffezat_atfal/",
    ];
    if (storagePatterns.some((pattern) => trimmed.startsWith(pattern))) {
      return toAbsoluteMediaUrl(
        `/api/atfal-db?media=1&path=${encodeURIComponent(trimmed)}`
      );
    }

    // Bare image filenames (e.g. "IMG_8571.png", "student.jpg")
    if (
      !trimmed.includes("/") &&
      !trimmed.includes("\\") &&
      /\.(jpe?g|png|webp|gif|svg)$/i.test(trimmed)
    ) {
      return toAbsoluteMediaUrl(
        `/api/atfal-db?media=1&path=${encodeURIComponent("student-photos/" + trimmed)}`
      );
    }

    // Safe root-relative asset paths
    if (
      trimmed.startsWith("/assets/") ||
      trimmed.startsWith("/images/") ||
      trimmed.startsWith("/icons/") ||
      trimmed.startsWith("./assets/") ||
      trimmed.startsWith("/api/")
    ) {
      return toAbsoluteMediaUrl(trimmed);
    }

    if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
      try {
        const host = new URL(trimmed).hostname;
        if (DEAD_PHOTO_HOSTS.some((dh) => host.includes(dh))) {
          return "";
        }
      } catch (_) {
        return "";
      }
      return trimmed;
    }

    if (trimmed.startsWith("/")) {
      return toAbsoluteMediaUrl(trimmed);
    }

    return "";
  } catch (_) {
    return "";
  }
}

const PRELOADED_PHOTO_URLS = new Set();
const MEMORY_PHOTO_CACHE = new Map();
const FAILED_PHOTO_URLS = new Set();

function resolveCachedPhoto(resolved) {
  if (!resolved) return "";
  if (FAILED_PHOTO_URLS.has(resolved)) return "";
  return MEMORY_PHOTO_CACHE.get(resolved) || resolved;
}

/**
 * Eagerly preloads and decodes all student profile pictures in parallel batches,
 * warming both the browser's immutable HTTP/memory cache and Cache Storage
 * so avatars appear instantaneously across refreshes and page navigation.
 */
export function preloadStudentPhotos(students = []) {
  if (typeof window === "undefined" || !Array.isArray(students) || students.length === 0) {
    return Promise.resolve();
  }

  const urlsToLoad = [];
  for (const s of students) {
    if (!s) continue;
    const raw =
      s.photoUrl ||
      s.photo_url ||
      s.avatar_url ||
      s.photo ||
      s.image ||
      "";
    const resolved = cleanPhotoUrl(raw);
    if (!resolved || PRELOADED_PHOTO_URLS.has(resolved)) continue;
    PRELOADED_PHOTO_URLS.add(resolved);
    if (!resolved.startsWith("data:") && !resolved.startsWith("blob:")) {
      urlsToLoad.push(resolved);
    }
  }

  if (urlsToLoad.length === 0) return Promise.resolve();

  const BATCH_SIZE = 10;
  let index = 0;

  const runBatch = () => {
    const slice = urlsToLoad.slice(index, index + BATCH_SIZE);
    index += BATCH_SIZE;
    if (slice.length === 0) return Promise.resolve();

    const batchPromise = Promise.all(
      slice.map(
        (url) =>
          new Promise((resolve) => {
            try {
              const img = new Image();
              img.decoding = "async";
              if ("fetchPriority" in img) img.fetchPriority = "high";
              img.onload = () => {
                if (typeof img.decode === "function") {
                  img.decode().catch(() => {}).finally(resolve);
                } else {
                  resolve();
                }
              };
              img.onerror = resolve;
              img.src = url;
            } catch (_) {
              resolve();
            }
          }),
      ),
    ).then(() => {
      if (index < urlsToLoad.length) {
        runBatch();
      }
    });

    // Also persist in Cache Storage & in-memory blob map for instant 0ms hits
    if (typeof window.caches !== "undefined") {
      window.caches
        .open("mauze-student-photos-v1")
        .then((cache) => {
          slice.forEach((url) => {
            cache.match(url).then((hit) => {
              if (hit && hit.ok) {
                if (!MEMORY_PHOTO_CACHE.has(url)) {
                  hit.clone().blob().then((blob) => {
                    if (blob && blob.size > 0) {
                      MEMORY_PHOTO_CACHE.set(url, URL.createObjectURL(blob));
                    }
                  }).catch(() => {});
                }
                return;
              }
              fetch(url, { mode: "cors", cache: "force-cache" })
                .then((res) => {
                  if (res && res.ok) {
                    const clonedForMem = res.clone();
                    cache.put(url, res).catch(() => {});
                    clonedForMem.blob().then((blob) => {
                      if (blob && blob.size > 0) {
                        MEMORY_PHOTO_CACHE.set(url, URL.createObjectURL(blob));
                      }
                    }).catch(() => {});
                  } else if (res && (res.status === 404 || res.status === 402 || res.status === 410)) {
                    FAILED_PHOTO_URLS.add(url);
                  }
                })
                .catch(() => {});
            }).catch(() => {});
          });
        })
        .catch(() => {});
    }

    return batchPromise;
  };

  return runBatch();
}

