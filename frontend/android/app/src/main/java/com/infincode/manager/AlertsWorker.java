package com.infincode.manager;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import androidx.work.WorkManager;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONArray;
import org.json.JSONObject;

/** Asks the server for alerts newer than the last one shown and pops each up. The first run only remembers where it is. */
public class AlertsWorker extends Worker {
    static final String CHANNEL = "finbiz-alerts";

    public AlertsWorker(@NonNull Context c, @NonNull WorkerParameters p) { super(c, p); }

    @NonNull
    @Override
    public Result doWork() {
        Context c = getApplicationContext();
        SharedPreferences sp = c.getSharedPreferences(AlertsPlugin.PREFS, Context.MODE_PRIVATE);
        String token = sp.getString("token", null), api = sp.getString("api", null);
        if (token == null || api == null) return Result.success();
        try {
            HttpURLConnection h = (HttpURLConnection) new URL(api + "/api/notifications?limit=20").openConnection();
            h.setRequestProperty("Authorization", "Bearer " + token);
            h.setConnectTimeout(20000); h.setReadTimeout(60000); // the server may be waking up
            int code = h.getResponseCode();
            if (code == 401) { sp.edit().clear().apply(); WorkManager.getInstance(c).cancelUniqueWork(AlertsPlugin.WORK); return Result.success(); }
            if (code != 200) return Result.retry();
            StringBuilder sb = new StringBuilder();
            try (BufferedReader r = new BufferedReader(new InputStreamReader(h.getInputStream()))) { String l; while ((l = r.readLine()) != null) sb.append(l); }
            JSONArray rows = new JSONObject(sb.toString()).getJSONArray("notifications"); // newest first
            long last = sp.getLong("last", -1), top = last;
            for (int i = rows.length() - 1; i >= 0; i--) {
                JSONObject n = rows.getJSONObject(i);
                long id = n.getLong("id");
                if (id <= last) continue;
                top = Math.max(top, id);
                if (last >= 0 && n.isNull("read_at")) show(c, id, n.optString("title"), n.optString("body"));
            }
            if (top != last) sp.edit().putLong("last", top).apply();
            else if (last < 0) sp.edit().putLong("last", 0).apply(); // nothing yet: later alerts count as new
            return Result.success();
        } catch (Exception e) { return Result.retry(); }
    }

    private void show(Context c, long id, String title, String body) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Shop alerts", NotificationManager.IMPORTANCE_HIGH);
            c.getSystemService(NotificationManager.class).createNotificationChannel(ch);
        }
        Intent open = new Intent(c, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CHANNEL).setSmallIcon(R.drawable.ic_stat).setContentTitle(title).setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body)).setPriority(NotificationCompat.PRIORITY_HIGH).setAutoCancel(true).setContentIntent(pi);
        try { NotificationManagerCompat.from(c).notify((int) id, b.build()); } catch (SecurityException ignored) {} // permission not granted
    }
}
