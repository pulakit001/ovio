package com.ovio.mobile;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;
import com.ovio.mobile.asr.OvioAsrPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(OvioAsrPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
