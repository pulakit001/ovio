package com.ovio.mobile;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;
import com.ovio.mobile.asr.OvioAsrPlugin;
import com.ovio.mobile.notes.OvioNotesPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(OvioAsrPlugin.class);
        registerPlugin(OvioNotesPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
