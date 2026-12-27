package com.graythorn.theo;

import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.ImageDecoder;
import android.net.Uri;
import android.os.Build;
import android.os.Process;
import android.util.Base64;
import androidx.core.content.IntentCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "NoteShare")
public class NoteSharePlugin extends Plugin {
    private static final int MAX_IMAGES = 6;
    private static final int MAX_EDGE = 1920;
    private final ExecutorService reader = Executors.newSingleThreadExecutor();

    @Override
    protected void handleOnNewIntent(Intent intent) {
        if (intent == null || (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        boolean multiple = Intent.ACTION_SEND_MULTIPLE.equals(intent.getAction());
        if (!multiple && !Intent.ACTION_SEND.equals(intent.getAction())) return;
        String type = intent.getType();
        if (type == null || !(type.startsWith("image/") || (!multiple && type.equals("text/plain")))) return;
        try {
            CharSequence extra = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
            String subject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
            String text = extra == null ? "" : extra.toString();
            if (subject != null && !subject.isEmpty() && !text.startsWith(subject)) {
                text = text.isEmpty() ? subject : subject + "\n" + text;
            }
            List<Uri> images = new ArrayList<>();
            if (type.startsWith("image/")) {
                if (multiple) {
                    List<Uri> uris = IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri.class);
                    if (uris != null) images.addAll(uris);
                } else {
                    Uri uri = IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri.class);
                    if (uri != null) images.add(uri);
                }
                ClipData clip = intent.getClipData();
                if (images.isEmpty() && clip != null) {
                    for (int i = 0; i < clip.getItemCount() && i <= MAX_IMAGES; i++) {
                        Uri uri = clip.getItemAt(i).getUri();
                        if (uri != null) images.add(uri);
                    }
                }
            }
            String message = text;
            reader.execute(() -> receive(message, images, type.startsWith("image/")));
        } catch (RuntimeException invalidExtras) {
            execute(() -> notifyListeners("share", new JSObject().put("error", "无法读取分享内容"), true));
        }
    }

    private void receive(String text, List<Uri> images, boolean expectingImage) {
        JSArray attachments = new JSArray();
        boolean skipped = images.size() > MAX_IMAGES || (expectingImage && images.isEmpty());
        for (int i = 0; i < Math.min(images.size(), MAX_IMAGES); i++) {
            try {
                attachments.put(readImage(images.get(i)));
            } catch (IOException | RuntimeException invalidImage) {
                skipped = true;
            }
        }
        JSObject data = new JSObject();
        data.put("images", attachments);
        int end = Math.min(text.length(), 50000);
        if (end > 0 && Character.isHighSurrogate(text.charAt(end - 1))) end--;
        data.put("text", text.substring(0, end));
        if (skipped) data.put("error", "部分图片未能读取，每次最多接收 6 张，每张不超过 12 MB");
        if (text.length() > 50000) data.put("error", "内容过长，仅保留前 50000 个字符");
        execute(() -> notifyListeners("share", data, true));
    }

    private String readImage(Uri uri) throws IOException {
        Context context = getContext();
        // Only consume explicit, temporary grants. Never forward a provider URI to the WebView.
        if (uri == null || !"content".equals(uri.getScheme()) || uri.getAuthority() == null
            || uri.getUserInfo() != null || uri.getAuthority().equals(context.getPackageName() + ".fileprovider")
            || context.checkUriPermission(uri, Process.myPid(), Process.myUid(), Intent.FLAG_GRANT_READ_URI_PERMISSION)
                != PackageManager.PERMISSION_GRANTED) throw new IOException();
        byte[] raw;
        try (InputStream input = context.getContentResolver().openInputStream(uri)) {
            if (input == null) throw new IOException();
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            byte[] chunk = new byte[16384];
            int count;
            while ((count = input.read(chunk)) != -1) {
                if (bytes.size() + count > 12 * 1024 * 1024) throw new IOException();
                bytes.write(chunk, 0, count);
            }
            raw = bytes.toByteArray();
        }
        Bitmap image;
        if (Build.VERSION.SDK_INT >= 28) {
            image = ImageDecoder.decodeBitmap(ImageDecoder.createSource(ByteBuffer.wrap(raw)), (decoder, info, src) -> {
                decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                int edge = Math.max(info.getSize().getWidth(), info.getSize().getHeight());
                decoder.setTargetSampleSize(Math.max(1, (int) Math.ceil((double) edge / MAX_EDGE)));
            });
        } else {
            BitmapFactory.Options options = new BitmapFactory.Options();
            options.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(raw, 0, raw.length, options);
            int edge = Math.max(options.outWidth, options.outHeight);
            if (edge <= 0) throw new IOException();
            options.inSampleSize = 1;
            while (edge / options.inSampleSize > MAX_EDGE) options.inSampleSize *= 2;
            options.inJustDecodeBounds = false;
            image = BitmapFactory.decodeByteArray(raw, 0, raw.length, options);
        }
        if (image == null) throw new IOException();
        try {
            ByteArrayOutputStream jpeg = new ByteArrayOutputStream();
            for (int quality : new int[] { 84, 68, 50 }) {
                jpeg.reset();
                if (image.compress(Bitmap.CompressFormat.JPEG, quality, jpeg) && jpeg.size() <= 1024 * 1024) {
                    return "data:image/jpeg;base64," + Base64.encodeToString(jpeg.toByteArray(), Base64.NO_WRAP);
                }
            }
            throw new IOException();
        } finally {
            image.recycle();
        }
    }

    @Override
    protected void handleOnDestroy() {
        reader.shutdownNow();
    }
}
