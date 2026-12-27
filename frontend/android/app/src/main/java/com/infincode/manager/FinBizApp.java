package com.infincode.manager;

import android.app.Application;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;

/**
 * Push must work in a process Android starts only to show a notification, before any screen exists. So the channel and
 * Firebase are set up here, from the settings the server gave after sign-in (AlertsPlugin.push), not from google-services.json.
 */
public class FinBizApp extends Application {
    static final String PUSH = "push";

    @Override
    public void onCreate() {
        super.onCreate();
        // Pops up over other apps with a sound. Android keeps the person's own choice if they turned it down.
        NotificationChannel ch = new NotificationChannel(AlertsWorker.CHANNEL, "Shop alerts", NotificationManager.IMPORTANCE_HIGH);
        ch.enableVibration(true);
        getSystemService(NotificationManager.class).createNotificationChannel(ch);
        startFirebase(this);
    }

    /** False until the server has sent its Firebase settings. */
    static boolean startFirebase(Context c) {
        if (!FirebaseApp.getApps(c).isEmpty()) return true;
        SharedPreferences p = c.getSharedPreferences(PUSH, Context.MODE_PRIVATE);
        if (p.getString("appId", null) == null) return false;
        try {
            FirebaseApp.initializeApp(c, new FirebaseOptions.Builder().setApplicationId(p.getString("appId", "")).setApiKey(p.getString("apiKey", ""))
                .setProjectId(p.getString("projectId", "")).setGcmSenderId(p.getString("senderId", "")).build());
            return true;
        } catch (RuntimeException e) { p.edit().clear().apply(); return false; } // a wrong setting must not stop the app from opening
    }
}
