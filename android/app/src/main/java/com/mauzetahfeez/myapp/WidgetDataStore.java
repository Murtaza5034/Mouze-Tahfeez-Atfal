package com.mauzetahfeez.myapp;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Vibrator;
import android.os.VibrationEffect;
import android.os.Build;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

public class WidgetDataStore {

    private static final String TAG = "WidgetDataStore";
    public static final String PREF_NAME = "mauze_widget_prefs";

    // Keys
    public static final String KEY_TEACHER_ID = "teacher_id";
    public static final String KEY_TEACHER_NAME = "teacher_name";
    public static final String KEY_TEACHER_SECTION = "teacher_section";
    public static final String KEY_TEACHER_ITS = "teacher_its";

    public static final String KEY_VENUE_NAME = "venue_name";
    public static final String KEY_VENUE_LAT = "venue_lat";
    public static final String KEY_VENUE_LNG = "venue_lng";
    public static final String KEY_VENUE_RADIUS = "venue_radius";

    public static final String KEY_SELF_ATT_DATE = "self_att_date";
    public static final String KEY_SELF_ATT_STATUS = "self_att_status";
    public static final String KEY_SELF_ATT_TIME = "self_att_time";
    public static final String KEY_SELF_ATT_NOTE = "self_att_note";

    public static final String KEY_STUDENTS_ROSTER = "students_roster";
    public static final String KEY_GROUP_NAME = "group_name";
    public static final String KEY_PENDING_QUEUE = "pending_attendance_queue";
    public static final String KEY_AUTH_TOKEN = "auth_token";
    public static final String KEY_PENDING_AUTO_MARK_TS = "pending_auto_mark_ts";

    // Parent Widget Keys
    public static final String KEY_PARENT_STUDENT_ID = "parent_student_id";
    public static final String KEY_PARENT_USER_ID = "parent_user_id";
    public static final String KEY_PARENT_STUDENT_NAME = "parent_student_name";
    public static final String KEY_PARENT_SECTION = "parent_section";
    public static final String KEY_PARENT_JADWAL_JSON = "parent_jadwal_json";
    public static final String KEY_PARENT_RESULT_JSON = "parent_result_json";
    public static final String KEY_PARENT_API_BASE = "parent_api_base";
    public static final String DEFAULT_API_BASE = "https://137-23-60-182.sslip.io";

    // Defaults for Burhani Masjid, Galiakot
    public static final double DEFAULT_LAT = 23.535805;
    public static final double DEFAULT_LNG = 74.008432;
    public static final float DEFAULT_RADIUS = 250.0f;
    public static final String DEFAULT_VENUE = "Burhani Masjid, Galiakot";

    public static SharedPreferences getPrefs(Context context) {
        return context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
    }

    public static String getTodayKey() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    public static String getCurrentTimeFormatted() {
        return new SimpleDateFormat("hh:mm a", Locale.US).format(new Date());
    }

    // -------------------------------------------------------------------------
    // Teacher Info
    // -------------------------------------------------------------------------
    public static void saveTeacherInfo(Context context, String id, String name, String section, String its) {
        getPrefs(context).edit()
                .putString(KEY_TEACHER_ID, id)
                .putString(KEY_TEACHER_NAME, name)
                .putString(KEY_TEACHER_SECTION, section)
                .putString(KEY_TEACHER_ITS, its)
                .apply();
    }

    public static String getTeacherId(Context context) {
        return getPrefs(context).getString(KEY_TEACHER_ID, "");
    }

    public static String getTeacherName(Context context) {
        return getPrefs(context).getString(KEY_TEACHER_NAME, "Teacher");
    }

    public static String getTeacherSection(Context context) {
        return getPrefs(context).getString(KEY_TEACHER_SECTION, "atfal");
    }

    // -------------------------------------------------------------------------
    // Venue Info
    // -------------------------------------------------------------------------
    public static void saveVenueInfo(Context context, String name, double lat, double lng, float radius) {
        getPrefs(context).edit()
                .putString(KEY_VENUE_NAME, name)
                .putFloat(KEY_VENUE_LAT, (float) lat)
                .putFloat(KEY_VENUE_LNG, (float) lng)
                .putFloat(KEY_VENUE_RADIUS, radius)
                .apply();
    }

    public static String getVenueName(Context context) {
        return getPrefs(context).getString(KEY_VENUE_NAME, DEFAULT_VENUE);
    }

    public static double getVenueLat(Context context) {
        return getPrefs(context).getFloat(KEY_VENUE_LAT, (float) DEFAULT_LAT);
    }

    public static double getVenueLng(Context context) {
        return getPrefs(context).getFloat(KEY_VENUE_LNG, (float) DEFAULT_LNG);
    }

    public static float getVenueRadius(Context context) {
        return getPrefs(context).getFloat(KEY_VENUE_RADIUS, DEFAULT_RADIUS);
    }

    // -------------------------------------------------------------------------
    // Teacher Self Attendance
    // -------------------------------------------------------------------------
    public static void saveSelfAttendance(Context context, String date, String status, String time, String note) {
        getPrefs(context).edit()
                .putString(KEY_SELF_ATT_DATE, date)
                .putString(KEY_SELF_ATT_STATUS, status)
                .putString(KEY_SELF_ATT_TIME, time)
                .putString(KEY_SELF_ATT_NOTE, note)
                .apply();

        // Also queue for web sync
        JSONObject action = new JSONObject();
        try {
            action.put("type", "teacher_self_attendance");
            action.put("teacher_id", getTeacherId(context));
            action.put("teacher_name", getTeacherName(context));
            action.put("section", getTeacherSection(context));
            action.put("attendance_date", date);
            action.put("status", status);
            action.put("attendance_time", time);
            action.put("note", note);
            action.put("timestamp", System.currentTimeMillis());
            queuePendingAction(context, action);
        } catch (JSONException ignored) {}
    }

    public static String getSelfAttendanceStatus(Context context) {
        String savedDate = getPrefs(context).getString(KEY_SELF_ATT_DATE, "");
        if (!getTodayKey().equals(savedDate)) {
            return null; // Expired / new day
        }
        return getPrefs(context).getString(KEY_SELF_ATT_STATUS, null);
    }

    public static String getSelfAttendanceTime(Context context) {
        String savedDate = getPrefs(context).getString(KEY_SELF_ATT_DATE, "");
        if (!getTodayKey().equals(savedDate)) {
            return null;
        }
        return getPrefs(context).getString(KEY_SELF_ATT_TIME, null);
    }

    // -------------------------------------------------------------------------
    // Students Roster
    // -------------------------------------------------------------------------
    public static void saveStudentsRoster(Context context, String rosterJson, String groupName) {
        getPrefs(context).edit()
                .putString(KEY_STUDENTS_ROSTER, rosterJson)
                .putString(KEY_GROUP_NAME, groupName != null ? groupName : "Class Roster")
                .apply();
        notifyStudentWidget(context);
    }

    public static JSONArray getStudentsRoster(Context context) {
        String json = getPrefs(context).getString(KEY_STUDENTS_ROSTER, "[]");
        try {
            return new JSONArray(json);
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    public static String getGroupName(Context context) {
        return getPrefs(context).getString(KEY_GROUP_NAME, "Class Roster");
    }

    public static boolean updateStudentStatus(Context context, String studentId, String status, String time) {
        JSONArray roster = getStudentsRoster(context);
        boolean found = false;
        String studentName = "";

        for (int i = 0; i < roster.length(); i++) {
            try {
                JSONObject student = roster.getJSONObject(i);
                String id = student.optString("id", student.optString("student_id", ""));
                if (id.equalsIgnoreCase(studentId)) {
                    student.put("status", status);
                    student.put("time", time);
                    studentName = student.optString("name", "Student");
                    found = true;
                    break;
                }
            } catch (JSONException ignored) {}
        }

        if (found) {
            getPrefs(context).edit().putString(KEY_STUDENTS_ROSTER, roster.toString()).apply();

            // Queue for web/backend sync
            JSONObject action = new JSONObject();
            try {
                action.put("type", "student_attendance");
                action.put("section", getTeacherSection(context));
                action.put("student_id", studentId);
                action.put("student_name", studentName);
                action.put("teacher_id", getTeacherId(context));
                action.put("attendance_date", getTodayKey());
                action.put("status", status);
                action.put("time", time);
                action.put("timestamp", System.currentTimeMillis());
                queuePendingAction(context, action);
            } catch (JSONException ignored) {}

            notifyStudentWidget(context);
        }
        return found;
    }

    public static int markAllStudentsPresent(Context context) {
        JSONArray roster = getStudentsRoster(context);
        String nowTime = getCurrentTimeFormatted();
        int marked = 0;

        for (int i = 0; i < roster.length(); i++) {
            try {
                JSONObject student = roster.getJSONObject(i);
                String currentStatus = student.optString("status", "").toLowerCase();
                if (!"present".equals(currentStatus)) {
                    student.put("status", "present");
                    student.put("time", nowTime);
                    marked++;

                    String id = student.optString("id", student.optString("student_id", ""));
                    String name = student.optString("name", "Student");

                    JSONObject action = new JSONObject();
                    action.put("type", "student_attendance");
                    action.put("section", getTeacherSection(context));
                    action.put("student_id", id);
                    action.put("student_name", name);
                    action.put("teacher_id", getTeacherId(context));
                    action.put("attendance_date", getTodayKey());
                    action.put("status", "present");
                    action.put("time", nowTime);
                    action.put("timestamp", System.currentTimeMillis());
                    queuePendingAction(context, action);
                }
            } catch (JSONException ignored) {}
        }

        if (marked > 0) {
            getPrefs(context).edit().putString(KEY_STUDENTS_ROSTER, roster.toString()).apply();
            notifyStudentWidget(context);
        }
        return marked;
    }

    public static int[] getMarkedCount(Context context) {
        JSONArray roster = getStudentsRoster(context);
        int marked = 0;
        int total = roster.length();

        for (int i = 0; i < total; i++) {
            try {
                JSONObject s = roster.getJSONObject(i);
                String st = s.optString("status", "").toLowerCase();
                if ("present".equals(st) || "p".equals(st) || "absent".equals(st) ||
                        "a".equals(st) || "uzur".equals(st) || "u".equals(st) ||
                        "excused".equals(st) || "leave".equals(st)) {
                    marked++;
                }
            } catch (JSONException ignored) {}
        }
        return new int[]{marked, total};
    }

    // -------------------------------------------------------------------------
    // Pending Sync Queue & Auto-Mark on Location Enable
    // -------------------------------------------------------------------------
    public static void setPendingAutoMarkOnLocation(Context context, boolean pending) {
        getPrefs(context).edit()
                .putLong(KEY_PENDING_AUTO_MARK_TS, pending ? System.currentTimeMillis() : 0L)
                .apply();
    }

    public static boolean consumePendingAutoMarkIfFresh(Context context, long maxAgeMs) {
        long ts = getPrefs(context).getLong(KEY_PENDING_AUTO_MARK_TS, 0L);
        if (ts <= 0L) return false;
        getPrefs(context).edit().putLong(KEY_PENDING_AUTO_MARK_TS, 0L).apply();
        return (System.currentTimeMillis() - ts) <= maxAgeMs;
    }

    public static synchronized void queuePendingAction(Context context, JSONObject action) {
        try {
            String queueStr = getPrefs(context).getString(KEY_PENDING_QUEUE, "[]");
            JSONArray queue = new JSONArray(queueStr);
            String newType = action.optString("type", "");
            String newSid = action.optString("student_id", "");
            String newDate = action.optString("attendance_date", "");

            // Deduplicate: keep only the latest action per (type, student_id, date)
            JSONArray filtered = new JSONArray();
            for (int i = 0; i < queue.length(); i++) {
                JSONObject existing = queue.optJSONObject(i);
                if (existing == null) continue;
                boolean sameType = newType.equals(existing.optString("type", ""));
                boolean sameDate = newDate.equals(existing.optString("attendance_date", ""));
                boolean sameStudent = !"student_attendance".equals(newType)
                        || newSid.equalsIgnoreCase(existing.optString("student_id", ""));
                if (!(sameType && sameDate && sameStudent)) {
                    filtered.put(existing);
                }
            }
            filtered.put(action);
            getPrefs(context).edit().putString(KEY_PENDING_QUEUE, filtered.toString()).apply();
        } catch (JSONException ignored) {}
    }

    public static String getPendingActionsJson(Context context) {
        return getPrefs(context).getString(KEY_PENDING_QUEUE, "[]");
    }

    public static void clearPendingActions(Context context) {
        getPrefs(context).edit().putString(KEY_PENDING_QUEUE, "[]").apply();
    }

    // -------------------------------------------------------------------------
    // Haptics & Widget Updates
    // -------------------------------------------------------------------------
    public static void playHapticFeedback(Context context, boolean success) {
        try {
            Vibrator v = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
            if (v != null && v.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    if (success) {
                        v.vibrate(VibrationEffect.createWaveform(new long[]{0, 60, 60, 90}, -1));
                    } else {
                        v.vibrate(VibrationEffect.createOneShot(200, VibrationEffect.DEFAULT_AMPLITUDE));
                    }
                } else {
                    v.vibrate(success ? 100 : 200);
                }
            }
        } catch (Exception ignored) {}
    }

    public static void notifySelfWidget(Context context) {
        try {
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            ComponentName name = new ComponentName(context, TeacherSelfAttendanceWidgetProvider.class);
            int[] ids = manager.getAppWidgetIds(name);
            if (ids != null && ids.length > 0) {
                for (int id : ids) {
                    TeacherSelfAttendanceWidgetProvider.updateAppWidget(context, manager, id);
                }
                Intent intent = new Intent(context, TeacherSelfAttendanceWidgetProvider.class);
                intent.setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
                intent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids);
                context.sendBroadcast(intent);
            }
        } catch (Exception e) {
            Log.e(TAG, "Error updating self widget", e);
        }
    }

    public static void notifyStudentWidget(Context context) {
        try {
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            ComponentName name = new ComponentName(context, StudentAttendanceWidgetProvider.class);
            int[] ids = manager.getAppWidgetIds(name);
            if (ids != null && ids.length > 0) {
                for (int id : ids) {
                    StudentAttendanceWidgetProvider.updateAppWidget(context, manager, id);
                }
                manager.notifyAppWidgetViewDataChanged(ids, R.id.student_list_view);
                Intent intent = new Intent(context, StudentAttendanceWidgetProvider.class);
                intent.setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
                intent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids);
                context.sendBroadcast(intent);
            }
        } catch (Exception e) {
            Log.e(TAG, "Error updating student widget", e);
        }
    }

    // -------------------------------------------------------------------------
    // Parent Widgets Data
    // -------------------------------------------------------------------------
    public static void saveParentContext(Context context, String studentId, String userId, String studentName, String section, String apiBase) {
        SharedPreferences.Editor ed = getPrefs(context).edit();
        if (studentId != null && !studentId.isEmpty()) ed.putString(KEY_PARENT_STUDENT_ID, studentId);
        if (userId != null && !userId.isEmpty()) ed.putString(KEY_PARENT_USER_ID, userId);
        if (studentName != null && !studentName.isEmpty()) ed.putString(KEY_PARENT_STUDENT_NAME, studentName);
        if (section != null && !section.isEmpty()) ed.putString(KEY_PARENT_SECTION, section);
        if (apiBase != null && !apiBase.isEmpty()) ed.putString(KEY_PARENT_API_BASE, apiBase);
        ed.apply();
    }

    public static void saveParentJadwalJson(Context context, String jadwalJson) {
        getPrefs(context).edit()
                .putString(KEY_PARENT_JADWAL_JSON, jadwalJson != null ? jadwalJson : "{}")
                .apply();
    }

    public static void saveParentResultJson(Context context, String resultJson) {
        getPrefs(context).edit()
                .putString(KEY_PARENT_RESULT_JSON, resultJson != null ? resultJson : "{}")
                .apply();
    }

    public static String getParentStudentId(Context context) {
        return getPrefs(context).getString(KEY_PARENT_STUDENT_ID, "");
    }

    public static String getParentUserId(Context context) {
        return getPrefs(context).getString(KEY_PARENT_USER_ID, "");
    }

    public static String getParentStudentName(Context context) {
        return getPrefs(context).getString(KEY_PARENT_STUDENT_NAME, "Student");
    }

    public static String getParentSection(Context context) {
        return getPrefs(context).getString(KEY_PARENT_SECTION, "atfal");
    }

    public static String getParentApiBase(Context context) {
        return getPrefs(context).getString(KEY_PARENT_API_BASE, DEFAULT_API_BASE);
    }

    public static JSONObject getParentJadwalJson(Context context) {
        String raw = getPrefs(context).getString(KEY_PARENT_JADWAL_JSON, "{}");
        try {
            return new JSONObject(raw);
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    public static JSONObject getParentResultJson(Context context) {
        String raw = getPrefs(context).getString(KEY_PARENT_RESULT_JSON, "{}");
        try {
            return new JSONObject(raw);
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    public static void notifyParentJadwalWidget(Context context) {
        try {
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            ComponentName name = new ComponentName(context, ParentJadwalWidgetProvider.class);
            int[] ids = manager.getAppWidgetIds(name);
            if (ids != null && ids.length > 0) {
                for (int id : ids) {
                    ParentJadwalWidgetProvider.updateAppWidget(context, manager, id);
                }
            }
        } catch (Exception e) {
            Log.e(TAG, "Error updating parent jadwal widget", e);
        }
    }

    public static void notifyParentResultWidget(Context context) {
        try {
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            ComponentName name = new ComponentName(context, ParentResultSummaryWidgetProvider.class);
            int[] ids = manager.getAppWidgetIds(name);
            if (ids != null && ids.length > 0) {
                for (int id : ids) {
                    ParentResultSummaryWidgetProvider.updateAppWidget(context, manager, id);
                }
            }
        } catch (Exception e) {
            Log.e(TAG, "Error updating parent result widget", e);
        }
    }

    public static void notifyAllWidgets(Context context) {
        notifySelfWidget(context);
        notifyStudentWidget(context);
        notifyParentJadwalWidget(context);
        notifyParentResultWidget(context);
    }
}
