package com.mauzetahfeez.myapp;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.widget.RemoteViews;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

public class TeacherSelfAttendanceWidgetProvider extends AppWidgetProvider {

    public static final String ACTION_UPDATE_SELF_WIDGET = "com.mauzetahfeez.myapp.ACTION_UPDATE_SELF_WIDGET";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (ACTION_UPDATE_SELF_WIDGET.equals(intent.getAction()) ||
                AppWidgetManager.ACTION_APPWIDGET_UPDATE.equals(intent.getAction())) {
            AppWidgetManager appWidgetManager = AppWidgetManager.getInstance(context);
            int[] appWidgetIds = intent.getIntArrayExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS);
            if (appWidgetIds != null) {
                for (int id : appWidgetIds) {
                    updateAppWidget(context, appWidgetManager, id);
                }
            }
        }
    }

    public static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_teacher_self_attendance);

        String teacherName = WidgetDataStore.getTeacherName(context);
        String venueName = WidgetDataStore.getVenueName(context);
        String todayDisplay = new SimpleDateFormat("EEE, dd MMM", Locale.US).format(new Date());

        views.setTextViewText(R.id.widget_teacher_name, teacherName);
        views.setTextViewText(R.id.widget_venue_and_date, venueName + " • " + todayDisplay);

        String status = WidgetDataStore.getSelfAttendanceStatus(context);
        String time = WidgetDataStore.getSelfAttendanceTime(context);

        int flagUpdate = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? (PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)
                : PendingIntent.FLAG_UPDATE_CURRENT;

        if (status != null && !status.isEmpty()) {
            boolean isPresent = "present".equalsIgnoreCase(status);
            String badgeText = (isPresent ? "PRESENT" : "LATE") + (time != null ? " • " + time : "");

            views.setTextViewText(R.id.widget_status_badge, badgeText);
            views.setInt(R.id.widget_status_badge, "setBackgroundResource",
                    isPresent ? R.drawable.bg_badge_present : R.drawable.bg_badge_amber);
            views.setTextColor(R.id.widget_status_badge, isPresent ? 0xFF10B981 : 0xFFF59E0B);

            views.setTextViewText(R.id.widget_status_subtext, "Marked for Today • Verified GPS");
            views.setTextViewText(R.id.widget_btn_text, "ATTENDANCE CONFIRMED");
            views.setImageViewResource(R.id.widget_btn_icon, R.drawable.ic_widget_check_white);
            views.setInt(R.id.widget_btn_icon, "setColorFilter", 0xFFFFFFFF);
            views.setInt(R.id.btn_mark_self_attendance, "setBackgroundResource", R.drawable.bg_btn_action_present);
            views.setTextColor(R.id.widget_btn_text, 0xFFFFFFFF);

            // Tapping opens the app to attendance screen
            Intent openAppIntent = new Intent(context, MainActivity.class);
            openAppIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            openAppIntent.putExtra("navigate_to", "teacher-attendance");
            PendingIntent openPending = PendingIntent.getActivity(context, appWidgetId, openAppIntent, flagUpdate);
            views.setOnClickPendingIntent(R.id.btn_mark_self_attendance, openPending);
        } else {
            views.setTextViewText(R.id.widget_status_badge, "NOT MARKED");
            views.setInt(R.id.widget_status_badge, "setBackgroundResource", R.drawable.bg_badge_amber);
            views.setTextColor(R.id.widget_status_badge, 0xFFF59E0B);

            views.setTextViewText(R.id.widget_status_subtext, "Geofence GPS verified (" + venueName + ")");
            views.setTextViewText(R.id.widget_btn_text, "MARK SELF ATTENDANCE");
            views.setImageViewResource(R.id.widget_btn_icon, R.drawable.ic_widget_location_gold);
            views.setInt(R.id.widget_btn_icon, "setColorFilter", 0xFF0F172A);
            views.setInt(R.id.btn_mark_self_attendance, "setBackgroundResource", R.drawable.bg_btn_gold_widget);
            views.setTextColor(R.id.widget_btn_text, 0xFF0F172A);

            // Mark action intent
            Intent markIntent = new Intent(context, TeacherAttendanceWidgetReceiver.class);
            markIntent.setAction(TeacherAttendanceWidgetReceiver.ACTION_MARK_SELF_ATTENDANCE);
            markIntent.putExtra("appWidgetId", appWidgetId);
            PendingIntent markPending = PendingIntent.getBroadcast(context, appWidgetId, markIntent, flagUpdate);
            views.setOnClickPendingIntent(R.id.btn_mark_self_attendance, markPending);
        }

        // Refresh action
        Intent refreshIntent = new Intent(context, TeacherAttendanceWidgetReceiver.class);
        refreshIntent.setAction(TeacherAttendanceWidgetReceiver.ACTION_REFRESH_SELF_ATTENDANCE);
        refreshIntent.putExtra("appWidgetId", appWidgetId);
        PendingIntent refreshPending = PendingIntent.getBroadcast(context, appWidgetId + 1000, refreshIntent, flagUpdate);
        views.setOnClickPendingIntent(R.id.btn_refresh_self, refreshPending);

        // Open App action
        Intent openAppIntent = new Intent(context, MainActivity.class);
        openAppIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        openAppIntent.putExtra("navigate_to", "teacher-attendance");
        PendingIntent openAppPending = PendingIntent.getActivity(context, appWidgetId + 2000, openAppIntent, flagUpdate);
        views.setOnClickPendingIntent(R.id.btn_open_app_self, openAppPending);

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }
}
