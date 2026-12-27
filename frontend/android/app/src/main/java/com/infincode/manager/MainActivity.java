package com.infincode.manager;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(WaSharePlugin.class);
        registerPlugin(AlertsPlugin.class);
        registerPlugin(EarPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
