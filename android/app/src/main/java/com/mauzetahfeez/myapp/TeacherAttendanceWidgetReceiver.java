package com.mauzetahfeez.myapp;

import android.Manifest;
import android.appwidget.AppWidgetManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.Log;
import android.widget.RemoteViews;
import android.widget.Toast;

import androidx.core.content.ContextCompat;
import androidx.core.location.LocationManagerCompat;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Locale;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

public class TeacherAttendanceWidgetReceiver extends BroadcastReceiver {

    private static final String TAG = "TeacherAttReceiver";
    public static final String ACTION_MARK_SELF_ATTENDANCE = "com.mauzetahfeez.myapp.ACTION_MARK_SELF_ATTENDANCE";
    public static final String ACTION_REFRESH_SELF_ATTENDANCE = "com.mauzetahfeez.myapp.ACTION_REFRESH_SELF_ATTENDANCE";

    private static final ExecutorService executor = Executors.newSingleThreadExecutor();
    private static final Handler mainHandler = new Handler(Looper.getMainLooper());

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent != null ? intent.getAction() : null;
        if (action == null) return;

        int appWidgetId = intent.getIntExtra("appWidgetId", AppWidgetManager.INVALID_APPWIDGET_ID);

        if (ACTION_REFRESH_SELF_ATTENDANCE.equals(action)) {
            WidgetDataStore.notifySelfWidget(context);
            WidgetDataStore.playHapticFeedback(context, true);
            Toast.makeText(context, "Teacher Attendance refreshed", Toast.LENGTH_SHORT).show();
            return;
        }

        if (LocationManager.PROVIDERS_CHANGED_ACTION.equals(action)
                || LocationManager.MODE_CHANGED_ACTION.equals(action)) {
            if (isLocationEnabled(context) && WidgetDataStore.consumePendingAutoMarkIfFresh(context, 5 * 60_000L)) {
                String existingStatus = WidgetDataStore.getSelfAttendanceStatus(context);
                if (existingStatus == null || existingStatus.isEmpty()) {
                    handleMarkSelfAttendance(context, AppWidgetManager.INVALID_APPWIDGET_ID);
                }
            }
            return;
        }

        if (ACTION_MARK_SELF_ATTENDANCE.equals(action)) {
            handleMarkSelfAttendance(context, appWidgetId);
        }
    }

    private boolean isLocationEnabled(Context context) {
        try {
            LocationManager lm = (LocationManager) context.getSystemService(Context.LOCATION_SERVICE);
            return lm != null && LocationManagerCompat.isLocationEnabled(lm);
        } catch (Exception e) {
            return false;
        }
    }

    private void openDeviceLocationSettings(Context context) {
        try {
            Intent settingsIntent = new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS);
            settingsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(settingsIntent);
        } catch (Exception e) {
            Log.e(TAG, "Failed to open Location Settings", e);
        }
    }

    private void handleMarkSelfAttendance(Context context, int appWidgetId) {
        // 1. Guard against double-marking
        String existingStatus = WidgetDataStore.getSelfAttendanceStatus(context);
        if (existingStatus != null && !existingStatus.isEmpty()) {
            String time = WidgetDataStore.getSelfAttendanceTime(context);
            Toast.makeText(context, "Attendance already marked for today (" + existingStatus + " at " + time + ")", Toast.LENGTH_LONG).show();
            WidgetDataStore.playHapticFeedback(context, true);
            WidgetDataStore.notifySelfWidget(context);
            return;
        }

        // 2. Check location permissions
        boolean hasFine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        boolean hasCoarse = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;

        if (!hasFine && !hasCoarse) {
            Toast.makeText(context, "Location permission required. Opening Mauze Tahfeez...", Toast.LENGTH_LONG).show();
            WidgetDataStore.playHapticFeedback(context, false);
            try {
                Intent openApp = new Intent(context, MainActivity.class);
                openApp.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                openApp.putExtra("navigate_to", "teacher-attendance");
                context.startActivity(openApp);
            } catch (Exception ignored) {}
            return;
        }

        // 3. If device Location is OFF, immediately redirect to mobile Location ON/OFF settings
        //    and arm auto-mark so as soon as Location is turned ON & in range it marks instantaneously
        if (!isLocationEnabled(context)) {
            WidgetDataStore.setPendingAutoMarkOnLocation(context, true);
            WidgetDataStore.playHapticFeedback(context, false);
            Toast.makeText(context, "Location is OFF — turn ON Location to mark attendance", Toast.LENGTH_LONG).show();
            if (appWidgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
                try {
                    RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_teacher_self_attendance);
                    views.setTextViewText(R.id.widget_status_subtext, "Turn ON Location in Settings...");
                    AppWidgetManager.getInstance(context).partiallyUpdateAppWidget(appWidgetId, views);
                } catch (Exception ignored) {}
            }
            openDeviceLocationSettings(context);
            return;
        }

        // 4. Temporary verifying state on widget
        if (appWidgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
            try {
                RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_teacher_self_attendance);
                views.setTextViewText(R.id.widget_btn_text, "VERIFYING GPS...");
                views.setTextViewText(R.id.widget_status_subtext, "Checking location...");
                AppWidgetManager.getInstance(context).partiallyUpdateAppWidget(appWidgetId, views);
            } catch (Exception ignored) {}
        }

        // 5. Fast background location acquisition and marking
        final PendingResult pendingResult = goAsync();
        executor.execute(() -> {
            try {
                double venueLat = WidgetDataStore.getVenueLat(context);
                double venueLng = WidgetDataStore.getVenueLng(context);
                float venueRadius = WidgetDataStore.getVenueRadius(context);
                String venueName = WidgetDataStore.getVenueName(context);

                Location bestLocation = acquireBestLocationForVenue(context, venueLat, venueLng, venueRadius);

                if (bestLocation == null) {
                    mainHandler.post(() -> {
                        if (!isLocationEnabled(context)) {
                            WidgetDataStore.setPendingAutoMarkOnLocation(context, true);
                            Toast.makeText(context, "Location is OFF — turn ON Location to mark attendance", Toast.LENGTH_LONG).show();
                            openDeviceLocationSettings(context);
                        } else {
                            Toast.makeText(context, "Getting GPS signal... please tap Mark Attendance again.", Toast.LENGTH_LONG).show();
                        }
                        WidgetDataStore.playHapticFeedback(context, false);
                        WidgetDataStore.notifySelfWidget(context);
                    });
                    return;
                }

                float distanceMeters = computeDistanceMeters(bestLocation, venueLat, venueLng);
                float effectiveDistance = getEffectiveDistance(distanceMeters, bestLocation);

                Log.d(TAG, "Fast GPS fix: " + bestLocation.getLatitude() + "," + bestLocation.getLongitude()
                        + " acc=" + bestLocation.getAccuracy() + "m raw=" + distanceMeters
                        + "m eff=" + effectiveDistance + "m (max: " + venueRadius + "m)");

                if (effectiveDistance > venueRadius) {
                    mainHandler.post(() -> {
                        String msg = "Location Check: You are " + Math.round(distanceMeters) + "m away from " + venueName + " (Allowed: " + Math.round(venueRadius) + "m)";
                        Toast.makeText(context, msg, Toast.LENGTH_LONG).show();
                        WidgetDataStore.playHapticFeedback(context, false);
                        WidgetDataStore.notifySelfWidget(context);
                    });
                    return;
                }

                // Inside geofence! Determine on-time vs late (Cutoff: 4:33:00 PM)
                Calendar now = Calendar.getInstance();
                int totalMinutes = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);
                int lateThresholdMinutes = 16 * 60 + 33; // 4:33 PM = 993 mins

                boolean isLate = totalMinutes >= lateThresholdMinutes;
                String status = isLate ? "Late" : "Present";
                String timeFormatted = new SimpleDateFormat("hh:mm a", Locale.US).format(now.getTime());
                String todayKey = WidgetDataStore.getTodayKey();

                String note = "Self-marked via Android Widget (" + status + ", " + Math.round(distanceMeters) + "m from " + venueName + ")";

                // Clear any pending auto-mark flag & save to WidgetDataStore
                WidgetDataStore.setPendingAutoMarkOnLocation(context, false);
                WidgetDataStore.saveSelfAttendance(context, todayKey, status, timeFormatted, note);

                // Mirror to mauze_prefs so MainActivity & WebView see it immediately
                try {
                    context.getSharedPreferences("mauze_prefs", Context.MODE_PRIVATE)
                            .edit()
                            .putString("last_widget_teacher_att_date", todayKey)
                            .putString("last_widget_teacher_att_status", status)
                            .putString("last_widget_teacher_att_time", timeFormatted)
                            .apply();
                } catch (Exception ignored) {}

                mainHandler.post(() -> {
                    String successMsg = "Attendance Marked: " + status + " at " + timeFormatted + " (" + venueName + ") ✓";
                    Toast.makeText(context, successMsg, Toast.LENGTH_LONG).show();
                    WidgetDataStore.playHapticFeedback(context, true);
                    WidgetDataStore.notifySelfWidget(context);
                });
            } finally {
                if (pendingResult != null) {
                    try {
                        pendingResult.finish();
                    } catch (Exception ignored) {}
                }
            }
        });
    }

    private float computeDistanceMeters(Location loc, double venueLat, double venueLng) {
        float[] results = new float[1];
        Location.distanceBetween(loc.getLatitude(), loc.getLongitude(), venueLat, venueLng, results);
        return results[0];
    }

    private float getEffectiveDistance(float rawDistance, Location loc) {
        if (loc == null) return rawDistance;
        float acc = loc.hasAccuracy() ? loc.getAccuracy() : 0f;
        // Compensate for realistic indoor/Wi-Fi GPS drift (capped at 40m, ignored for wild >150m IP fixes)
        float allowance = (acc > 0f && acc <= 150f) ? Math.min(acc * 0.65f, 40f) : 0f;
        return Math.max(0f, rawDistance - allowance);
    }

    private boolean isBetterFix(Location candidate, Location current, double venueLat, double venueLng) {
        if (current == null) return true;
        float candEff = getEffectiveDistance(computeDistanceMeters(candidate, venueLat, venueLng), candidate);
        float currEff = getEffectiveDistance(computeDistanceMeters(current, venueLat, venueLng), current);
        if (Math.abs(candEff - currEff) > 10f) {
            return candEff < currEff;
        }
        return candidate.getAccuracy() < current.getAccuracy();
    }

    private Location acquireBestLocationForVenue(Context context, double venueLat, double venueLng, float venueRadius) {
        LocationManager lm = (LocationManager) context.getSystemService(Context.LOCATION_SERVICE);
        if (lm == null) return null;

        // 1. Instant cached fix (<30s old) ONLY if already inside geofence (prevents stale 200m-away fix from blocking)
        Location bestCached = null;
        String[] providers = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
                ? new String[]{LocationManager.FUSED_PROVIDER, LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER, LocationManager.PASSIVE_PROVIDER}
                : new String[]{LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER, LocationManager.PASSIVE_PROVIDER};

        long thirtySecondsAgo = System.currentTimeMillis() - 30_000L;
        for (String provider : providers) {
            try {
                if (lm.isProviderEnabled(provider)) {
                    Location loc = lm.getLastKnownLocation(provider);
                    if (loc != null && loc.getTime() > thirtySecondsAgo && loc.getAccuracy() <= 150f) {
                        float eff = getEffectiveDistance(computeDistanceMeters(loc, venueLat, venueLng), loc);
                        if (eff <= venueRadius) {
                            return loc;
                        }
                        if (isBetterFix(loc, bestCached, venueLat, venueLng)) {
                            bestCached = loc;
                        }
                    }
                }
            } catch (SecurityException | IllegalArgumentException ignored) {}
        }

        // 2. Live multi-provider race: immediately succeeds as soon as ANY provider locks inside geofence;
        //    otherwise waits up to 5.5s for GPS/Fused to refine a coarse Network fix.
        final CountDownLatch latch = new CountDownLatch(1);
        final AtomicReference<Location> bestLive = new AtomicReference<>(null);
        final Object lock = new Object();
        final CancellationSignal cancelSignal = new CancellationSignal();

        final java.util.function.Consumer<Location> handleCandidate = (loc) -> {
            if (loc == null) return;
            boolean inside = getEffectiveDistance(computeDistanceMeters(loc, venueLat, venueLng), loc) <= venueRadius;
            synchronized (lock) {
                if (inside || isBetterFix(loc, bestLive.get(), venueLat, venueLng)) {
                    bestLive.set(loc);
                }
            }
            if (inside) {
                latch.countDown();
            }
        };

        final LocationListener listener = new LocationListener() {
            @Override
            public void onLocationChanged(Location location) {
                handleCandidate.accept(location);
            }
            @Override public void onStatusChanged(String provider, int status, Bundle extras) {}
            @Override public void onProviderEnabled(String provider) {}
            @Override public void onProviderDisabled(String provider) {}
        };

        mainHandler.post(() -> {
            boolean requestedAny = false;
            for (String provider : new String[]{
                    Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? LocationManager.FUSED_PROVIDER : "",
                    LocationManager.GPS_PROVIDER,
                    LocationManager.NETWORK_PROVIDER
            }) {
                if (provider.isEmpty()) continue;
                try {
                    if (lm.isProviderEnabled(provider)) {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                            lm.getCurrentLocation(provider, cancelSignal, executor, handleCandidate);
                        } else {
                            lm.requestLocationUpdates(provider, 0L, 0f, listener, Looper.getMainLooper());
                        }
                        requestedAny = true;
                    }
                } catch (SecurityException | IllegalArgumentException ignored) {}
            }
            if (!requestedAny) {
                latch.countDown();
            }
        });

        try {
            latch.await(5500, TimeUnit.MILLISECONDS);
        } catch (InterruptedException ignored) {}

        cancelSignal.cancel();
        mainHandler.post(() -> {
            try {
                lm.removeUpdates(listener);
            } catch (Exception ignored) {}
        });

        Location live = bestLive.get();
        if (live != null) {
            return live;
        }
        return bestCached;
    }
}
