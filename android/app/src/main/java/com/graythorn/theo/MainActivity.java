package com.graythorn.theo;

import android.content.Intent;
import android.graphics.Insets;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onNewIntent(Intent intent) {
        setIntent(intent);
        super.onNewIntent(intent);
        // BridgeActivity dispatches both initial and warm intents here.
        if (intent != null && (Intent.ACTION_SEND.equals(intent.getAction())
            || Intent.ACTION_SEND_MULTIPLE.equals(intent.getAction()))) {
            setIntent(new Intent(this, MainActivity.class).setAction(Intent.ACTION_MAIN));
        }
    }

    @Override
    protected void onCreate(Bundle state) {
        registerPlugin(SystemBarsPlugin.class);
        registerPlugin(OfflineUnlockPlugin.class);
        registerPlugin(AppUpdaterPlugin.class);
        registerPlugin(BackupExportPlugin.class);
        registerPlugin(NoteSharePlugin.class);
        super.onCreate(state);

        // Edge-to-edge is enforced on Android 15+. Capacitor 7's automatic
        // margins consume the keyboard insets without reserving space for it.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM) {
            findViewById(android.R.id.content).setOnApplyWindowInsetsListener((view, insets) -> {
                Insets safe = insets.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return WindowInsets.CONSUMED;
            });
        }
    }
}
