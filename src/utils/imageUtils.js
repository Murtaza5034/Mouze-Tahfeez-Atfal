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
function toAbsoluteMediaUrl(path) {
  if (!path || !path.startsWith("/")) return path;
  const isAppOrLocal =
    typeof window !== "undefined" &&
    (window.location?.protocol === "capacitor:" ||
      window.location?.protocol === "file:" ||
      window.location?.protocol === "ionic:" ||
      window.location?.hostname === "localhost" ||
      window.location?.hostname === "127.0.0.1");
  return isAppOrLocal ? `https://mouze-tahfeez-atfal.vercel.app${path}` : path;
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

    // Direct Oracle PostgreSQL media endpoint
    if (
      trimmed.includes("/api/atfal-db?media") ||
      trimmed.includes("/api/atfal-media") ||
      trimmed.includes("/api/image-proxy")
    ) {
      let resolved = trimmed;
      if (resolved.includes("/api/atfal-media")) {
        resolved = resolved.replace("/api/atfal-media", "/api/atfal-db?media=1");
      }
      if (!resolved.includes("media=")) {
        resolved = resolved.replace("/api/atfal-db?", "/api/atfal-db?media=1&");
      }
      return toAbsoluteMediaUrl(resolved);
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
          return toAbsoluteMediaUrl(
            `/api/atfal-db?media=1&path=${encodeURIComponent(decodedPath)}`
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

