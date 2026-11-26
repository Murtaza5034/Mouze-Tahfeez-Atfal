package com.mauzetahfeez.myapp;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.os.Build;
import android.util.Log;
import android.webkit.JavascriptInterface;

import org.json.JSONArray;
import org.json.JSONObject;

public class MauzeWidgetBridge {

    private static final String TAG = "MauzeWidgetBridge";
    private final Context context;

    public MauzeWidgetBridge(Context context) {
        this.context = context;
    }

    @JavascriptInterface
    public boolean isWidgetSupported() {
        return true;
    }

    @JavascriptInterface
    public int getAppVersionCode() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                return (int) context.getPackageManager().getPackageInfo(context.getPackageName(), 0).getLongVersionCode();
            } else {
                return context.getPackageManager().getPackageInfo(context.getPackageName(), 0).versionCode;
            }
        } catch (Exception e) {
            return 0;
        }
    }

    @JavascriptInterface
    public String getAppVersionName() {
        try {
            return context.getPackageManager().getPackageInfo(context.getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "";
        }
    }

    @JavascriptInterface
    public void syncWidgetData(String jsonString) {
        if (jsonString == null || jsonString.isEmpty()) return;

        try {
            JSONObject data = new JSONObject(jsonString);

            // 1. Teacher Info (safe optJSONObject)
            JSONObject teacher = data.optJSONObject("teacher");
            if (teacher != null) {
                String id = teacher.optString("id", "");
                String name = teacher.optString("name", "Teacher");
                String section = teacher.optString("section", "atfal");
                String its = teacher.optString("its", "");
                WidgetDataStore.saveTeacherInfo(context, id, name, section, its);
            }

            // 2. Venue Info (safe optJSONObject)
            JSONObject venue = data.optJSONObject("venue");
            if (venue != null) {
                String name = venue.optString("name", WidgetDataStore.DEFAULT_VENUE);
                double lat = venue.optDouble("lat", WidgetDataStore.DEFAULT_LAT);
                double lng = venue.optDouble("lng", WidgetDataStore.DEFAULT_LNG);
                float radius = (float) venue.optDouble("radius", WidgetDataStore.DEFAULT_RADIUS);
                WidgetDataStore.saveVenueInfo(context, name, lat, lng, radius);
            }

            // 3. Teacher Self Attendance (if marked)
            JSONObject self = data.optJSONObject("selfAttendance");
            if (self != null) {
                String date = self.optString("date", WidgetDataStore.getTodayKey());
                String status = self.optString("status", "");
                String time = self.optString("time", "");
                String note = self.optString("note", "");
                if (!status.isEmpty()) {
                    WidgetDataStore.saveSelfAttendance(context, date, status, time, note);
                }
            }

            // 4. Students Roster (safe optJSONArray)
            JSONArray students = data.optJSONArray("students");
            if (students != null) {
                String groupName = data.optString("groupName", "Class Roster");
                WidgetDataStore.saveStudentsRoster(context, students.toString(), groupName);
                Log.d(TAG, "Successfully synced " + students.length() + " students for group " + groupName);
            }

            // Refresh all widgets immediately
            WidgetDataStore.notifyAllWidgets(context);

        } catch (Exception e) {
            Log.e(TAG, "Failed to parse widget sync payload", e);
        }
    }

    @JavascriptInterface
    public String getPendingWidgetActions() {
        return WidgetDataStore.getPendingActionsJson(context);
    }

    @JavascriptInterface
    public void clearPendingWidgetActions() {
        WidgetDataStore.clearPendingActions(context);
    }

    @JavascriptInterface
    public boolean requestPinSelfWidget() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            AppWidgetManager appWidgetManager = context.getSystemService(AppWidgetManager.class);
            if (appWidgetManager != null && appWidgetManager.isRequestPinAppWidgetSupported()) {
                ComponentName provider = new ComponentName(context, TeacherSelfAttendanceWidgetProvider.class);
                return appWidgetManager.requestPinAppWidget(provider, null, null);
            }
        }
        return false;
    }

    @JavascriptInterface
    public boolean requestPinStudentWidget() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            AppWidgetManager appWidgetManager = context.getSystemService(AppWidgetManager.class);
            if (appWidgetManager != null && appWidgetManager.isRequestPinAppWidgetSupported()) {
                ComponentName provider = new ComponentName(context, StudentAttendanceWidgetProvider.class);
                return appWidgetManager.requestPinAppWidget(provider, null, null);
            }
        }
        return false;
    }

    @JavascriptInterface
    public void syncParentWidgetData(String jsonString) {
        if (jsonString == null || jsonString.isEmpty()) return;
        try {
            JSONObject data = new JSONObject(jsonString);
            String studentId = data.optString("studentId", "");
            String userId = data.optString("userId", "");
            String studentName = data.optString("studentName", "Student");
            String section = data.optString("section", "atfal");
            String apiBase = data.optString("apiBase", WidgetDataStore.DEFAULT_API_BASE);
            WidgetDataStore.saveParentContext(context, studentId, userId, studentName, section, apiBase);

            JSONObject todayJadwal = data.optJSONObject("todayJadwal");
            if (todayJadwal != null) {
                WidgetDataStore.saveParentJadwalJson(context, todayJadwal.toString());
            }

            JSONObject resultSummary = data.optJSONObject("resultSummary");
            if (resultSummary != null) {
                WidgetDataStore.saveParentResultJson(context, resultSummary.toString());
            }

            WidgetDataStore.notifyParentJadwalWidget(context);
            WidgetDataStore.notifyParentResultWidget(context);
        } catch (Exception e) {
            Log.e(TAG, "Failed to parse parent widget sync payload", e);
        }
    }

    @JavascriptInterface
    public boolean requestPinParentJadwalWidget() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            AppWidgetManager appWidgetManager = context.getSystemService(AppWidgetManager.class);
            if (appWidgetManager != null && appWidgetManager.isRequestPinAppWidgetSupported()) {
                ComponentName provider = new ComponentName(context, ParentJadwalWidgetProvider.class);
                return appWidgetManager.requestPinAppWidget(provider, null, null);
            }
        }
        return false;
    }

    @JavascriptInterface
    public boolean requestPinParentResultWidget() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            AppWidgetManager appWidgetManager = context.getSystemService(AppWidgetManager.class);
            if (appWidgetManager != null && appWidgetManager.isRequestPinAppWidgetSupported()) {
                ComponentName provider = new ComponentName(context, ParentResultSummaryWidgetProvider.class);
                return appWidgetManager.requestPinAppWidget(provider, null, null);
            }
        }
        return false;
    }
}
