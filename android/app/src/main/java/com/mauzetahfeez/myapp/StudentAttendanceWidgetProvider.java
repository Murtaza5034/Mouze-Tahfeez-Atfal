package com.mauzetahfeez.myapp;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;

public class StudentAttendanceWidgetProvider extends AppWidgetProvider {

    public static final String ACTION_UPDATE_STUDENT_WIDGET = "com.mauzetahfeez.myapp.ACTION_UPDATE_STUDENT_WIDGET";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (ACTION_UPDATE_STUDENT_WIDGET.equals(intent.getAction()) ||
                AppWidgetManager.ACTION_APPWIDGET_UPDATE.equals(intent.getAction())) {
            AppWidgetManager appWidgetManager = AppWidgetManager.getInstance(context);
            int[] appWidgetIds = intent.getIntArrayExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS);
            if (appWidgetIds == null || appWidgetIds.length == 0) {
                ComponentName thisWidget = new ComponentName(context, StudentAttendanceWidgetProvider.class);
                appWidgetIds = appWidgetManager.getAppWidgetIds(thisWidget);
            }
            if (appWidgetIds != null) {
                for (int id : appWidgetIds) {
                    updateAppWidget(context, appWidgetManager, id);
                }
            }
        }
    }

    public static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_student_attendance);

        String groupName = WidgetDataStore.getGroupName(context);
        views.setTextViewText(R.id.widget_student_group_name, groupName + " • Today");

        int[] counts = WidgetDataStore.getMarkedCount(context);
        int marked = counts[0];
        int total = counts[1];
        views.setTextViewText(R.id.widget_attendance_counter, marked + "/" + total + " Marked");

        JSONArray roster = WidgetDataStore.getStudentsRoster(context);
        if (roster.length() == 0) {
            views.setViewVisibility(R.id.student_list_view, View.GONE);
            views.setViewVisibility(R.id.widget_student_empty, View.VISIBLE);
        } else {
            views.setViewVisibility(R.id.student_list_view, View.VISIBLE);
            views.setViewVisibility(R.id.widget_student_empty, View.GONE);
        }

        // Connect RemoteViewsService
        Intent serviceIntent = new Intent(context, StudentAttendanceListService.class);
        serviceIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
        serviceIntent.setData(Uri.parse(serviceIntent.toUri(Intent.URI_INTENT_SCHEME)));
        views.setRemoteAdapter(R.id.student_list_view, serviceIntent);
        views.setEmptyView(R.id.student_list_view, R.id.widget_student_empty);

        int flagMutable = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
                ? (PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE)
                : PendingIntent.FLAG_UPDATE_CURRENT;

        int flagImmutable = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? (PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)
                : PendingIntent.FLAG_UPDATE_CURRENT;

        // PendingIntent template for student item actions (Present / Absent)
        Intent onClickIntent = new Intent(context, StudentAttendanceWidgetReceiver.class);
        onClickIntent.setAction(StudentAttendanceWidgetReceiver.ACTION_MARK_STUDENT_STATUS);
        PendingIntent itemClickPending = PendingIntent.getBroadcast(context, appWidgetId, onClickIntent, flagMutable);
        views.setPendingIntentTemplate(R.id.student_list_view, itemClickPending);

        // Mark All Present Action
        Intent markAllIntent = new Intent(context, StudentAttendanceWidgetReceiver.class);
        markAllIntent.setAction(StudentAttendanceWidgetReceiver.ACTION_MARK_ALL_PRESENT);
        markAllIntent.putExtra("appWidgetId", appWidgetId);
        PendingIntent markAllPending = PendingIntent.getBroadcast(context, appWidgetId + 500, markAllIntent, flagImmutable);
        views.setOnClickPendingIntent(R.id.btn_mark_all_present, markAllPending);

        // Refresh Action
        Intent refreshIntent = new Intent(context, StudentAttendanceWidgetReceiver.class);
        refreshIntent.setAction(StudentAttendanceWidgetReceiver.ACTION_REFRESH_STUDENT_WIDGET);
        refreshIntent.putExtra("appWidgetId", appWidgetId);
        PendingIntent refreshPending = PendingIntent.getBroadcast(context, appWidgetId + 1500, refreshIntent, flagImmutable);
        views.setOnClickPendingIntent(R.id.btn_refresh_students, refreshPending);

        // Open App Action
        Intent openAppIntent = new Intent(context, MainActivity.class);
        openAppIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        openAppIntent.putExtra("navigate_to", "student-attendance");
        PendingIntent openAppPending = PendingIntent.getActivity(context, appWidgetId + 2500, openAppIntent, flagImmutable);
        views.setOnClickPendingIntent(R.id.btn_open_app_students, openAppPending);

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }
}
