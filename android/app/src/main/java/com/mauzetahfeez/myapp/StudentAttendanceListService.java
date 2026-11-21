package com.mauzetahfeez.myapp;

import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;

import org.json.JSONArray;
import org.json.JSONObject;

public class StudentAttendanceListService extends RemoteViewsService {

    @Override
    public RemoteViewsFactory onGetViewFactory(Intent intent) {
        return new StudentAttendanceListFactory(getApplicationContext());
    }

    static class StudentAttendanceListFactory implements RemoteViewsFactory {

        private final Context context;
        private JSONArray roster = new JSONArray();

        public StudentAttendanceListFactory(Context context) {
            this.context = context;
        }

        @Override
        public void onCreate() {
            loadData();
        }

        @Override
        public void onDataSetChanged() {
            loadData();
        }

        private void loadData() {
            roster = WidgetDataStore.getStudentsRoster(context);
        }

        @Override
        public void onDestroy() {
            roster = new JSONArray();
        }

        @Override
        public int getCount() {
            return roster != null ? roster.length() : 0;
        }

        @Override
        public RemoteViews getViewAt(int position) {
            if (roster == null || position < 0 || position >= roster.length()) {
                return null;
            }

            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_student_item);

            try {
                JSONObject student = roster.getJSONObject(position);
                String id = student.optString("id", "");
                if (id.isEmpty()) id = student.optString("student_id", "");
                if (id.isEmpty()) id = student.optString("studentId", "");

                String name = student.optString("name", "");
                if (name.isEmpty()) name = student.optString("student_name", "");
                if (name.isEmpty()) name = student.optString("full_name", "Student " + (position + 1));

                String its = student.optString("its", "");
                if (its.isEmpty()) its = student.optString("roll_no", "");
                if (its.isEmpty()) its = student.optString("its_number", "");

                String status = student.optString("status", "").toLowerCase();
                String time = student.optString("time", "");

                // Initial for avatar
                String initial = name.length() > 0 ? name.substring(0, 1).toUpperCase() : "S";
                views.setTextViewText(R.id.item_student_avatar, initial);

                views.setTextViewText(R.id.item_student_name, name);
                views.setTextViewText(R.id.item_student_its, its.isEmpty() ? "ID: " + id : "ITS: " + its);

                // Configure status badge
                if ("present".equals(status) || "p".equals(status)) {
                    views.setTextViewText(R.id.item_status_badge, "PRESENT" + (time.isEmpty() ? "" : " • " + time));
                    views.setInt(R.id.item_status_badge, "setBackgroundResource", R.drawable.bg_badge_present);
                    views.setTextColor(R.id.item_status_badge, 0xFF10B981);
                } else if ("absent".equals(status) || "a".equals(status)) {
                    views.setTextViewText(R.id.item_status_badge, "ABSENT");
                    views.setInt(R.id.item_status_badge, "setBackgroundResource", R.drawable.bg_badge_absent);
                    views.setTextColor(R.id.item_status_badge, 0xFFEF4444);
                } else if ("uzur".equals(status) || "u".equals(status) || "excused".equals(status) || "leave".equals(status)) {
                    views.setTextViewText(R.id.item_status_badge, "UZUR");
                    views.setInt(R.id.item_status_badge, "setBackgroundResource", R.drawable.bg_badge_amber);
                    views.setTextColor(R.id.item_status_badge, 0xFFF59E0B);
                } else {
                    views.setTextViewText(R.id.item_status_badge, "UNMARKED");
                    views.setInt(R.id.item_status_badge, "setBackgroundResource", R.drawable.bg_badge_gold_pill);
                    views.setTextColor(R.id.item_status_badge, 0xFF94A3B8);
                }

                // Fill-In Intent for Present Button
                Intent fillInPresent = new Intent();
                fillInPresent.putExtra("student_id", id);
                fillInPresent.putExtra("student_name", name);
                fillInPresent.putExtra("status", "present");
                views.setOnClickFillInIntent(R.id.btn_item_present, fillInPresent);

                // Fill-In Intent for Absent Button
                Intent fillInAbsent = new Intent();
                fillInAbsent.putExtra("student_id", id);
                fillInAbsent.putExtra("student_name", name);
                fillInAbsent.putExtra("status", "absent");
                views.setOnClickFillInIntent(R.id.btn_item_absent, fillInAbsent);

                // Fill-In Intent for Item Root (toggles to present if not marked, or opens)
                Intent fillInRoot = new Intent();
                fillInRoot.putExtra("student_id", id);
                fillInRoot.putExtra("student_name", name);
                fillInRoot.putExtra("status", "present".equals(status) ? "absent" : "present");
                views.setOnClickFillInIntent(R.id.widget_student_item_root, fillInRoot);

            } catch (Exception e) {
                e.printStackTrace();
            }

            return views;
        }

        @Override
        public RemoteViews getLoadingView() {
            return null;
        }

        @Override
        public int getViewTypeCount() {
            return 1;
        }

        @Override
        public long getItemId(int position) {
            return position;
        }

        @Override
        public boolean hasStableIds() {
            return true;
        }
    }
}
