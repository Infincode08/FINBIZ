package com.infincode.manager;

import android.Manifest;
import android.content.Intent;
import android.media.AudioManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.view.WindowManager;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;

/**
 * An ear that stays open for the whole conversation. Android's recogniser stops after every sentence and every pause, and
 * beeps each time it starts; here it is started again at once, with the beep silenced, so no words are lost in between.
 * Everything runs on the main thread, as SpeechRecognizer demands.
 */
@CapacitorPlugin(name = "Ear", permissions = { @Permission(alias = "mic", strings = { Manifest.permission.RECORD_AUDIO }) })
public class EarPlugin extends Plugin {
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final Runnable unmute = () -> silence(false), again = this::listen, watch = this::watch;
    private SpeechRecognizer rec;
    private Hearing now;
    private String language = "hi-IN";
    /** talking: the assistant is speaking, so the sound must not be cut. */
    private boolean open, talking, silent;
    private int fails;
    /** Last sign of life: some phones' recognisers stop answering without any error. */
    private long alive;

    @PluginMethod
    public void start(PluginCall call) {
        if (getPermissionState("mic") != PermissionState.GRANTED) { requestPermissionForAlias("mic", call, "afterAsk"); return; }
        begin(call);
    }

    @PermissionCallback
    private void afterAsk(PluginCall call) {
        if (getPermissionState("mic") == PermissionState.GRANTED) begin(call); else call.reject("mic", "NO_MIC");
    }

    private void begin(PluginCall call) {
        if (!SpeechRecognizer.isRecognitionAvailable(getContext())) { call.reject("speech", "NO_SPEECH"); return; }
        language = call.getString("language", "hi-IN");
        ui.post(() -> {
            open = true; talking = false; fails = 0;
            getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            drop(); listen();
            ui.removeCallbacks(watch); ui.postDelayed(watch, 3000);
            call.resolve();
        });
    }

    @PluginMethod
    public void stop(PluginCall call) { ui.post(this::close); call.resolve(); }

    /** The person pressed Send, or paused: give the final words now. */
    @PluginMethod
    public void flush(PluginCall call) { ui.post(() -> { if (rec != null) rec.stopListening(); }); call.resolve(); }

    /** Before the assistant speaks: answers once the sound is back on, so its first word is heard. */
    @PluginMethod
    public void talking(PluginCall call) {
        ui.post(() -> { talking = Boolean.TRUE.equals(call.getBoolean("on", false)); if (talking) whenLoud(call); else call.resolve(); });
    }

    private void whenLoud(PluginCall call) { if (silent) ui.postDelayed(() -> whenLoud(call), 50); else call.resolve(); }

    private void listen() {
        ui.removeCallbacks(again);
        if (!open) return;
        if (rec == null) rec = SpeechRecognizer.createSpeechRecognizer(getContext());
        rec.setRecognitionListener(now = new Hearing());
        if (!talking) silence(true);
        alive = SystemClock.elapsedRealtime();
        rec.startListening(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM).putExtra(RecognizerIntent.EXTRA_LANGUAGE, language)
            .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5).putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            .putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getContext().getPackageName()).putExtra("android.speech.extra.DICTATION_MODE", true)
            .putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1500L));
    }

    private void later(long ms) { ui.removeCallbacks(again); if (open) ui.postDelayed(again, ms); }

    private void drop() { now = null; if (rec != null) { rec.cancel(); rec.destroy(); rec = null; } }

    private void watch() {
        if (!open) return;
        if (SystemClock.elapsedRealtime() - alive > 8000) { drop(); listen(); }
        ui.postDelayed(watch, 3000);
    }

    /** The recogniser's beep plays on the music stream. Never left off longer than 1.5 seconds, whatever happens. */
    private void silence(boolean on) {
        AudioManager a = getContext().getSystemService(AudioManager.class);
        ui.removeCallbacks(unmute);
        try {
            if (on && !silent && !a.isStreamMute(AudioManager.STREAM_MUSIC)) { a.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_MUTE, 0); silent = true; }
            else if (!on && silent) { a.adjustStreamVolume(AudioManager.STREAM_MUSIC, AudioManager.ADJUST_UNMUTE, 0); silent = false; }
        } catch (SecurityException e) { silent = false; } // Do Not Disturb: the beep stays
        if (silent) ui.postDelayed(unmute, 1500);
    }

    private void close() {
        open = false; talking = false;
        ui.removeCallbacks(again); ui.removeCallbacks(watch);
        drop(); silence(false);
        if (getActivity() != null) getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    /** The mic never stays on behind another app. */
    @Override
    protected void handleOnStop() { close(); }

    @Override
    protected void handleOnDestroy() { close(); }

    private class Hearing implements RecognitionListener {
        private boolean old() { alive = SystemClock.elapsedRealtime(); return this != now || !open; }

        private void tell(Bundle b, boolean done) {
            ArrayList<String> m = b == null ? null : b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            if (done || (m != null && !m.isEmpty() && !m.get(0).trim().isEmpty())) notifyListeners("heard", new JSObject().put("matches", m == null ? new JSArray() : new JSArray(m)).put("final", done));
        }

        @Override public void onReadyForSpeech(Bundle p) { if (!old()) { ui.removeCallbacks(unmute); ui.postDelayed(unmute, 350); } } // the beep is over by then
        @Override public void onBeginningOfSpeech() { old(); }
        @Override public void onRmsChanged(float db) { old(); }
        @Override public void onBufferReceived(byte[] b) {}
        @Override public void onEndOfSpeech() { if (!old() && !talking) silence(true); }
        @Override public void onPartialResults(Bundle b) { if (!old()) { fails = 0; tell(b, false); } }
        @Override public void onResults(Bundle b) { if (!old()) { fails = 0; tell(b, true); listen(); } }
        @Override public void onEvent(int type, Bundle p) {}

        @Override
        public void onError(int e) {
            if (old()) return;
            tell(null, true); // what was heard so far is all there will be
            if (e == SpeechRecognizer.ERROR_NO_MATCH || e == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) { later(100); return; } // a quiet moment
            if (++fails > 5 || e == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS || e == 12 || e == 13) { // 12, 13: no such language on this phone
                close(); notifyListeners("broken", new JSObject().put("network", e == SpeechRecognizer.ERROR_NETWORK || e == SpeechRecognizer.ERROR_NETWORK_TIMEOUT)); return;
            }
            drop(); later(250L * fails);
        }
    }
}
