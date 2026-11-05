package com.mauzetahfeez.myapp;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.app.DownloadManager;
import android.location.Location;
import android.location.LocationManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.KeyEvent;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.URLUtil;
import android.widget.Toast;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.BridgeActivity;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

public class MainActivity extends BridgeActivity {

    private static final int STORAGE_PERMISSION_REQUEST_CODE = 1001;
    private static final int MEDIA_PERMISSION_REQUEST_CODE = 2002;
    private static final int LOCATION_PERMISSION_REQUEST_CODE = 3003;
    private static final int BG_LOCATION_PERMISSION_REQUEST_CODE = 3004;

    private WebView webView;
    private SharedPreferences prefs;
    private volatile boolean isStudentCallLocked = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        prefs = getSharedPreferences("mauze_prefs", MODE_PRIVATE);

        super.onCreate(savedInstanceState);

        // Create FCM notification channel for Android 8.0+
        createNotificationChannel();

        // Prompt for camera and audio permissions for WebRTC calling
        requestMediaPermissions();

        // Expose bridges to the WebView as early as possible
        // Note: configureWebView() also registers these after WebView is fully set up.
        // This early registration ensures bridges are available before page load completes.
        try {
            WebView wv = getBridge().getWebView();
            if (wv != null) {
                wv.addJavascriptInterface(new MauzeNotifBridge(), "MauzeNotifBridge");
                wv.addJavascriptInterface(new MauzeMediaPermissionBridge(), "MauzeMediaPermissionBridge");
                wv.addJavascriptInterface(new MauzeBackLockBridge(), "MauzeBackLockBridge");
                wv.addJavascriptInterface(new MauzeLocationBridge(), "MauzeLocationBridge");
            }
        } catch (Exception ignored) {}

        getBridge().getWebView().post(() -> {
            webView = getBridge().getWebView();
            if (webView != null) {
                configureWebView();
            }
        });

        // Capture a notification tap that arrives while the app is backgrounded
        // (cold-start taps arrive in SplashActivity instead).
        saveNotificationTap(getIntent());

        setupDownloadListener();

        // Zero-open attendance: re-arm the background service on every app
        // launch (covers post-reboot on Android 12+, where the boot receiver
        // is not allowed to start foreground services by itself).
        try {
            SharedPreferences att = getSharedPreferences(
                    AttendanceAutoMarkService.PREFS_CTX, MODE_PRIVATE);
            boolean enabled = att.getBoolean("enabled", false);
            String savedTeacher = att.getString("teacher_id", "");
            boolean hasFgLoc = ContextCompat.checkSelfPermission(this,
                    android.Manifest.permission.ACCESS_FINE_LOCATION)
                    == PackageManager.PERMISSION_GRANTED
                    || ContextCompat.checkSelfPermission(this,
                    android.Manifest.permission.ACCESS_COARSE_LOCATION)
                    == PackageManager.PERMISSION_GRANTED;
            if (enabled && savedTeacher != null && !savedTeacher.isEmpty() && hasFgLoc) {
                AttendanceAutoMarkService.start(this);
            }
        } catch (Exception ignored) {}
    }

    /**
     * Create the notification channel used by FCM pushes.
     */
    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            String channelId = "mauze-tahfeez-notifications";
            String channelName = "Mauze Tahfeez Notifications";
            String channelDesc = "Notifications for leave requests, announcements, and messages";
            int importance = NotificationManager.IMPORTANCE_HIGH;
            NotificationChannel channel = new NotificationChannel(channelId, channelName, importance);
            channel.setDescription(channelDesc);
            channel.enableVibration(true);
            channel.setVibrationPattern(new long[]{200, 100, 200});
            channel.setShowBadge(true);
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);

            AudioAttributes audioAttributes = new AudioAttributes.Builder()
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .build();
            Uri soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            channel.setSound(soundUri, audioAttributes);

            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        saveNotificationTap(intent);
        try {
            WebView wv = webView != null ? webView : (getBridge() != null ? getBridge().getWebView() : null);
            if (wv != null && prefs != null) {
                String pending = prefs.getString("pending_notif_tap", null);
                if (pending != null && !pending.isEmpty()) {
                    wv.post(() -> {
                        wv.evaluateJavascript("window.dispatchEvent(new CustomEvent('mauze:notification-tap', { detail: " + pending + " }));", null);
                    });
                }
            }
        } catch (Exception ignored) {}
    }

    /**
     * Preserve the tapped FCM notification's data into SharedPreferences so the
     * web app can deep-link to the EXACT page the notification belongs to.
     */
    private void saveNotificationTap(Intent intent) {
        if (intent == null || prefs == null) return;
        Bundle extras = intent.getExtras();
        if (extras == null || extras.isEmpty()) return;
        boolean isNotifTap = extras.containsKey("google.message_id")
                || extras.containsKey("redirectPage")
                || extras.containsKey("redirect_page")
                || extras.containsKey("type")
                || extras.containsKey("notification_id")
                || extras.containsKey("google.c.a.e");
        if (!isNotifTap) return;
        JSONObject obj = new JSONObject();
        for (String key : extras.keySet()) {
            Object value = extras.get(key);
            if (value instanceof String) {
                try { obj.put(key, (String) value); } catch (JSONException ignored) {}
            } else if (value instanceof Number || value instanceof Boolean) {
                try { obj.put(key, value); } catch (JSONException ignored) {}
            }
        }
        prefs.edit()
                .putString("pending_notif_tap", obj.toString())
                .apply();
    }

    /**
     * JavascriptInterface exposed as {@code window.MauzeNotifBridge} so the web
     * app can read + clear the pending notification tap on startup.
     */
    private class MauzeNotifBridge {
        @JavascriptInterface
        public String getPendingNotifTap() {
            return prefs != null ? prefs.getString("pending_notif_tap", null) : null;
        }

        @JavascriptInterface
        public void clearPendingNotifTap() {
            if (prefs != null) prefs.edit().remove("pending_notif_tap").apply();
        }
    }

    public void requestStoragePermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            if (ContextCompat.checkSelfPermission(this, android.Manifest.permission.WRITE_EXTERNAL_STORAGE)
                    != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(
                        this,
                        new String[]{android.Manifest.permission.WRITE_EXTERNAL_STORAGE,
                                     android.Manifest.permission.READ_EXTERNAL_STORAGE},
                        STORAGE_PERMISSION_REQUEST_CODE
                );
            }
        }
    }

    public void requestMediaPermissions() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            boolean hasCam = ContextCompat.checkSelfPermission(this, android.Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
            boolean hasMic = ContextCompat.checkSelfPermission(this, android.Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
            if (!hasCam || !hasMic) {
                ActivityCompat.requestPermissions(
                        this,
                        new String[]{
                                android.Manifest.permission.CAMERA,
                                android.Manifest.permission.RECORD_AUDIO,
                                android.Manifest.permission.MODIFY_AUDIO_SETTINGS
                        },
                        MEDIA_PERMISSION_REQUEST_CODE
                );
            }
        }
    }

    public void requestLocationPermissions() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            boolean hasFine = ContextCompat.checkSelfPermission(this, android.Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
            boolean hasCoarse = ContextCompat.checkSelfPermission(this, android.Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
            if (!hasFine || !hasCoarse) {
                ActivityCompat.requestPermissions(
                        this,
                        new String[]{
                                android.Manifest.permission.ACCESS_FINE_LOCATION,
                                android.Manifest.permission.ACCESS_COARSE_LOCATION
                        },
                        LOCATION_PERMISSION_REQUEST_CODE
                );
            } else {
                if (webView != null) {
                    webView.post(() -> {
                        webView.evaluateJavascript("window.dispatchEvent(new CustomEvent('mauze-location-permission-result', { detail: { granted: true } }));", null);
                    });
                }
            }
        } else {
            if (webView != null) {
                webView.post(() -> {
                    webView.evaluateJavascript("window.dispatchEvent(new CustomEvent('mauze-location-permission-result', { detail: { granted: true } }));", null);
                });
            }
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == BG_LOCATION_PERMISSION_REQUEST_CODE) {
            boolean granted = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            if (webView != null) {
                webView.post(() -> {
                    webView.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('mauze-bg-location-result', { detail: { granted: " + granted + " } }));",
                        null
                    );
                });
            }
            if (granted) {
                AttendanceAutoMarkService.start(this);
            }
            return;
        }
        if (requestCode == LOCATION_PERMISSION_REQUEST_CODE) {
            boolean granted = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            if (webView != null) {
                webView.post(() -> {
                    // Dispatch permission result first
                    webView.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('mauze-location-permission-result', { detail: { granted: " + granted + " } }));",
                        null
                    );
                    // If granted but GPS/Location provider is OFF, immediately notify JS to open settings
                    if (granted) {
                        boolean gpsOn = false;
                        try {
                            LocationManager lm = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
                            if (lm != null) {
                                gpsOn = lm.isProviderEnabled(LocationManager.GPS_PROVIDER)
                                     || lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER);
                            }
                        } catch (Exception ignored) { gpsOn = true; }
                        if (!gpsOn) {
                            webView.evaluateJavascript(
                                "window.dispatchEvent(new CustomEvent('mauze-gps-disabled'));",
                                null
                            );
                        }
                    }
                });
            }
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        if (webView != null) {
            webView.post(() -> {
                webView.evaluateJavascript("window.dispatchEvent(new CustomEvent('mauze-app-resumed'));", null);
            });
        }
    }

    private class MauzeLocationBridge {
        @JavascriptInterface
        public boolean hasLocationPermission() {
            boolean hasFine = ContextCompat.checkSelfPermission(MainActivity.this, android.Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
            boolean hasCoarse = ContextCompat.checkSelfPermission(MainActivity.this, android.Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
            return hasFine || hasCoarse;
        }

        @JavascriptInterface
        public boolean isGpsEnabled() {
            try {
                LocationManager lm = (LocationManager) MainActivity.this.getSystemService(Context.LOCATION_SERVICE);
                if (lm == null) return false;
                return lm.isProviderEnabled(LocationManager.GPS_PROVIDER) ||
                       lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER);
            } catch (Exception ignored) {
                return true;
            }
        }

        @JavascriptInterface
        public void requestLocationPermission() {
            runOnUiThread(() -> MainActivity.this.requestLocationPermissions());
        }

        @JavascriptInterface
        public void openLocationSettings() {
            try {
                Intent intent = new Intent(android.provider.Settings.ACTION_LOCATION_SOURCE_SETTINGS);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                MainActivity.this.startActivity(intent);
            } catch (Exception ignored) {
                openAppSettings();
            }
        }

        @JavascriptInterface
        public void openAppSettings() {
            try {
                Intent intent = new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                intent.setData(Uri.fromParts("package", MainActivity.this.getPackageName(), null));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                MainActivity.this.startActivity(intent);
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public String getNativeLocation() {
            try {
                if (!hasLocationPermission()) return null;
                LocationManager lm = (LocationManager) MainActivity.this.getSystemService(Context.LOCATION_SERVICE);
                if (lm == null) return null;

                Location bestLoc = null;
                // Collect last known from all enabled providers
                for (String provider : lm.getProviders(true)) {
                    try {
                        Location l = lm.getLastKnownLocation(provider);
                        if (l == null) continue;
                        long ageMs = System.currentTimeMillis() - l.getTime();
                        // Prefer recent (< 2min) and accurate fixes
                        if (bestLoc == null
                                || (ageMs < 120000 && l.getAccuracy() < bestLoc.getAccuracy())) {
                            bestLoc = l;
                        }
                    } catch (SecurityException ignored) {}
                }
                if (bestLoc != null) {
                    JSONObject obj = new JSONObject();
                    obj.put("lat", bestLoc.getLatitude());
                    obj.put("lng", bestLoc.getLongitude());
                    obj.put("accuracy", (double) bestLoc.getAccuracy());
                    obj.put("time", bestLoc.getTime());
                    return obj.toString();
                }
            } catch (Exception ignored) {}
            return null;
        }

        /**
         * Requests a fresh one-shot GPS fix and dispatches result to JS as
         * 'mauze-native-location-result' CustomEvent with { lat, lng, accuracy }.
         * Falls back silently if GPS is unavailable.
         */
        @JavascriptInterface
        public void requestFreshLocation() {
            try {
                if (!hasLocationPermission()) return;
                LocationManager lm = (LocationManager) MainActivity.this.getSystemService(Context.LOCATION_SERVICE);
                if (lm == null) return;

                // Choose best available provider (prefer GPS, fall back to network)
                String provider = null;
                if (lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                    provider = LocationManager.GPS_PROVIDER;
                } else if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                    provider = LocationManager.NETWORK_PROVIDER;
                }
                if (provider == null) return;

                final String finalProvider = provider;
                runOnUiThread(() -> {
                    try {
                        lm.requestSingleUpdate(finalProvider, new android.location.LocationListener() {
                            @Override
                            public void onLocationChanged(android.location.Location location) {
                                if (webView == null) return;
                                try {
                                    JSONObject obj = new JSONObject();
                                    obj.put("lat", location.getLatitude());
                                    obj.put("lng", location.getLongitude());
                                    obj.put("accuracy", (double) location.getAccuracy());
                                    obj.put("time", location.getTime());
                                    String js = "window.dispatchEvent(new CustomEvent('mauze-native-location-result', { detail: " + obj.toString() + " }));";
                                    webView.post(() -> webView.evaluateJavascript(js, null));
                                } catch (Exception ignored) {}
                            }
                            @Override public void onStatusChanged(String p, int s, android.os.Bundle e) {}
                            @Override public void onProviderEnabled(String p) {}
                            @Override public void onProviderDisabled(String p) {}
                        }, null);
                    } catch (SecurityException | IllegalArgumentException ignored) {}
                });
            } catch (Exception ignored) {}
        }
        // ---------------------------------------------------------------
        // Zero-open attendance: teacher context + background permission
        // ---------------------------------------------------------------

        /**
         * Saves teacher + venue snapshot for the zero-open background service.
         * Expected JSON: { teacher_id, teacher_name, is_kibar,
         *   venue_lat, venue_lng, radius, venue_name,
         *   start_time, end_time, active_days: [...] }
         * Starts the service immediately when foreground location is granted.
         */
        @JavascriptInterface
        public void saveTeacherAttendanceContext(String json) {
            try {
                if (json == null || json.isEmpty()) return;
                JSONObject o = new JSONObject(json);
                String teacherId = o.optString("teacher_id", "").trim();
                if (teacherId.isEmpty()) return;
                SharedPreferences att = MainActivity.this.getSharedPreferences(
                        AttendanceAutoMarkService.PREFS_CTX, MODE_PRIVATE);
                SharedPreferences.Editor ed = att.edit();
                ed.putString("teacher_id", teacherId);
                ed.putString("teacher_name", o.optString("teacher_name", "Teacher"));
                ed.putBoolean("is_kibar", o.optBoolean("is_kibar", false));
                // Venue + window snapshot so the service works even offline
                JSONObject snap = new JSONObject();
                if (o.has("venue_lat")) snap.put("venue_lat", o.optDouble("venue_lat"));
                if (o.has("venue_lng")) snap.put("venue_lng", o.optDouble("venue_lng"));
                if (o.has("radius")) snap.put("radius", o.optDouble("radius"));
                if (o.has("venue_name")) snap.put("venue_name", o.optString("venue_name"));
                if (o.has("start_time")) snap.put("start_time", o.optString("start_time"));
                if (o.has("end_time")) snap.put("end_time", o.optString("end_time"));
                if (o.has("active_days")) snap.put("active_days", o.opt("active_days"));
                ed.putString("settings_snapshot", snap.toString());
                ed.putLong("settings_snapshot_time", System.currentTimeMillis());
                ed.putBoolean("enabled", true);
                ed.apply();

                if (hasLocationPermission()) {
                    AttendanceAutoMarkService.start(MainActivity.this);
                }
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void startAttendanceAutoMark() {
            try {
                SharedPreferences att = MainActivity.this.getSharedPreferences(
                        AttendanceAutoMarkService.PREFS_CTX, MODE_PRIVATE);
                if (!att.contains("teacher_id")) return;
                att.edit().putBoolean("enabled", true).apply();
                if (hasLocationPermission()) {
                    AttendanceAutoMarkService.start(MainActivity.this);
                }
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void stopAttendanceAutoMark() {
            try {
                SharedPreferences att = MainActivity.this.getSharedPreferences(
                        AttendanceAutoMarkService.PREFS_CTX, MODE_PRIVATE);
                att.edit().putBoolean("enabled", false).apply();
                AttendanceAutoMarkService.stop(MainActivity.this);
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public boolean isAttendanceAutoMarkRunning() {
            try {
                android.app.ActivityManager am = (android.app.ActivityManager)
                        MainActivity.this.getSystemService(Context.ACTIVITY_SERVICE);
                if (am != null) {
                    for (android.app.ActivityManager.RunningServiceInfo s
                            : am.getRunningServices(Integer.MAX_VALUE)) {
                        if (AttendanceAutoMarkService.class.getName()
                                .equals(s.service.getClassName())) {
                            return true;
                        }
                    }
                }
            } catch (Exception ignored) {}
            return false;
        }

        @JavascriptInterface
        public boolean hasBackgroundLocationPermission() {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return hasLocationPermission();
            return ContextCompat.checkSelfPermission(MainActivity.this,
                    android.Manifest.permission.ACCESS_BACKGROUND_LOCATION)
                    == PackageManager.PERMISSION_GRANTED;
        }

        /**
         * Android 10: system dialog. Android 11+: must go through Settings —
         * opens app settings so the teacher can pick "Allow all the time".
         */
        @JavascriptInterface
        public void requestBackgroundLocationPermission() {
            runOnUiThread(() -> {
                try {
                    if (!hasLocationPermission()) {
                        MainActivity.this.requestLocationPermissions();
                        return;
                    }
                    if (Build.VERSION.SDK_INT == Build.VERSION_CODES.Q) {
                        ActivityCompat.requestPermissions(MainActivity.this,
                                new String[]{
                                        android.Manifest.permission.ACCESS_BACKGROUND_LOCATION},
                                BG_LOCATION_PERMISSION_REQUEST_CODE);
                    } else if (Build.VERSION.SDK_INT > Build.VERSION_CODES.Q) {
                        runOnUiThread(() -> Toast.makeText(MainActivity.this,
                                "Select Location → 'Allow all the time' for zero-open auto-mark",
                                Toast.LENGTH_LONG).show());
                        openAppSettings();
                    } else {
                        if (webView != null) {
                            webView.post(() -> webView.evaluateJavascript(
                                "window.dispatchEvent(new CustomEvent('mauze-bg-location-result', { detail: { granted: true } }));",
                                null));
                        }
                    }
                } catch (Exception ignored) {}
            });
        }

        @JavascriptInterface
        public void onAttendanceMarked(String dateKey) {
            try {
                if (dateKey == null || dateKey.isEmpty()) return;
                SharedPreferences att = MainActivity.this.getSharedPreferences(
                        AttendanceAutoMarkService.PREFS_CTX, MODE_PRIVATE);
                att.edit().putString("last_marked_date", dateKey).apply();
            } catch (Exception ignored) {}
        }
    }  // end MauzeLocationBridge

    private class MauzeMediaPermissionBridge {
        @JavascriptInterface
        public boolean hasMediaPermissions() {
            boolean hasCam = ContextCompat.checkSelfPermission(MainActivity.this, android.Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
            boolean hasMic = ContextCompat.checkSelfPermission(MainActivity.this, android.Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
            return hasCam && hasMic;
        }

        @JavascriptInterface
        public void requestMediaPermissions() {
            runOnUiThread(() -> MainActivity.this.requestMediaPermissions());
        }
    }

    private class MauzeBackLockBridge {
        @JavascriptInterface
        public void setCallLocked(boolean locked) {
            isStudentCallLocked = locked;
        }

        @JavascriptInterface
        public boolean isCallLocked() {
            return isStudentCallLocked;
        }
    }

    private class MauzeDownloadInterface {
        @JavascriptInterface
        public boolean download(String base64Data, String fileName) {
            try {
                byte[] fileBytes = Base64.decode(base64Data, Base64.DEFAULT);
                String subfolder = getMauzeSubfolder(fileName);

                boolean saved = saveViaMediaStore(fileBytes, fileName, subfolder);

                if (!saved) {
                    saved = saveViaDirectFile(fileBytes, fileName, subfolder);
                }

                if (!saved) {
                    saved = saveViaLegacyFile(fileBytes, fileName, subfolder);
                }

                if (saved) {
                    return true;
                } else {
                    runOnUiThread(() ->
                        Toast.makeText(MainActivity.this,
                                "Download failed. Please check storage permissions.",
                                Toast.LENGTH_LONG).show()
                    );
                    return false;
                }
            } catch (Exception e) {
                e.printStackTrace();
                runOnUiThread(() ->
                    Toast.makeText(MainActivity.this,
                            "Download error: " + e.getMessage(),
                            Toast.LENGTH_LONG).show()
                );
                return false;
            }
        }

        @JavascriptInterface
        public String downloadAndGetPath(String base64Data, String fileName) {
            boolean ok = download(base64Data, fileName);
            if (ok) {
                String subfolder = getMauzeSubfolder(fileName);
                return "Mauze Tahfeez/" + subfolder + "/" + fileName;
            }
            return "";
        }

        @JavascriptInterface
        public void requestStorageAccess() {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
                requestStoragePermission();
            }
        }

        @JavascriptInterface
        public boolean isStorageAccessGranted() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                return true;
            }
            return ContextCompat.checkSelfPermission(MainActivity.this,
                    android.Manifest.permission.WRITE_EXTERNAL_STORAGE)
                    == PackageManager.PERMISSION_GRANTED;
        }

        @JavascriptInterface
        public String getSaveLocationPath() {
            return "Mauze Tahfeez/";
        }

        private boolean saveViaMediaStore(byte[] fileBytes, String fileName,
                                          String subfolder) {
            try {
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, fileName);
                values.put(MediaStore.Downloads.MIME_TYPE, getMimeType(fileName));
                String relativePath = "Mauze Tahfeez/" + subfolder;
                values.put(MediaStore.Downloads.RELATIVE_PATH, relativePath);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    Uri uri = getContentResolver().insert(
                            MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri != null) {
                        try (OutputStream os = getContentResolver().openOutputStream(uri)) {
                            if (os != null) {
                                os.write(fileBytes);
                                os.flush();
                            } else {
                                return false;
                            }
                        }
                        runOnUiThread(() ->
                            Toast.makeText(MainActivity.this,
                                    "Saved to " + relativePath + "/",
                                    Toast.LENGTH_SHORT).show()
                        );
                        return true;
                    }
                }
            } catch (Exception ignored) {}
            return false;
        }

        private boolean saveViaDirectFile(byte[] fileBytes, String fileName,
                                          String subfolder) {
            try {
                File downloadsDir = Environment.getExternalStoragePublicDirectory(
                        Environment.DIRECTORY_DOWNLOADS);
                File mauzeDir = new File(downloadsDir, "Mauze Tahfeez/" + subfolder);
                if (!mauzeDir.exists()) {
                    mauzeDir.mkdirs();
                }
                File destFile = new File(mauzeDir, fileName);
                try (FileOutputStream fos = new FileOutputStream(destFile)) {
                    fos.write(fileBytes);
                    fos.flush();
                }
                Intent intent = new Intent(Intent.ACTION_MEDIA_SCANNER_SCAN_FILE);
                intent.setData(Uri.fromFile(destFile));
                sendBroadcast(intent);
                runOnUiThread(() ->
                    Toast.makeText(MainActivity.this,
                            "Saved to Mauze Tahfeez/" + subfolder + "/",
                            Toast.LENGTH_SHORT).show()
                );
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }

        private boolean saveViaLegacyFile(byte[] fileBytes, String fileName,
                                          String subfolder) {
            try {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
                    if (ContextCompat.checkSelfPermission(MainActivity.this,
                            android.Manifest.permission.WRITE_EXTERNAL_STORAGE)
                            != PackageManager.PERMISSION_GRANTED) {
                        requestStoragePermission();
                        return false;
                    }
                }
                File downloadsDir = Environment.getExternalStoragePublicDirectory(
                        Environment.DIRECTORY_DOWNLOADS);
                File mauzeDir = new File(downloadsDir, "Mauze Tahfeez/" + subfolder);
                if (!mauzeDir.exists()) {
                    mauzeDir.mkdirs();
                }
                File destFile = new File(mauzeDir, fileName);
                try (FileOutputStream fos = new FileOutputStream(destFile)) {
                    fos.write(fileBytes);
                    fos.flush();
                }
                Intent intent = new Intent(Intent.ACTION_MEDIA_SCANNER_SCAN_FILE);
                intent.setData(Uri.fromFile(destFile));
                sendBroadcast(intent);
                runOnUiThread(() ->
                    Toast.makeText(MainActivity.this,
                            "Saved to Mauze Tahfeez/" + subfolder + "/",
                            Toast.LENGTH_SHORT).show()
                );
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }
    }

    private void configureWebView() {
        WebSettings settings = webView.getSettings();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        }

        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        settings.setRenderPriority(WebSettings.RenderPriority.HIGH);
        settings.setLayoutAlgorithm(WebSettings.LayoutAlgorithm.NARROW_COLUMNS);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);

        settings.setJavaScriptEnabled(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(true);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);
        }

        settings.setLoadsImagesAutomatically(true);
        settings.setBlockNetworkImage(false);

        settings.setAllowFileAccess(true);
        settings.setAllowFileAccessFromFileURLs(true);
        settings.setAllowUniversalAccessFromFileURLs(true);

        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setGeolocationEnabled(true);

        webView.addJavascriptInterface(
                new MauzeDownloadInterface(), "MauzeDownloader");

        webView.addJavascriptInterface(new MauzeNotifBridge(), "MauzeNotifBridge");
        webView.addJavascriptInterface(new MauzeMediaPermissionBridge(), "MauzeMediaPermissionBridge");
        webView.addJavascriptInterface(new MauzeBackLockBridge(), "MauzeBackLockBridge");
        webView.addJavascriptInterface(new MauzeLocationBridge(), "MauzeLocationBridge");
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            if (isStudentCallLocked) {
                runOnUiThread(() -> {
                    if (webView != null) {
                        webView.evaluateJavascript("window.dispatchEvent(new CustomEvent('tahfeez-back-blocked'));", null);
                    }
                    Toast.makeText(MainActivity.this, "Online Tahfeez class is in progress. Please stay in class or end call.", Toast.LENGTH_SHORT).show();
                });
                return true; // Completely consume event to disallow leaving active class
            }
            if (webView != null && webView.canGoBack()) {
                webView.goBack();
                return true;
            }
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    public void onBackPressed() {
        if (isStudentCallLocked) {
            runOnUiThread(() -> {
                if (webView != null) {
                    webView.evaluateJavascript("window.dispatchEvent(new CustomEvent('tahfeez-back-blocked'));", null);
                }
                Toast.makeText(MainActivity.this, "Online Tahfeez class is in progress. Please stay in class or end call.", Toast.LENGTH_SHORT).show();
            });
            return;
        }
        super.onBackPressed();
    }

    private void setupDownloadListener() {
        WebView wv = getBridge().getWebView();
        if (wv == null) {
            // WebView not ready yet; schedule attachment after it's available
            getBridge().getWebView(); // ensure init
            try {
                getBridge().getWebView().post(this::attachDownloadListener);
            } catch (Exception ignored) {}
        } else {
            attachDownloadListener();
        }
    }

    private static String getMauzeSubfolder(String fileName) {
        String lower = fileName.toLowerCase();
        if (lower.endsWith(".pdf")) return "PDF";
        if (lower.endsWith(".csv")) return "CSV";
        if (lower.endsWith(".png") || lower.endsWith(".jpg")
            || lower.endsWith(".jpeg") || lower.endsWith(".gif")
            || lower.endsWith(".webp")) return "Images";
        if (lower.endsWith(".zip") || lower.endsWith(".rar")
            || lower.endsWith(".7z")) return "Archives";
        return "Other";
    }

    private static String getMimeType(String fileName) {
        String lower = fileName.toLowerCase();
        if (lower.endsWith(".pdf")) return "application/pdf";
        if (lower.endsWith(".csv")) return "text/csv";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg"))
            return "image/jpeg";
        if (lower.endsWith(".gif")) return "image/gif";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".zip")) return "application/zip";
        if (lower.endsWith(".rar"))
            return "application/x-rar-compressed";
        if (lower.endsWith(".7z"))
            return "application/x-7z-compressed";
        return "application/octet-stream";
    }

    private void attachDownloadListener() {
        WebView webView = getBridge().getWebView();
        if (webView == null) return;

        webView.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent,
                    String contentDisposition, String mimeType,
                    long contentLength) {

                String fileName = guessFileName(
                        url, contentDisposition, mimeType);

                String subfolder = getMauzeSubfolder(fileName);
                String relativePath = "Mauze Tahfeez/"
                        + subfolder + "/" + fileName;

                try {
                    DownloadManager.Request request =
                            new DownloadManager.Request(Uri.parse(url));

                    request.setTitle(fileName);
                    request.setDescription(
                            "Saving to Mauze Tahfeez/" + subfolder + "/");

                    request.setAllowedOverMetered(true);
                    request.setAllowedOverRoaming(true);

                    request.setNotificationVisibility(
                            DownloadManager.Request
                                    .VISIBILITY_VISIBLE_NOTIFY_COMPLETED);

                    if (Build.VERSION.SDK_INT >= 30) {
                        ContentValues values = new ContentValues();
                        values.put(MediaStore.Downloads.DISPLAY_NAME, fileName);
                        values.put(MediaStore.Downloads.MIME_TYPE,
                                mimeType != null ? mimeType : getMimeType(fileName));
                        values.put(MediaStore.Downloads.RELATIVE_PATH,
                                "Mauze Tahfeez/" + subfolder);
                        Uri destUri = getContentResolver().insert(
                                MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                        if (destUri != null) {
                            request.setDestinationUri(destUri);
                        } else {
                            request.setDestinationInExternalPublicDir(
                                    Environment.DIRECTORY_DOWNLOADS,
                                    relativePath);
                        }
                    } else {
                        request.setDestinationInExternalPublicDir(
                                Environment.DIRECTORY_DOWNLOADS,
                                relativePath);
                    }

                    String cookies =
                            CookieManager.getInstance().getCookie(url);
                    if (cookies != null && !cookies.isEmpty()) {
                        request.addRequestHeader("Cookie", cookies);
                    }

                    request.addRequestHeader("User-Agent", userAgent);

                    if (mimeType != null && !mimeType.isEmpty()) {
                        request.setMimeType(mimeType);
                    }

                    DownloadManager dm = (DownloadManager)
                            getSystemService(Context.DOWNLOAD_SERVICE);
                    if (dm != null) {
                        dm.enqueue(request);

                        runOnUiThread(() ->
                            Toast.makeText(MainActivity.this,
                                    "Downloading to Mauze Tahfeez/"
                                            + subfolder + "/",
                                    Toast.LENGTH_SHORT).show()
                        );
                    }
                } catch (Exception e) {
                    runOnUiThread(() ->
                        Toast.makeText(MainActivity.this,
                                "Download started in browser...",
                                Toast.LENGTH_SHORT).show()
                    );

                    Intent intent = new Intent(
                            Intent.ACTION_VIEW, Uri.parse(url));
                    startActivity(intent);
                }
            }
        });
    }

    private static String guessFileName(String url,
            String contentDisposition, String mimeType) {
        String fileName = URLUtil.guessFileName(
                url, contentDisposition, mimeType);

        if (fileName != null) {
            fileName = fileName.replaceAll("[/\\\\:*?\"<>|]", "_");
        }

        return fileName;
    }
}
