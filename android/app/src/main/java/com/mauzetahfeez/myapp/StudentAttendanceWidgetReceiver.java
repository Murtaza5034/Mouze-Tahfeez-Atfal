package com.mauzetahfeez.myapp;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.widget.Toast;

public class StudentAttendanceWidgetReceiver extends BroadcastReceiver {

    public static final String ACTION_MARK_STUDENT_STATUS = "com.mauzetahfeez.myapp.ACTION_MARK_STUDENT_STATUS";
    public static final String ACTION_MARK_ALL_PRESENT = "com.mauzetahfeez.myapp.ACTION_MARK_ALL_PRESENT";
    public static final String ACTION_REFRESH_STUDENT_WIDGET = "com.mauzetahfeez.myapp.ACTION_REFRESH_STUDENT_WIDGET";

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent != null ? intent.getAction() : null;
        if (action == null) return;

        if (ACTION_REFRESH_STUDENT_WIDGET.equals(action)) {
            WidgetDataStore.notifyStudentWidget(context);
            WidgetDataStore.playHapticFeedback(context, true);
            Toast.makeText(context, "Student list refreshed", Toast.LENGTH_SHORT).show();
            return;
        }

        if (ACTION_MARK_ALL_PRESENT.equals(action)) {
            int count = WidgetDataStore.markAllStudentsPresent(context);
            WidgetDataStore.playHapticFeedback(context, true);
            if (count > 0) {
                Toast.makeText(context, "All students marked Present ✓ (" + count + " updated)", Toast.LENGTH_SHORT).show();
            } else {
                Toast.makeText(context, "All students are already marked Present", Toast.LENGTH_SHORT).show();
            }
            return;
        }

        if (ACTION_MARK_STUDENT_STATUS.equals(action)) {
            String studentId = intent.getStringExtra("student_id");
            String studentName = intent.getStringExtra("student_name");
            String status = intent.getStringExtra("status");

            if (studentId == null || status == null) return;

            String nowTime = WidgetDataStore.getCurrentTimeFormatted();
            boolean updated = WidgetDataStore.updateStudentStatus(context, studentId, status, nowTime);

            if (updated) {
                WidgetDataStore.playHapticFeedback(context, true);
                boolean isPresent = "present".equalsIgnoreCase(status);
                String msg = (studentName != null ? studentName : "Student") + " marked " + (isPresent ? "Present ✓" : "Absent ✕");
                Toast.makeText(context, msg, Toast.LENGTH_SHORT).show();
            }
        }
    }
}
