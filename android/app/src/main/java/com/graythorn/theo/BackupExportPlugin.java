package com.graythorn.theo;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "BackupExport")
public class BackupExportPlugin extends Plugin {
    // Capacitor would otherwise serialize the entire private backup into the
    // activity state, which can exceed Android's binder transaction limit.
    @Override
    protected Bundle saveInstanceState() {
        return null;
    }

    @PluginMethod
    public void save(PluginCall call) {
        String filename = call.getString("filename");
        if (filename == null || call.getString("content") == null) {
            call.reject("缺少导出内容");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(filename.endsWith(".json") ? "application/json" : "text/markdown")
            .putExtra(Intent.EXTRA_TITLE, filename);
        try {
            startActivityForResult(call, intent, "onDestination");
        } catch (RuntimeException e) {
            call.reject("无法打开系统文件选择器", e);
        }
    }

    @ActivityCallback
    private void onDestination(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() == Activity.RESULT_CANCELED) {
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        Uri uri = result.getData() == null ? null : result.getData().getData();
        if (result.getResultCode() != Activity.RESULT_OK || uri == null || !"content".equals(uri.getScheme())) {
            call.reject("没有可写入的保存位置");
            return;
        }
        bridge.execute(() -> {
            try (OutputStream output = getContext().getContentResolver().openOutputStream(uri, "wt")) {
                if (output == null) throw new IOException("No output stream");
                output.write(call.getString("content").getBytes(StandardCharsets.UTF_8));
            } catch (IOException | RuntimeException e) {
                call.reject("未能写入文件，请检查保存位置和剩余空间", e);
                return;
            }
            call.resolve(new JSObject().put("saved", true));
        });
    }
}
