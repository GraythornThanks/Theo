package com.graythorn.theo;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Intent;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.net.ConnectivityManager;
import android.os.Build;
import android.os.CancellationSignal;
import androidx.activity.result.ActivityResult;
import androidx.annotation.RequiresApi;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "OfflineUnlock")
public class OfflineUnlockPlugin extends Plugin {
    private static final String TITLE = "离线打开 Theo";
    private static final String SUBTITLE = "验证身份后查看这台设备上保存的内容";
    private CancellationSignal pending;

    @PluginMethod
    public void networkStatus(PluginCall call) {
        ConnectivityManager manager = getContext().getSystemService(ConnectivityManager.class);
        call.resolve(new JSObject().put("connected", manager != null && manager.getActiveNetwork() != null));
    }

    @PluginMethod
    public void authenticate(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (pending != null) {
                call.reject("请先完成当前验证");
                return;
            }
            try {
                KeyguardManager lock = getContext().getSystemService(KeyguardManager.class);
                if (lock == null || !lock.isDeviceSecure()) {
                    call.reject("请先在手机设置中启用安全锁屏，再离线解锁");
                    return;
                }
                pending = new CancellationSignal();
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    prompt(call);
                } else {
                    confirmCredential(call, lock);
                }
            } catch (RuntimeException ex) {
                pending = null;
                call.reject("无法启动系统验证，请检查手机锁屏设置");
            }
        });
    }

    @RequiresApi(Build.VERSION_CODES.R)
    private void prompt(PluginCall call) {
        CancellationSignal signal = pending;
        BiometricPrompt prompt = new BiometricPrompt.Builder(getContext())
            .setTitle(TITLE)
            .setSubtitle(SUBTITLE)
            .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG
                | BiometricManager.Authenticators.DEVICE_CREDENTIAL)
            .build();
        prompt.authenticate(signal, getActivity().getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
            @Override
            public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                if (pending == signal) finish(call, true);
            }

            @Override
            public void onAuthenticationError(int code, CharSequence message) {
                if (pending == signal) finish(call, false);
            }
        });
    }

    @SuppressWarnings("deprecation")
    private void confirmCredential(PluginCall call, KeyguardManager lock) {
        Intent intent = lock.createConfirmDeviceCredentialIntent(TITLE, SUBTITLE);
        if (intent == null) finish(call, false);
        else startActivityForResult(call, intent, "onCredential");
    }

    @ActivityCallback
    private void onCredential(PluginCall call, ActivityResult result) {
        if (call != null && pending != null) finish(call, result.getResultCode() == Activity.RESULT_OK);
    }

    private void finish(PluginCall call, boolean verified) {
        pending = null;
        call.resolve(new JSObject().put("verified", verified));
    }

    @Override
    protected void handleOnDestroy() {
        if (pending != null) pending.cancel();
        pending = null;
    }
}
