package com.mauzetahfeez.myapp;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;

import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Zero-open teacher attendance service.
 *
 * Runs as a location-type foreground service (START_STICKY + boot receiver),
 * so it keeps working even when the app is fully closed:
 *
 *   1. Loads teacher context saved by the web app (teacher_id, name, section).
 *   2. Loads venue + time-window settings (JS snapshot, else Firestore REST).
 *   3. Every 60s (every 20s while the window is live) checks:
 *      today already marked? -> skip
 *      active day + inside time window? -> get GPS fix
 *      inside geofence radius? -> write attendance doc via Firestore REST
 *      and posts a celebration notification.
 *
 * Firestore collections used (all publicly writable per firestore.rules):
 *   teacher_attendance / kibar_teacher_attendance  (doc id: teacherId_YYYY-MM-DD)
 *   teacher_attendance_settings / kibar_teacher_attendance_settings (doc id: 1)
 *
 * No new Gradle dependencies — plain HttpURLConnection + org.json only.
 */
public class AttendanceAutoMarkService extends Service {

    public static final String PREFS_CTX = "mauze_attendance_ctx";

    private static final String FIRESTORE_PROJECT = "mawaid-b929a";
    // Public client API key (same one shipped in google-services.json).
    private static final String FIRESTORE_KEY = "AIzaSyAxoLoIPRZum286Y0uXM3Vq98V3403L7Uo";
    private static final String FIRESTORE_BASE =
            "https://firestore.googleapis.com/v1/projects/" + FIRESTORE_PROJECT
                    + "/databases/(default)/documents";

    private static final String TRACK_CHANNEL_ID = "mauze-attendance-tracking";
    private static final int NOTIF_ID_TRACKING = 7101;
    private static final int NOTIF_ID_MARKED = 7102;

    private static final long POLL_IDLE_MS = 60_000L;
    private static final long POLL_WINDOW_MS = 4_000L;
    private static final long POLL_APPROACHING_MS = 2_000L;
    private static final long SETTINGS_CACHE_MS = 15 * 60_000L;
    private static final long SETTINGS_SNAPSHOT_MAX_AGE_MS = 24 * 3600_000L;

    // Must mirror web defaults (attendanceSettingsHelper.js)
    private static final String DEF_START = "16:25";
    private static final String DEF_END = "16:35";
    private static final double DEF_LAT = 23.51104;
    private static final double DEF_LNG = 74.0166317;
    private static final double DEF_RADIUS = 15.0;
    private static final String DEF_VENUE = "Burhani Masjid";
    // Late cutoff 4:33 PM — mirrors TeacherSelfAttendanceCard
    private static final int LATE_THRESHOLD_SEC = 16 * 3600 + 33 * 60;

    private static final String[] DEF_DAYS =
            {"Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"};

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final ExecutorService net = Executors.newSingleThreadExecutor();
    private boolean destroyed = false;

    private long lastSettingsFetchMs = 0;
    private JSONObject cachedSettings = null;

    // ------------------------------------------------------------------ lifecycle

    @Override
    public void onCreate() {
        super.onCreate();
        createTrackChannel();
        startForeground(NOTIF_ID_TRACKING, buildTrackingNotification());
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        handler.removeCallbacks(checkRunnable);
        handler.post(checkRunnable);
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        destroyed = true;
        handler.removeCallbacks(checkRunnable);
        net.shutdownNow();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    public static void start(Context ctx) {
        Intent i = new Intent(ctx, AttendanceAutoMarkService.class);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ctx.startForegroundService(i);
            } else {
                ctx.startService(i);
            }
        } catch (Exception ignored) {}
    }

    public static void stop(Context ctx) {
        try {
            ctx.stopService(new Intent(ctx, AttendanceAutoMarkService.class));
        } catch (Exception ignored) {}
    }

    // ------------------------------------------------------------------ main loop

    private final Runnable checkRunnable = new Runnable() {
        @Override
        public void run() {
            if (destroyed) return;
            net.execute(() -> {
                long nextDelay = POLL_IDLE_MS;
                try {
                    nextDelay = doCheck();
                } catch (Exception ignored) {
                    nextDelay = POLL_IDLE_MS;
                }
                final long d = nextDelay;
                handler.post(() -> {
                    if (!destroyed) handler.postDelayed(checkRunnable, d);
                });
            });
        }
    };

    /**
     * One evaluation cycle. Returns ms until the next cycle.
     */
    private long doCheck() {
        SharedPreferences ctx = getSharedPreferences(PREFS_CTX, MODE_PRIVATE);
        if (!ctx.getBoolean("enabled", false)) {
            stopSelf();
            return POLL_IDLE_MS;
        }
        String teacherId = ctx.getString("teacher_id", "");
        if (teacherId == null || teacherId.isEmpty()) {
            stopSelf();
            return POLL_IDLE_MS;
        }
        boolean isKibar = ctx.getBoolean("is_kibar", false);
        String teacherName = ctx.getString("teacher_name", "Teacher");

        String todayKey = todayKey();
        if (todayKey.equals(ctx.getString("last_marked_date", ""))) {
            return POLL_IDLE_MS; // already marked today by this service
        }

        JSONObject settings = resolveSettings(ctx);
        if (!isInWindow(settings)) {
            return POLL_IDLE_MS;
        }

        // Someone (web app or another run) may have marked already — verify remotely.
        String collection = isKibar ? "kibar_teacher_attendance" : "teacher_attendance";
        String docId = teacherId + "_" + todayKey;
        try {
            JSONObject existing = firestoreGet(collection, docId);
            if (existing != null) {
                String status = firestoreString(existing, "status", "");
                if (status.equalsIgnoreCase("present") || status.equalsIgnoreCase("late")) {
                    ctx.edit().putString("last_marked_date", todayKey).apply();
                    return POLL_IDLE_MS;
                }
            }
        } catch (Exception ignored) {}

        if (!hasLocationPermission()) {
            return POLL_IDLE_MS;
        }

        double venueLat = optDouble(settings, "venue_lat", DEF_LAT);
        double venueLng = optDouble(settings, "venue_lng", DEF_LNG);
        double radius = optDouble(settings, "radius", DEF_RADIUS);
        if (radius <= 0) radius = DEF_RADIUS;
        String venueName = optString(settings, "venue_name", DEF_VENUE);

        Location fix = getFix(5_000L);
        if (fix == null) {
            return POLL_WINDOW_MS; // GPS unavailable right now — retry fast
        }
        double dist = haversineMeters(
                fix.getLatitude(), fix.getLongitude(), venueLat, venueLng);
        if (dist > radius) {
            // When close to venue (within 60m), poll every 2s for instant arrival detection
            if (dist <= radius + 60.0) {
                return POLL_APPROACHING_MS;
            }
            return POLL_WINDOW_MS; // not there yet — keep watching closely
        }

        // Inside geofence during window -> mark!
        boolean ok = markAttendance(collection, docId, teacherId, teacherName,
                todayKey, venueName, fix, dist);
        if (ok) {
            ctx.edit().putString("last_marked_date", todayKey).apply();
            showMarkedNotification(teacherName, venueName, dist);
            return POLL_IDLE_MS;
        }
        return POLL_APPROACHING_MS; // write failed — retry fast (2s)
    }

    // ------------------------------------------------------------------ settings

    private JSONObject resolveSettings(SharedPreferences ctx) {
        long now = System.currentTimeMillis();
        // 1. Fresh JS snapshot (saved on every app open)
        try {
            String snap = ctx.getString("settings_snapshot", null);
            long snapTime = ctx.getLong("settings_snapshot_time", 0);
            if (snap != null && (now - snapTime) < SETTINGS_SNAPSHOT_MAX_AGE_MS) {
                return new JSONObject(snap);
            }
        } catch (Exception ignored) {}
        // 2. Memory cache from Firestore
        if (cachedSettings != null && (now - lastSettingsFetchMs) < SETTINGS_CACHE_MS) {
            return cachedSettings;
        }
        // 3. Live fetch from Firestore REST (public read)
        try {
            boolean isKibar = ctx.getBoolean("is_kibar", false);
            String settingsCol = isKibar
                    ? "kibar_teacher_attendance_settings"
                    : "teacher_attendance_settings";
            JSONObject doc = firestoreGet(settingsCol, "1");
            if (doc != null) {
                JSONObject flat = firestoreFlatten(doc);
                cachedSettings = flat;
                lastSettingsFetchMs = now;
                return flat;
            }
        } catch (Exception ignored) {}
        // 4. Stale snapshot / defaults
        try {
            String snap = ctx.getString("settings_snapshot", null);
            if (snap != null) return new JSONObject(snap);
        } catch (Exception ignored) {}
        return defaults();
    }

    private static JSONObject defaults() {
        try {
            JSONObject o = new JSONObject();
            o.put("start_time", DEF_START);
            o.put("end_time", DEF_END);
            o.put("venue_lat", DEF_LAT);
            o.put("venue_lng", DEF_LNG);
            o.put("radius", DEF_RADIUS);
            o.put("venue_name", DEF_VENUE);
            JSONArray days = new JSONArray();
            for (String d : DEF_DAYS) days.put(d);
            o.put("active_days", days);
            return o;
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    private static String optString(JSONObject o, String k, String def) {
        try {
            if (o.has(k) && !o.isNull(k)) {
                Object v = o.get(k);
                if (v instanceof JSONArray) return def;
                String s = String.valueOf(v);
                if (!s.isEmpty() && !"null".equals(s)) return s;
            }
        } catch (Exception ignored) {}
        return def;
    }

    private static double optDouble(JSONObject o, String k, double def) {
        try {
            if (o.has(k) && !o.isNull(k)) {
                Object v = o.get(k);
                if (v instanceof Number) return ((Number) v).doubleValue();
                double d = Double.parseDouble(String.valueOf(v));
                if (!Double.isNaN(d) && Double.isFinite(d)) return d;
            }
        } catch (Exception ignored) {}
        return def;
    }

    private boolean isInWindow(JSONObject s) {
        try {
            Calendar c = Calendar.getInstance();
            int dow = c.get(Calendar.DAY_OF_WEEK); // 1=Sun..7=Sat
            String[] names = {"Sunday", "Monday", "Tuesday", "Wednesday",
                    "Thursday", "Friday", "Saturday"};
            String today = names[dow - 1];

            boolean activeDay = false;
            try {
                Object ad = s.has("active_days") ? s.get("active_days") : null;
                if (ad instanceof JSONArray) {
                    JSONArray arr = (JSONArray) ad;
                    for (int i = 0; i < arr.length(); i++) {
                        String d = String.valueOf(arr.get(i)).trim();
                        if (d.equalsIgnoreCase(today)
                                || d.equalsIgnoreCase(today.substring(0, 3))
                                || d.equals(String.valueOf(dow - 1))) {
                            activeDay = true;
                            break;
                        }
                    }
                } else if (ad != null) {
                    for (String part : String.valueOf(ad).split(",")) {
                        String d = part.trim();
                        if (d.equalsIgnoreCase(today)
                                || d.equalsIgnoreCase(today.substring(0, 3))) {
                            activeDay = true;
                            break;
                        }
                    }
                } else {
                    activeDay = true;
                }
            } catch (Exception ignored) {
                activeDay = true;
            }
            if (!activeDay) return false;

            int nowSec = c.get(Calendar.HOUR_OF_DAY) * 3600
                    + c.get(Calendar.MINUTE) * 60
                    + c.get(Calendar.SECOND);
            int start = parseHm(optString(s, "start_time", DEF_START));
            int end = parseHm(optString(s, "end_time", DEF_END));
            return nowSec >= start && nowSec <= end;
        } catch (Exception e) {
            return false;
        }
    }

    private static int parseHm(String hm) {
        try {
            String[] p = String.valueOf(hm).split(":");
            int h = Integer.parseInt(p[0].trim());
            int m = p.length > 1 ? Integer.parseInt(p[1].trim()) : 0;
            return h * 3600 + m * 60;
        } catch (Exception e) {
            return 0;
        }
    }

    private static String todayKey() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    // ------------------------------------------------------------------ location

    private boolean hasLocationPermission() {
        return ActivityCompat.checkSelfPermission(this,
                android.Manifest.permission.ACCESS_FINE_LOCATION)
                == PackageManager.PERMISSION_GRANTED
                || ActivityCompat.checkSelfPermission(this,
                android.Manifest.permission.ACCESS_COARSE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
    }

    /**
     * Best recent last-known fix, else one fresh single update (blocking, capped).
     */
    private Location getFix(long timeoutMs) {
        try {
            LocationManager lm =
                    (LocationManager) getSystemService(Context.LOCATION_SERVICE);
            if (lm == null) return null;

            Location best = null;
            try {
                for (String p : lm.getProviders(true)) {
                    try {
                        Location l = lm.getLastKnownLocation(p);
                        if (l == null) continue;
                        long age = System.currentTimeMillis() - l.getTime();
                        if (age > 180_000) continue; // Allow up to 3min recent fix
                        if (best == null
                                || (age < 180_000 && l.getAccuracy() < best.getAccuracy())) {
                            best = l;
                        }
                    } catch (SecurityException ignored) {}
                }
            } catch (SecurityException ignored) {}
            if (best != null && best.getAccuracy() <= 35.0f) return best;

            boolean hasGps = false;
            boolean hasNet = false;
            try {
                hasGps = lm.isProviderEnabled(LocationManager.GPS_PROVIDER);
                hasNet = lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER);
            } catch (Exception ignored) {}
            if (!hasGps && !hasNet) return best;

            final Location[] out = new Location[1];
            final Object lock = new Object();
            LocationListener listener = new LocationListener() {
                @Override
                public void onLocationChanged(Location location) {
                    if (location == null) return;
                    synchronized (lock) {
                        if (out[0] == null || location.getAccuracy() < out[0].getAccuracy()) {
                            out[0] = location;
                        }
                        lock.notifyAll();
                    }
                }

                @Override public void onStatusChanged(String p, int s, Bundle e) {}
                @Override public void onProviderEnabled(String p) {}
                @Override public void onProviderDisabled(String p) {}
            };

            final boolean doGps = hasGps;
            final boolean doNet = hasNet;
            Handler main = new Handler(Looper.getMainLooper());
            main.post(() -> {
                try {
                    // Request from both providers in parallel for instant sub-second fix
                    if (doGps) {
                        lm.requestSingleUpdate(LocationManager.GPS_PROVIDER, listener, Looper.getMainLooper());
                    }
                    if (doNet) {
                        lm.requestSingleUpdate(LocationManager.NETWORK_PROVIDER, listener, Looper.getMainLooper());
                    }
                } catch (SecurityException | IllegalArgumentException ignored) {}
            });
            synchronized (lock) {
                try {
                    lock.wait(timeoutMs);
                } catch (InterruptedException ignored) {}
            }
            try {
                main.post(() -> {
                    try {
                        lm.removeUpdates(listener);
                    } catch (Exception ignored) {}
                });
            } catch (Exception ignored) {}
            return out[0] != null ? out[0] : best;
        } catch (Exception e) {
            return null;
        }
    }

    private static double haversineMeters(
            double lat1, double lon1, double lat2, double lon2) {
        final double R = 6371000.0;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        double c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    }

    // ------------------------------------------------------------------ Firestore REST

    private JSONObject firestoreGet(String collection, String docId) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(FIRESTORE_BASE + "/" + collection + "/" + docId
                    + "?key=" + FIRESTORE_KEY);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(10_000);
            conn.setReadTimeout(10_000);
            int code = conn.getResponseCode();
            if (code == 404) return null;
            if (code < 200 || code >= 300) return null;
            String body = readAll(conn.getInputStream());
            return new JSONObject(body);
        } catch (Exception e) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    /** Attendance docs are written by the JS adapter as flat fields. */
    private static String firestoreString(JSONObject doc, String field, String def) {
        try {
            JSONObject fields = doc.optJSONObject("fields");
            if (fields == null) {
                // Already-flattened shape (defensive)
                return doc.optString(field, def);
            }
            JSONObject fv = fields.optJSONObject(field);
            if (fv == null) return def;
            if (fv.has("stringValue")) return fv.optString("stringValue", def);
            if (fv.has("integerValue")) return fv.optString("integerValue", def);
            if (fv.has("doubleValue")) return fv.optString("doubleValue", def);
            if (fv.has("booleanValue")) return String.valueOf(fv.optBoolean(field, false));
            if (fv.has("timestampValue")) return fv.optString("timestampValue", def);
        } catch (Exception ignored) {}
        return def;
    }

    /** Flattens Firestore REST {fields:{k:{stringValue:v}}} into {k:v}. */
    private static JSONObject firestoreFlatten(JSONObject doc) {
        JSONObject flat = new JSONObject();
        try {
            JSONObject fields = doc.optJSONObject("fields");
            if (fields == null) return doc;
            for (java.util.Iterator<String> it = fields.keys(); it.hasNext(); ) {
                String k = it.next();
                JSONObject fv = fields.optJSONObject(k);
                if (fv == null) continue;
                if (fv.has("stringValue")) flat.put(k, fv.optString("stringValue"));
                else if (fv.has("integerValue")) {
                    try {
                        flat.put(k, Long.parseLong(fv.optString("integerValue", "0")));
                    } catch (Exception e) {
                        flat.put(k, fv.optString("integerValue"));
                    }
                } else if (fv.has("doubleValue")) flat.put(k, fv.optDouble("doubleValue"));
                else if (fv.has("booleanValue")) flat.put(k, fv.optBoolean("booleanValue"));
                else if (fv.has("timestampValue")) flat.put(k, fv.optString("timestampValue"));
                else if (fv.has("arrayValue")) {
                    JSONArray out = new JSONArray();
                    JSONObject arr = fv.optJSONObject("arrayValue");
                    JSONArray vals = arr != null ? arr.optJSONArray("values") : null;
                    if (vals != null) {
                        for (int i = 0; i < vals.length(); i++) {
                            JSONObject item = vals.optJSONObject(i);
                            if (item == null) continue;
                            if (item.has("stringValue")) out.put(item.optString("stringValue"));
                            else if (item.has("integerValue")) out.put(item.optString("integerValue"));
                            else if (item.has("doubleValue")) out.put(item.optDouble("doubleValue"));
                            else if (item.has("booleanValue")) out.put(item.optBoolean("booleanValue"));
                        }
                    }
                    flat.put(k, out);
                } else if (fv.has("mapValue")) {
                    flat.put(k, fv.optJSONObject("mapValue"));
                }
            }
        } catch (Exception ignored) {}
        return flat;
    }

    private boolean markAttendance(String collection, String docId, String teacherId,
            String teacherName, String dateKey, String venueName,
            Location fix, double dist) {
        HttpURLConnection conn = null;
        try {
            Calendar c = Calendar.getInstance();
            int nowSec = c.get(Calendar.HOUR_OF_DAY) * 3600
                    + c.get(Calendar.MINUTE) * 60
                    + c.get(Calendar.SECOND);
            boolean isLate = nowSec >= LATE_THRESHOLD_SEC;

            SimpleDateFormat t12 = new SimpleDateFormat("h:mm a", Locale.US);
            String timeDisplay = "@ " + t12.format(new Date());
            SimpleDateFormat iso = new SimpleDateFormat(
                    "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
            iso.setTimeZone(TimeZone.getTimeZone("UTC"));

            JSONObject fields = new JSONObject();
            putStr(fields, "teacher_id", teacherId);
            putStr(fields, "teacher_name", teacherName);
            putStr(fields, "attendance_date", dateKey);
            putStr(fields, "status", isLate ? "Late" : "Present");
            putStr(fields, "attendance_time", timeDisplay);
            putNum(fields, "minutes_present", isLate ? 80 : 90);
            putStr(fields, "note", "Zero-open auto-marked at " + venueName
                    + " via background GPS (" + (isLate ? "Late" : "On Time")
                    + ", " + Math.round(dist) + "m away)");
            putStr(fields, "marked_by", "auto");
            putNum(fields, "latitude", fix.getLatitude());
            putNum(fields, "longitude", fix.getLongitude());
            putNum(fields, "distance_meters", Math.round(dist));
            putStr(fields, "venue_name", venueName);
            putStr(fields, "updated_at", iso.format(new Date()));

            JSONObject body = new JSONObject();
            body.put("fields", fields);

            URL url = new URL(FIRESTORE_BASE + "/" + collection + "/" + docId
                    + "?key=" + FIRESTORE_KEY);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("PATCH");
            conn.setDoOutput(true);
            conn.setConnectTimeout(12_000);
            conn.setReadTimeout(12_000);
            conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
            byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
            conn.setFixedLengthStreamingMode(bytes.length);
            OutputStream os = conn.getOutputStream();
            os.write(bytes);
            os.flush();
            os.close();
            int code = conn.getResponseCode();
            return code >= 200 && code < 300;
        } catch (Exception e) {
            return false;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static void putStr(JSONObject fields, String k, String v) {
        try {
            JSONObject fv = new JSONObject();
            fv.put("stringValue", v == null ? "" : v);
            fields.put(k, fv);
        } catch (Exception ignored) {}
    }

    private static void putNum(JSONObject fields, String k, double v) {
        try {
            JSONObject fv = new JSONObject();
            fv.put("doubleValue", v);
            fields.put(k, fv);
        } catch (Exception ignored) {}
    }

    private static String readAll(InputStream in) throws Exception {
        BufferedReader r = new BufferedReader(
                new InputStreamReader(in, StandardCharsets.UTF_8));
        StringBuilder sb = new StringBuilder();
        char[] buf = new char[4096];
        int n;
        while ((n = r.read(buf)) != -1) sb.append(buf, 0, n);
        return sb.toString();
    }

    // ------------------------------------------------------------------ notifications

    private void createTrackChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(TRACK_CHANNEL_ID,
                    "Attendance auto-mark", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("Keeps zero-open teacher attendance running");
            ch.setShowBadge(false);
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) nm.createNotificationChannel(ch);
        }
    }

    private Notification buildTrackingNotification() {
        Intent launch = getPackageManager()
                .getLaunchIntentForPackage(getPackageName());
        PendingIntent pi = null;
        try {
            pi = PendingIntent.getActivity(this, 0, launch,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        } catch (Exception ignored) {}
        NotificationCompat.Builder b = new NotificationCompat.Builder(this, TRACK_CHANNEL_ID)
                .setContentTitle("Mauze Tahfeez attendance")
                .setContentText("Zero-open auto-mark is active")
                .setSmallIcon(android.R.drawable.ic_menu_mylocation)
                .setOngoing(true)
                .setShowWhen(false);
        if (pi != null) b.setContentIntent(pi);
        return b.build();
    }

    private void showMarkedNotification(
            String teacherName, String venueName, double dist) {
        try {
            SimpleDateFormat t12 = new SimpleDateFormat("h:mm a", Locale.US);
            String when = t12.format(new Date());
            Intent launch = getPackageManager()
                    .getLaunchIntentForPackage(getPackageName());
            PendingIntent pi = PendingIntent.getActivity(this, 1, launch,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            NotificationCompat.Builder b = new NotificationCompat.Builder(
                    this, MyApplication.CHANNEL_ID)
                    .setContentTitle("Mubarakaat! Attendance auto-marked @" + when)
                    .setContentText(teacherName + " • " + venueName
                            + " (" + Math.round(dist) + "m) — no need to open the app")
                    .setStyle(new NotificationCompat.BigTextStyle().bigText(
                            "Your attendance was marked automatically at " + venueName
                                    + " (" + Math.round(dist) + "m away)."))
                    .setSmallIcon(android.R.drawable.ic_menu_mylocation)
                    .setContentIntent(pi)
                    .setAutoCancel(true)
                    .setPriority(NotificationCompat.PRIORITY_HIGH);
            NotificationManager nm =
                    (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.notify(NOTIF_ID_MARKED, b.build());
        } catch (Exception ignored) {}
    }
}
