package com.mauzetahfeez.myapp;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

/**
 * Restarts the zero-open attendance service after device reboot / app update,
 * so teachers stay covered without ever opening the app again.
 */
public class AttendanceBootReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getAction();
        if (action == null) return;
        if (!Intent.ACTION_BOOT_COMPLETED.equals(action)
                && !"android.intent.action.QUICKBOOT_POWERON".equals(action)
                && !Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            return;
        }
        try {
            SharedPreferences ctx = context.getSharedPreferences(
                    AttendanceAutoMarkService.PREFS_CTX, Context.MODE_PRIVATE);
            if (!ctx.getBoolean("enabled", false)) return;
            String teacherId = ctx.getString("teacher_id", "");
            if (teacherId == null || teacherId.isEmpty()) return;
            AttendanceAutoMarkService.start(context);
        } catch (Exception ignored) {}
    }
}
