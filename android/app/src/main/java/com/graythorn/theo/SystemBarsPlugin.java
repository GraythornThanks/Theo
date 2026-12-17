package com.graythorn.theo;

import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.view.Window;
import androidx.core.graphics.ColorUtils;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "TheoSystemBars")
public class SystemBarsPlugin extends Plugin {
    @PluginMethod
    public void setBackground(PluginCall call) {
        String hex = call.getString("color", "");
        if (!hex.matches("#[0-9a-fA-F]{6}")) {
            call.reject("Expected an opaque RGB color");
            return;
        }
        int color = Color.parseColor(hex);
        getActivity().runOnUiThread(() -> {
            applyColor(getActivity().getWindow(), color);
            call.resolve();
        });
    }

    @SuppressWarnings("deprecation")
    private static void applyColor(Window window, int color) {
        // On edge-to-edge windows the system bars show the area outside the WebView.
        window.setBackgroundDrawable(new ColorDrawable(color));
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) {
            window.setStatusBarColor(color);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) window.setNavigationBarColor(color);
        }
        boolean light = ColorUtils.calculateLuminance(color) > 0.5;
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, window.getDecorView());
        controller.setAppearanceLightStatusBars(light);
        controller.setAppearanceLightNavigationBars(light);
    }
}
