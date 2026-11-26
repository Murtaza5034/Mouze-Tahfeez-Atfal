package com.mauzetahfeez.myapp;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.SweepGradient;
import android.graphics.Typeface;
import android.os.Build;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONObject;

public class ParentResultSummaryWidgetProvider extends AppWidgetProvider {

    public static final String ACTION_UPDATE_PARENT_RESULT = "com.mauzetahfeez.myapp.ACTION_UPDATE_PARENT_RESULT";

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
        if (ACTION_UPDATE_PARENT_RESULT.equals(intent.getAction()) ||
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

    /**
     * Renders a crisp, high-DPI circular Weekly Score infographic gauge.
     */
    private static Bitmap renderScoreInfographicBitmap(Context context, int score, int maxScore, boolean hasResult, int sizeDp) {
        float density = context.getResources().getDisplayMetrics().density;
        int sizePx = Math.max(120, Math.round(sizeDp * density));
        Bitmap bitmap = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);

        float cx = sizePx / 2f;
        float cy = sizePx / 2f;
        float strokeWidth = sizePx * 0.11f;
        float radius = (sizePx / 2f) - strokeWidth;
        RectF oval = new RectF(cx - radius, cy - radius, cx + radius, cy + radius);

        // Subtle inner glow background circle
        Paint bgCirclePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        bgCirclePaint.setColor(0x18C5A059);
        bgCirclePaint.setStyle(Paint.Style.FILL);
        canvas.drawCircle(cx, cy, radius - strokeWidth * 0.35f, bgCirclePaint);

        // Track ring
        Paint trackPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        trackPaint.setColor(0x28FFFFFF);
        trackPaint.setStyle(Paint.Style.STROKE);
        trackPaint.setStrokeWidth(strokeWidth);
        trackPaint.setStrokeCap(Paint.Cap.ROUND);
        canvas.drawArc(oval, 0, 360, false, trackPaint);

        // Progress arc
        float clampedScore = Math.max(0, Math.min(score, maxScore));
        float sweepAngle = (maxScore > 0 && hasResult) ? (clampedScore / (float) maxScore) * 360f : 0f;

        if (sweepAngle > 0f) {
            Paint progressPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
            progressPaint.setStyle(Paint.Style.STROKE);
            progressPaint.setStrokeWidth(strokeWidth);
            progressPaint.setStrokeCap(Paint.Cap.ROUND);

            int[] colors = clampedScore >= 80
                    ? new int[]{0xFFF59E0B, 0xFFFBBF24, 0xFF10B981, 0xFF34D399}
                    : (clampedScore >= 50
                        ? new int[]{0xFFD97706, 0xFFF59E0B, 0xFFFBBF24, 0xFFFDE047}
                        : new int[]{0xFFEF4444, 0xFFF59E0B, 0xFFFBBF24});

            SweepGradient gradient = new SweepGradient(cx, cy, colors, null);
            android.graphics.Matrix matrix = new android.graphics.Matrix();
            matrix.postRotate(-90f, cx, cy);
            gradient.setLocalMatrix(matrix);
            progressPaint.setShader(gradient);

            canvas.drawArc(oval, -90f, sweepAngle, false, progressPaint);
        }

        // Center Score Number
        Paint scorePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        scorePaint.setColor(0xFFF8FAFC);
        scorePaint.setTextAlign(Paint.Align.CENTER);
        scorePaint.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
        scorePaint.setTextSize(sizePx * 0.28f);
        String scoreText = hasResult ? String.valueOf(score) : "—";
        canvas.drawText(scoreText, cx, cy + (sizePx * 0.05f), scorePaint);

        // "/ 100" sublabel
        Paint subPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        subPaint.setColor(0xFFC5A059);
        subPaint.setTextAlign(Paint.Align.CENTER);
        subPaint.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
        subPaint.setTextSize(sizePx * 0.105f);
        canvas.drawText(hasResult ? ("/ " + maxScore) : "NO DATA", cx, cy + (sizePx * 0.19f), subPaint);

        // Top micro-label "SCORE"
        Paint topLabelPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        topLabelPaint.setColor(0xFF94A3B8);
        topLabelPaint.setTextAlign(Paint.Align.CENTER);
        topLabelPaint.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
        topLabelPaint.setTextSize(sizePx * 0.09f);
        canvas.drawText("SCORE", cx, cy - (sizePx * 0.19f), topLabelPaint);

        return bitmap;
    }

    public static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_parent_result_summary);

        Bundle options = appWidgetManager.getAppWidgetOptions(appWidgetId);
        int minWidth = options != null ? options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 240) : 240;
        int minHeight = options != null ? options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 120) : 120;
        boolean isCompact = minWidth < 220 || minHeight < 115;
        boolean isTall = minHeight >= 175;

        float density = context.getResources().getDisplayMetrics().density;
        int padPx = Math.round((isCompact ? 9 : 12) * density);
        views.setViewPadding(R.id.widget_parent_result_root, padPx, padPx, padPx, padPx);

        float labelSp = isCompact ? 10f : (isTall ? 12f : 11f);
        float valSp = isCompact ? 10f : (isTall ? 12f : 11f);
        views.setTextViewTextSize(R.id.lbl_total_jadeed, TypedValue.COMPLEX_UNIT_SP, labelSp);
        views.setTextViewTextSize(R.id.val_total_jadeed, TypedValue.COMPLEX_UNIT_SP, valSp);
        views.setTextViewTextSize(R.id.lbl_marhal_rank, TypedValue.COMPLEX_UNIT_SP, labelSp);
        views.setTextViewTextSize(R.id.val_marhal_rank, TypedValue.COMPLEX_UNIT_SP, valSp);
        views.setTextViewTextSize(R.id.lbl_overall_rank, TypedValue.COMPLEX_UNIT_SP, labelSp);
        views.setTextViewTextSize(R.id.val_overall_rank, TypedValue.COMPLEX_UNIT_SP, valSp);

        String studentName = WidgetDataStore.getParentStudentName(context);
        JSONObject summary = WidgetDataStore.getParentResultJson(context);

        boolean hasResult = summary.optBoolean("hasResult", false);
        String weekDate = summary.optString("weekDate", "");
        int weeklyScore = (int) Math.round(summary.optDouble("weeklyScore", 0));
        int maxScore = summary.optInt("maxScore", 100);
        String totalJadeed = summary.optString("totalJadeedDisplay", "—");
        if (totalJadeed.isEmpty()) totalJadeed = "—";

        int marhalaRank = summary.optInt("marhalaRank", 0);
        int overallRank = summary.optInt("overallRank", 0);
        String marhalaRankText = marhalaRank > 0 ? ("#" + marhalaRank) : "—";
        String overallRankText = overallRank > 0 ? ("#" + overallRank) : "—";

        String headerSub = studentName + (weekDate != null && !weekDate.isEmpty() ? (" • " + weekDate) : " • Weekly Summary");
        views.setTextViewText(R.id.result_student_and_week, headerSub);

        // Render high-DPI circular infographic bitmap scaled to widget size
        int gaugeSizeDp = isCompact ? 68 : (isTall ? 94 : 82);
        Bitmap gaugeBitmap = renderScoreInfographicBitmap(context, weeklyScore, maxScore, hasResult, gaugeSizeDp);
        views.setImageViewBitmap(R.id.result_score_infographic, gaugeBitmap);

        views.setTextViewText(R.id.val_total_jadeed, hasResult ? totalJadeed : "—");
        views.setTextViewText(R.id.val_marhal_rank, hasResult ? marhalaRankText : "—");
        views.setTextViewText(R.id.val_overall_rank, hasResult ? overallRankText : "—");

        // Expanded breakdown strip on taller widgets
        if (isTall && hasResult) {
            views.setViewVisibility(R.id.result_breakdown_strip, View.VISIBLE);
            views.setTextViewText(R.id.val_mini_murajazah, "Mur: " + summary.optInt("murajazah", 0) + "/30");
            views.setTextViewText(R.id.val_mini_juzhali, "Juz: " + summary.optInt("juzHali", 0) + "/30");
            views.setTextViewText(R.id.val_mini_takhteet, "Tak: " + summary.optInt("takhteet", 0) + "/20");
            views.setTextViewText(R.id.val_mini_jadeed, "Jad: " + summary.optInt("jadeed", 0) + "/20");
        } else {
            views.setViewVisibility(R.id.result_breakdown_strip, View.GONE);
        }

        int flagUpdate = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? (PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)
                : PendingIntent.FLAG_UPDATE_CURRENT;

        // Refresh action
        Intent refreshIntent = new Intent(context, ParentWidgetReceiver.class);
        refreshIntent.setAction(ParentWidgetReceiver.ACTION_REFRESH_PARENT_RESULT);
        refreshIntent.putExtra("appWidgetId", appWidgetId);
        PendingIntent refreshPending = PendingIntent.getBroadcast(context, appWidgetId + 5100, refreshIntent, flagUpdate);
        views.setOnClickPendingIntent(R.id.btn_refresh_parent_result, refreshPending);

        // Open App action (opens Report Card / Progress)
        Intent openAppIntent = new Intent(context, MainActivity.class);
        openAppIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        openAppIntent.putExtra("navigate_to", "Report Card");
        PendingIntent openPending = PendingIntent.getActivity(context, appWidgetId + 5200, openAppIntent, flagUpdate);
        views.setOnClickPendingIntent(R.id.btn_open_parent_result, openPending);
        views.setOnClickPendingIntent(R.id.result_main_card, openPending);

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }
}
