package com.mauzetahfeez.myapp;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

public class ParentJadwalWidgetProvider extends AppWidgetProvider {

    public static final String ACTION_UPDATE_PARENT_JADWAL = "com.mauzetahfeez.myapp.ACTION_UPDATE_PARENT_JADWAL";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager appWidgetManager, int appWidgetId, Bundle newOptions) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions);
        updateAppWidget(context, appWidgetManager, appWidgetId);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (ACTION_UPDATE_PARENT_JADWAL.equals(intent.getAction()) ||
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

    private static String getTodayDayKey() {
        int dow = Calendar.getInstance().get(Calendar.DAY_OF_WEEK);
        switch (dow) {
            case Calendar.SATURDAY: return "SATURDAY";
            case Calendar.SUNDAY: return "SUNDAY";
            case Calendar.MONDAY: return "MONDAY";
            case Calendar.TUESDAY: return "TUESDAY";
            case Calendar.WEDNESDAY: return "WEDNESDAY";
            case Calendar.THURSDAY: return "THURSDAY";
            case Calendar.FRIDAY: return "FRIDAY";
            default: return "MONDAY";
        }
    }

    private static String clean(String v) {
        return v == null ? "" : v.trim();
    }

    public static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_parent_jadwal);

        // Dynamic responsive sizing based on widget dimensions
        Bundle options = appWidgetManager.getAppWidgetOptions(appWidgetId);
        int minWidth = options != null ? options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 220) : 220;
        int minHeight = options != null ? options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 110) : 110;
        boolean isCompact = minWidth < 210 || minHeight < 110;
        boolean isTall = minHeight >= 170;

        float density = context.getResources().getDisplayMetrics().density;
        int padPx = Math.round((isCompact ? 9 : 12) * density);
        views.setViewPadding(R.id.widget_parent_jadwal_root, padPx, padPx, padPx, padPx);
        views.setTextViewTextSize(R.id.jadwal_widget_title, TypedValue.COMPLEX_UNIT_SP, isCompact ? 10f : 11f);
        views.setTextViewTextSize(R.id.jadwal_student_and_day, TypedValue.COMPLEX_UNIT_SP, isCompact ? 9.5f : 10.5f);

        String studentName = WidgetDataStore.getParentStudentName(context);
        String todayDisplay = new SimpleDateFormat("EEE, dd MMM", Locale.US).format(new Date());
        views.setTextViewText(R.id.jadwal_student_and_day, studentName + " • " + todayDisplay);

        JSONObject jadwal = WidgetDataStore.getParentJadwalJson(context);
        String todayKey = getTodayDayKey();
        String savedDayKey = clean(jadwal.optString("dayKey", ""));
        // If synced data is from a different day, treat as not matching today unless refreshed
        boolean sameDay = savedDayKey.isEmpty() || savedDayKey.equalsIgnoreCase(todayKey);

        String mode = clean(jadwal.optString("mode", "juz-wise"));
        String juz1 = clean(jadwal.optString("juz1", ""));
        String juz2 = clean(jadwal.optString("juz2", ""));
        String juz3 = clean(jadwal.optString("juz3", ""));
        String juz4 = clean(jadwal.optString("juz4", ""));
        String murajah = clean(jadwal.optString("murajah", ""));
        String jadeed = clean(jadwal.optString("jadeed", ""));
        String juzhali = clean(jadwal.optString("juzhali", ""));
        String star = clean(jadwal.optString("star", ""));

        boolean hasAnyContent = sameDay && (
                jadwal.optBoolean("filled", false) ||
                !juz1.isEmpty() || !juz2.isEmpty() || !juz3.isEmpty() || !juz4.isEmpty() ||
                !murajah.isEmpty() || !jadeed.isEmpty() || !juzhali.isEmpty() || !star.isEmpty()
        );

        if (hasAnyContent) {
            views.setViewVisibility(R.id.jadwal_filled_container, View.VISIBLE);
            views.setViewVisibility(R.id.jadwal_empty_container, View.GONE);

            String murajahDisplay;
            if ("category-wise".equalsIgnoreCase(mode)) {
                murajahDisplay = !murajah.isEmpty() ? murajah : "—";
            } else {
                StringBuilder sb = new StringBuilder();
                if (!juz1.isEmpty()) sb.append("J1: ").append(juz1);
                if (!juz2.isEmpty()) { if (sb.length() > 0) sb.append(" • "); sb.append("J2: ").append(juz2); }
                if (!juz3.isEmpty()) { if (sb.length() > 0) sb.append(" • "); sb.append("J3: ").append(juz3); }
                if (!juz4.isEmpty()) { if (sb.length() > 0) sb.append(" • "); sb.append("J4: ").append(juz4); }
                if (sb.length() == 0 && !murajah.isEmpty()) sb.append(murajah);
                murajahDisplay = sb.length() > 0 ? sb.toString() : "—";
            }

            views.setTextViewText(R.id.jadwal_val_murajah, murajahDisplay);
            views.setTextViewText(R.id.jadwal_val_jadeed, !jadeed.isEmpty() ? jadeed : "—");
            views.setTextViewText(R.id.jadwal_val_juzhali, !juzhali.isEmpty() ? juzhali : "—");

            views.setTextViewTextSize(R.id.jadwal_val_murajah, TypedValue.COMPLEX_UNIT_SP, isCompact ? 11f : (isTall ? 13.5f : 12f));
            views.setTextViewTextSize(R.id.jadwal_val_jadeed, TypedValue.COMPLEX_UNIT_SP, isCompact ? 11.5f : (isTall ? 14f : 13f));
            views.setTextViewTextSize(R.id.jadwal_val_juzhali, TypedValue.COMPLEX_UNIT_SP, isCompact ? 11.5f : (isTall ? 14f : 13f));

            if (!star.isEmpty() && !isCompact) {
                views.setViewVisibility(R.id.jadwal_star_box, View.VISIBLE);
                views.setTextViewText(R.id.jadwal_val_star, star);
            } else {
                views.setViewVisibility(R.id.jadwal_star_box, View.GONE);
            }
        } else {
            views.setViewVisibility(R.id.jadwal_filled_container, View.GONE);
            views.setViewVisibility(R.id.jadwal_empty_container, View.VISIBLE);
            views.setTextViewText(R.id.jadwal_empty_title, "No jadwal filled by your teacher");
            views.setTextViewTextSize(R.id.jadwal_empty_title, TypedValue.COMPLEX_UNIT_SP, isCompact ? 11.5f : 13f);
            views.setViewVisibility(R.id.jadwal_empty_sub, isCompact ? View.GONE : View.VISIBLE);
        }

        int flagUpdate = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? (PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)
                : PendingIntent.FLAG_UPDATE_CURRENT;

        // Refresh action
        Intent refreshIntent = new Intent(context, ParentWidgetReceiver.class);
        refreshIntent.setAction(ParentWidgetReceiver.ACTION_REFRESH_PARENT_JADWAL);
        refreshIntent.putExtra("appWidgetId", appWidgetId);
        PendingIntent refreshPending = PendingIntent.getBroadcast(context, appWidgetId + 4100, refreshIntent, flagUpdate);
        views.setOnClickPendingIntent(R.id.btn_refresh_parent_jadwal, refreshPending);

        // Open App action (opens Jadwal)
        Intent openAppIntent = new Intent(context, MainActivity.class);
        openAppIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        openAppIntent.putExtra("navigate_to", "Jadwal");
        PendingIntent openPending = PendingIntent.getActivity(context, appWidgetId + 4200, openAppIntent, flagUpdate);
        views.setOnClickPendingIntent(R.id.btn_open_parent_jadwal, openPending);
        views.setOnClickPendingIntent(R.id.jadwal_filled_container, openPending);

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }
}
