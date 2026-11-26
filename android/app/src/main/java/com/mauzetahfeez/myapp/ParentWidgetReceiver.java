package com.mauzetahfeez.myapp;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Calendar;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class ParentWidgetReceiver extends BroadcastReceiver {

    private static final String TAG = "ParentWidgetReceiver";
    public static final String ACTION_REFRESH_PARENT_JADWAL = "com.mauzetahfeez.myapp.ACTION_REFRESH_PARENT_JADWAL";
    public static final String ACTION_REFRESH_PARENT_RESULT = "com.mauzetahfeez.myapp.ACTION_REFRESH_PARENT_RESULT";

    private static final ExecutorService executor = Executors.newSingleThreadExecutor();
    private static final Handler mainHandler = new Handler(Looper.getMainLooper());

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent != null ? intent.getAction() : null;
        if (action == null) return;

        if (ACTION_REFRESH_PARENT_JADWAL.equals(action) || ACTION_REFRESH_PARENT_RESULT.equals(action)) {
            final boolean isJadwal = ACTION_REFRESH_PARENT_JADWAL.equals(action);
            WidgetDataStore.playHapticFeedback(context, true);

            String studentId = WidgetDataStore.getParentStudentId(context);
            String userId = WidgetDataStore.getParentUserId(context);
            String section = WidgetDataStore.getParentSection(context);
            String apiBase = WidgetDataStore.getParentApiBase(context);

            if (studentId.isEmpty() || userId.isEmpty()) {
                // Fallback: still re-render local cache and prompt to open app once
                WidgetDataStore.notifyParentJadwalWidget(context);
                WidgetDataStore.notifyParentResultWidget(context);
                Toast.makeText(context, "Open Mauze Tahfeez once to link your child's profile", Toast.LENGTH_SHORT).show();
                return;
            }

            final PendingResult pendingResult = goAsync();
            executor.execute(() -> {
                try {
                    String dayKey = getTodayDayKey();
                    String urlStr = apiBase + "/api/atfal-db?parentWidget=1&student_id="
                            + Uri.encode(studentId)
                            + "&user_id=" + Uri.encode(userId)
                            + "&section=" + Uri.encode(section)
                            + "&day=" + Uri.encode(dayKey);

                    URL url = new URL(urlStr);
                    HttpURLConnection conn = (HttpURLConnection) url.openConnection();
                    conn.setRequestMethod("GET");
                    conn.setConnectTimeout(5000);
                    conn.setReadTimeout(6000);
                    conn.setUseCaches(false);

                    int code = conn.getResponseCode();
                    if (code >= 200 && code < 300) {
                        BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                        StringBuilder sb = new StringBuilder();
                        String line;
                        while ((line = reader.readLine()) != null) {
                            sb.append(line);
                        }
                        reader.close();

                        JSONObject resp = new JSONObject(sb.toString());
                        if (resp.optBoolean("ok", false)) {
                            JSONObject student = resp.optJSONObject("student");
                            if (student != null) {
                                String sName = student.optString("name", WidgetDataStore.getParentStudentName(context));
                                WidgetDataStore.saveParentContext(context, studentId, userId, sName, section, apiBase);
                            }
                            JSONObject todayJadwal = resp.optJSONObject("todayJadwal");
                            if (todayJadwal != null) {
                                WidgetDataStore.saveParentJadwalJson(context, todayJadwal.toString());
                            }
                            JSONObject resultSummary = resp.optJSONObject("resultSummary");
                            if (resultSummary != null) {
                                WidgetDataStore.saveParentResultJson(context, resultSummary.toString());
                            }

                            mainHandler.post(() -> {
                                WidgetDataStore.notifyParentJadwalWidget(context);
                                WidgetDataStore.notifyParentResultWidget(context);
                                Toast.makeText(
                                        context,
                                        isJadwal ? "Today's Jadwal updated" : "Result Summary updated",
                                        Toast.LENGTH_SHORT
                                ).show();
                            });
                        }
                    } else {
                        mainHandler.post(() -> {
                            WidgetDataStore.notifyParentJadwalWidget(context);
                            WidgetDataStore.notifyParentResultWidget(context);
                            Toast.makeText(context, "Refreshed from cache", Toast.LENGTH_SHORT).show();
                        });
                    }
                    conn.disconnect();
                } catch (Exception e) {
                    Log.w(TAG, "Fast refresh failed, showing cached data", e);
                    mainHandler.post(() -> {
                        WidgetDataStore.notifyParentJadwalWidget(context);
                        WidgetDataStore.notifyParentResultWidget(context);
                        Toast.makeText(context, "Offline — showing latest saved data", Toast.LENGTH_SHORT).show();
                    });
                } finally {
                    pendingResult.finish();
                }
            });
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
}
