package com.infincode.manager;

import android.Manifest;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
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

/** System pop-ups for the shop's alerts without Firebase: the sign-in is kept here and AlertsWorker polls the server. */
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

    @PluginMethod
    public void stop(PluginCall call) {
        Context c = getContext();
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply();
        WorkManager.getInstance(c).cancelUniqueWork(WORK);
        call.resolve();
    }
}
