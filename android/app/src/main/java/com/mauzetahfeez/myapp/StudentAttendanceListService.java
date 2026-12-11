package com.mauzetahfeez.myapp;

import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Shader;
import android.util.Base64;
import android.util.LruCache;
import android.view.View;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

public class StudentAttendanceListService extends RemoteViewsService {

    private static final int AVATAR_SIZE_PX = 84;
    private static final int MEMORY_CACHE_MAX_BYTES = 4 * 1024 * 1024; // 4 MB

    private static final LruCache<String, Bitmap> AVATAR_MEMORY_CACHE =
            new LruCache<String, Bitmap>(MEMORY_CACHE_MAX_BYTES) {
                @Override
                protected int sizeOf(String key, Bitmap value) {
                    return value.getByteCount();
                }
            };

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

                String photoUrl = student.optString("photo_url", "");
                if (photoUrl.isEmpty()) photoUrl = student.optString("avatar_url", "");
                if (photoUrl.isEmpty()) photoUrl = student.optString("photo", "");

                String status = student.optString("status", "").toLowerCase();
                String time = student.optString("time", "");

                // Profile picture with crisp gold-ringed circular crop, falling back to initial badge
                String initial = name.length() > 0 ? name.substring(0, 1).toUpperCase() : "S";
                Bitmap avatarBitmap = loadCircularAvatar(context, photoUrl);
                if (avatarBitmap != null) {
                    views.setImageViewBitmap(R.id.item_student_photo, avatarBitmap);
                    views.setViewVisibility(R.id.item_student_photo, View.VISIBLE);
                    views.setViewVisibility(R.id.item_student_avatar, View.GONE);
                } else {
                    views.setTextViewText(R.id.item_student_avatar, initial);
                    views.setViewVisibility(R.id.item_student_avatar, View.VISIBLE);
                    views.setViewVisibility(R.id.item_student_photo, View.GONE);
                }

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

    private static Bitmap loadCircularAvatar(Context context, String rawUrl) {
        if (rawUrl == null) return null;
        String url = rawUrl.trim();
        if (url.isEmpty() || "null".equalsIgnoreCase(url) || "undefined".equalsIgnoreCase(url)) {
            return null;
        }

        String cacheKey = hashKey(url);
        Bitmap cached = AVATAR_MEMORY_CACHE.get(cacheKey);
        if (cached != null && !cached.isRecycled()) {
            return cached;
        }

        File cacheDir = new File(context.getCacheDir(), "widget_avatars");
        if (!cacheDir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            cacheDir.mkdirs();
        }
        File diskFile = new File(cacheDir, cacheKey + ".png");
        if (diskFile.exists() && diskFile.length() > 0) {
            Bitmap fromDisk = BitmapFactory.decodeFile(diskFile.getAbsolutePath());
            if (fromDisk != null) {
                AVATAR_MEMORY_CACHE.put(cacheKey, fromDisk);
                return fromDisk;
            }
        }

        Bitmap decoded = null;
        if (url.startsWith("data:image/")) {
            decoded = decodeDataUrl(url);
        } else if (url.startsWith("http://") || url.startsWith("https://")) {
            decoded = downloadBitmap(url);
        }

        if (decoded == null) {
            return null;
        }

        Bitmap circular = toCircularGoldRingBitmap(decoded, AVATAR_SIZE_PX);
        if (decoded != circular && !decoded.isRecycled()) {
            decoded.recycle();
        }
        if (circular != null) {
            AVATAR_MEMORY_CACHE.put(cacheKey, circular);
            saveBitmapToDisk(circular, diskFile);
        }
        return circular;
    }

    private static Bitmap decodeDataUrl(String dataUrl) {
        try {
            int commaIdx = dataUrl.indexOf(',');
            if (commaIdx < 0) return null;
            String base64Part = dataUrl.substring(commaIdx + 1);
            byte[] bytes = Base64.decode(base64Part, Base64.DEFAULT);
            return decodeSampledBytes(bytes);
        } catch (Exception e) {
            return null;
        }
    }

    private static Bitmap downloadBitmap(String urlString) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(urlString);
            conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(3500);
            conn.setReadTimeout(4000);
            conn.setInstanceFollowRedirects(true);
            conn.setRequestProperty("User-Agent", "MauzeTahfeez-AndroidWidget/1.0");
            if (conn.getResponseCode() != HttpURLConnection.HTTP_OK) {
                return null;
            }
            try (InputStream is = conn.getInputStream();
                 ByteArrayOutputStream buffer = new ByteArrayOutputStream()) {
                byte[] data = new byte[8192];
                int nRead;
                while ((nRead = is.read(data, 0, data.length)) != -1) {
                    buffer.write(data, 0, nRead);
                }
                return decodeSampledBytes(buffer.toByteArray());
            }
        } catch (Exception e) {
            return null;
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    private static Bitmap decodeSampledBytes(byte[] bytes) {
        if (bytes == null || bytes.length == 0) return null;
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(bytes, 0, bytes.length, bounds);
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null;

        int sampleSize = 1;
        int minDim = Math.min(bounds.outWidth, bounds.outHeight);
        while (minDim / (sampleSize * 2) >= AVATAR_SIZE_PX) {
            sampleSize *= 2;
        }

        BitmapFactory.Options opts = new BitmapFactory.Options();
        opts.inSampleSize = sampleSize;
        opts.inPreferredConfig = Bitmap.Config.ARGB_8888;
        return BitmapFactory.decodeByteArray(bytes, 0, bytes.length, opts);
    }

    private static Bitmap toCircularGoldRingBitmap(Bitmap source, int sizePx) {
        if (source == null) return null;
        Bitmap output = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(output);

        float radius = sizePx / 2f;
        float ringWidth = 3.0f;

        // Center-crop scale matrix for BitmapShader
        BitmapShader shader = new BitmapShader(source, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
        Matrix matrix = new Matrix();
        float scale;
        float dx = 0f;
        float dy = 0f;
        int w = source.getWidth();
        int h = source.getHeight();
        if (w * sizePx > sizePx * h) {
            scale = (float) sizePx / (float) h;
            dx = (sizePx - w * scale) * 0.5f;
        } else {
            scale = (float) sizePx / (float) w;
            dy = (sizePx - h * scale) * 0.5f;
        }
        matrix.setScale(scale, scale);
        matrix.postTranslate(dx, dy);
        shader.setLocalMatrix(matrix);

        Paint imagePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        imagePaint.setShader(shader);
        canvas.drawCircle(radius, radius, radius - ringWidth * 0.5f, imagePaint);

        // Subtle gold border ring matching widget aesthetic
        Paint borderPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        borderPaint.setStyle(Paint.Style.STROKE);
        borderPaint.setStrokeWidth(ringWidth);
        borderPaint.setColor(0xFFD4AF37);
        canvas.drawCircle(radius, radius, radius - ringWidth * 0.5f, borderPaint);

        return output;
    }

    private static void saveBitmapToDisk(Bitmap bitmap, File file) {
        try (FileOutputStream fos = new FileOutputStream(file)) {
            bitmap.compress(Bitmap.CompressFormat.PNG, 95, fos);
        } catch (Exception ignored) {
        }
    }

    private static String hashKey(String input) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(hash.length * 2);
            for (byte b : hash) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (Exception e) {
            return String.valueOf(input.hashCode());
        }
    }
}
