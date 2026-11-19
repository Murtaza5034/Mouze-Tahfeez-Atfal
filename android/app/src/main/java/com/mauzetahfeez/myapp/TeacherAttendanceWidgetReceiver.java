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
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.widget.RemoteViews;
import android.widget.Toast;

import androidx.core.content.ContextCompat;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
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

        if (ACTION_MARK_SELF_ATTENDANCE.equals(action)) {
            handleMarkSelfAttendance(context, appWidgetId);
        }
    }

    private void handleMarkSelfAttendance(Context context, int appWidgetId) {
        // 1. Guard against double-marking
        String existingStatus = WidgetDataStore.getSelfAttendanceStatus(context);
        if (existingStatus != null && !existingStatus.isEmpty()) {
            String time = WidgetDataStore.getSelfAttendanceTime(context);
            Toast.makeText(context, "Attendance already marked for today (" + existingStatus + " at " + time + ")", Toast.LENGTH_LONG).show();
            WidgetDataStore.playHapticFeedback(context, true);
            return;
        }

        // 2. Check location permissions
        boolean hasFine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        boolean hasCoarse = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;

        if (!hasFine && !hasCoarse) {
            Toast.makeText(context, "Location permission required. Please open Mauze Tahfeez to grant permission.", Toast.LENGTH_LONG).show();
            WidgetDataStore.playHapticFeedback(context, false);
            return;
        }

        // 3. Temporary loading state on widget
        if (appWidgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
            try {
                RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_teacher_self_attendance);
                views.setTextViewText(R.id.widget_btn_text, "ACQUIRING GPS & VERIFYING...");
                views.setTextViewText(R.id.widget_status_subtext, "Contacting GPS satellites...");
                AppWidgetManager.getInstance(context).partiallyUpdateAppWidget(appWidgetId, views);
            } catch (Exception ignored) {}
        }

        // 4. Background location acquisition and marking
        executor.execute(() -> {
            Location bestLocation = acquireBestLocation(context);

            if (bestLocation == null) {
                mainHandler.post(() -> {
                    Toast.makeText(context, "Could not get GPS fix. Please ensure Location is enabled on your device.", Toast.LENGTH_LONG).show();
                    WidgetDataStore.playHapticFeedback(context, false);
                    WidgetDataStore.notifySelfWidget(context);
                });
                return;
            }

            double venueLat = WidgetDataStore.getVenueLat(context);
            double venueLng = WidgetDataStore.getVenueLng(context);
            float venueRadius = WidgetDataStore.getVenueRadius(context);
            String venueName = WidgetDataStore.getVenueName(context);

            float[] results = new float[1];
            Location.distanceBetween(bestLocation.getLatitude(), bestLocation.getLongitude(), venueLat, venueLng, results);
            float distanceMeters = results[0];

            Log.d(TAG, "GPS fix: " + bestLocation.getLatitude() + "," + bestLocation.getLongitude() + " distance: " + distanceMeters + "m (max: " + venueRadius + "m)");

            if (distanceMeters > venueRadius) {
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
            int hour = now.get(Calendar.HOUR_OF_DAY);
            int minute = now.get(Calendar.MINUTE);
            int totalMinutes = hour * 60 + minute;
            int lateThresholdMinutes = 16 * 60 + 33; // 4:33 PM = 993 mins

            boolean isLate = totalMinutes >= lateThresholdMinutes;
            String status = isLate ? "Late" : "Present";
            String timeFormatted = new SimpleDateFormat("hh:mm a", Locale.US).format(now.getTime());
            String todayKey = WidgetDataStore.getTodayKey();

            String note = "Self-marked via Android Widget (" + status + ", " + Math.round(distanceMeters) + "m from " + venueName + ")";

            // Save to WidgetDataStore
            WidgetDataStore.saveSelfAttendance(context, todayKey, status, timeFormatted, note);

            // Also mirror to mauze_prefs so MainActivity and web view instantly see it
            try {
                context.getSharedPreferences("mauze_prefs", Context.MODE_PRIVATE)
                        .edit()
                        .putString("last_widget_teacher_att_date", todayKey)
                        .putString("last_widget_teacher_att_status", status)
                        .putString("last_widget_teacher_att_time", timeFormatted)
                        .apply();
            } catch (Exception ignored) {}

            mainHandler.post(() -> {
                String successMsg = "Attendance Marked: " + status + " at " + timeFormatted + " (" + venueName + ")!";
                Toast.makeText(context, successMsg, Toast.LENGTH_LONG).show();
                WidgetDataStore.playHapticFeedback(context, true);
                WidgetDataStore.notifySelfWidget(context);
            });
        });
    }

    private Location acquireBestLocation(Context context) {
        LocationManager lm = (LocationManager) context.getSystemService(Context.LOCATION_SERVICE);
        if (lm == null) return null;

        Location best = null;
        try {
            if (lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                best = lm.getLastKnownLocation(LocationManager.GPS_PROVIDER);
            }
            if (best == null && lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                best = lm.getLastKnownLocation(LocationManager.NETWORK_PROVIDER);
            }
        } catch (SecurityException ignored) {}

        // If last known location is fresh (less than 2 minutes old), use it directly for instant response!
        long twoMinutesAgo = System.currentTimeMillis() - 120_000;
        if (best != null && best.getTime() > twoMinutesAgo) {
            return best;
        }

        // Otherwise request a single fresh fix with 5-second latch timeout
        final CountDownLatch latch = new CountDownLatch(1);
        final AtomicReference<Location> freshLocation = new AtomicReference<>(best);

        final LocationListener listener = new LocationListener() {
            @Override
            public void onLocationChanged(Location location) {
                if (location != null) {
                    freshLocation.set(location);
                    latch.countDown();
                }
            }
            @Override public void onStatusChanged(String provider, int status, Bundle extras) {}
            @Override public void onProviderEnabled(String provider) {}
            @Override public void onProviderDisabled(String provider) {}
        };

        mainHandler.post(() -> {
            try {
                if (lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                    lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, 0, 0, listener, Looper.getMainLooper());
                } else if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                    lm.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, 0, 0, listener, Looper.getMainLooper());
                }
            } catch (SecurityException ignored) {
                latch.countDown();
            }
        });

        try {
            latch.await(5, TimeUnit.SECONDS);
        } catch (InterruptedException ignored) {}

        mainHandler.post(() -> {
            try {
                lm.removeUpdates(listener);
            } catch (Exception ignored) {}
        });

        return freshLocation.get();
    }
}
