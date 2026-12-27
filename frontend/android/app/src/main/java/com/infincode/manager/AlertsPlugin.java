package com.infincode.manager;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.concurrent.TimeUnit;

/** System pop-ups for the shop's alerts. With Firebase set on the server (push) they come at once; without it the sign-in is kept here and AlertsWorker polls. */
@CapacitorPlugin(name = "Alerts", permissions = { @Permission(alias = "notify", strings = { Manifest.permission.POST_NOTIFICATIONS }) })
public class AlertsPlugin extends Plugin {
    static final String PREFS = "alerts", WORK = "finbiz-alerts";

    @PluginMethod
    public void ask(PluginCall call) {
        if (Build.VERSION.SDK_INT < 33 || getPermissionState("notify") == PermissionState.GRANTED) { granted(call); return; }
        requestPermissionForAlias("notify", call, "afterAsk");
    }

    @PermissionCallback
    private void afterAsk(PluginCall call) { granted(call); }

    private void granted(PluginCall call) {
        boolean ok = Build.VERSION.SDK_INT < 33 || getPermissionState("notify") == PermissionState.GRANTED;
        call.resolve(new com.getcapacitor.JSObject().put("granted", ok));
    }

    @PluginMethod
    public void start(PluginCall call) {
        Context c = getContext();
        SharedPreferences.Editor e = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit();
        String token = call.getString("token", ""), api = call.getString("apiBase", "");
        if (token.isEmpty() || api.isEmpty()) { call.reject("token and apiBase are needed"); return; }
        e.putString("token", token).putString("api", api).apply();
        Constraints net = new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
        WorkManager w = WorkManager.getInstance(c);
        w.enqueueUniquePeriodicWork(WORK, ExistingPeriodicWorkPolicy.UPDATE, new PeriodicWorkRequest.Builder(AlertsWorker.class, 15, TimeUnit.MINUTES).setConstraints(net).build());
        w.enqueueUniqueWork(WORK + "-now", ExistingWorkPolicy.REPLACE, new OneTimeWorkRequest.Builder(AlertsWorker.class).setConstraints(net).build());
        call.resolve();
    }

    /** Keeps the server's Firebase settings for every later start of the app. `ready`: push can be registered. */
    @PluginMethod
    public void push(PluginCall call) {
        SharedPreferences.Editor e = getContext().getSharedPreferences(FinBizApp.PUSH, Context.MODE_PRIVATE).edit();
        for (String k : new String[] { "appId", "apiKey", "projectId", "senderId" }) e.putString(k, call.getString(k));
        e.apply();
        call.resolve(new com.getcapacitor.JSObject().put("ready", FinBizApp.startFirebase(getContext())));
    }

    /** Many phones stop closed apps to save battery, and their alerts with them. `ask` shows Android's own yes/no window. */
    @PluginMethod
    @SuppressLint("BatteryLife")
    public void background(PluginCall call) {
        Context c = getContext();
        boolean ok = c.getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(c.getPackageName());
        if (!ok && Boolean.TRUE.equals(call.getBoolean("ask", false))) try { getActivity().startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + c.getPackageName()))); }
            catch (ActivityNotFoundException e) { getActivity().startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)); }
        call.resolve(new com.getcapacitor.JSObject().put("allowed", ok));
    }

    /** The phone's own page for this app's notifications, where some brands keep pop-ups switched off. */
    @PluginMethod
    public void settings(PluginCall call) {
        getActivity().startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName()));
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Context c = getContext();
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply();
        WorkManager.getInstance(c).cancelUniqueWork(WORK);
        call.resolve();
    }
}
