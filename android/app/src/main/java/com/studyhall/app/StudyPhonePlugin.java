package com.studyhall.app;

import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;

/** The app's side of the phone extras: the quiz pack and widget, things shared to the app, and handing text to Claude. */
@CapacitorPlugin(name = "StudyPhone")
public class StudyPhonePlugin extends Plugin {
    private static final long MOST_BYTES = 60L * 1024 * 1024;
    private JSObject shared;
    private JSObject tapped;

    @Override
    public void load() {
        take(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent i) {
        super.handleOnNewIntent(i);
        take(i);
    }

    /** What opened the app: a tapped reminder or widget, or something shared to it. */
    private void take(Intent i) {
        if (i == null || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        String page = i.getStringExtra("sh_page");
        if (page != null) {
            tapped = new JSObject().put("page", page).put("ask", i.getStringExtra("sh_ask"));
            i.removeExtra("sh_page");
            notifyListeners("tapped", new JSObject());
            return;
        }
        String act = i.getAction();
        if (!Intent.ACTION_SEND.equals(act) && !Intent.ACTION_SEND_MULTIPLE.equals(act)) return;
        ArrayList<Uri> uris = new ArrayList<>();
        ClipData clip = i.getClipData();
        for (int k = 0; clip != null && k < Math.min(20, clip.getItemCount()); k++) if (clip.getItemAt(k).getUri() != null) uris.add(clip.getItemAt(k).getUri());
        if (uris.isEmpty()) {
            Uri u = i.getParcelableExtra(Intent.EXTRA_STREAM);
            if (u != null) uris.add(u);
        }
        final String text = i.getStringExtra(Intent.EXTRA_TEXT);
        final String subject = i.getStringExtra(Intent.EXTRA_SUBJECT);
        i.setAction(Intent.ACTION_MAIN); // (once only: not again when the screen turns)
        new Thread(() -> {
            JSArray files = new JSArray();
            File dir = new File(getContext().getCacheDir(), "shared");
            File[] old = dir.listFiles();
            if (old != null) for (File f : old) f.delete();
            dir.mkdirs();
            for (int k = 0; k < uris.size(); k++) {
                // (only what another app handed over, never one of our own files)
                if (!"content".equals(uris.get(k).getScheme()) || String.valueOf(uris.get(k).getAuthority()).startsWith(getContext().getPackageName())) continue;
                try {
                    files.put(copy(uris.get(k), dir, k));
                } catch (Exception e) {
                    files.put(new JSObject().put("error", e.getMessage() == null ? "Couldn't read that file." : e.getMessage()));
                }
            }
            shared = new JSObject().put("text", text == null ? "" : text.substring(0, Math.min(text.length(), 200_000))).put("subject", subject == null ? "" : subject).put("files", files);
            notifyListeners("shared", new JSObject());
        }).start();
    }

    private JSObject copy(Uri u, File dir, int k) throws Exception {
        String name = "file";
        try (Cursor c = getContext().getContentResolver().query(u, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst() && c.getString(0) != null) name = c.getString(0);
        } catch (Exception ignored) {}
        name = name.replaceAll("[\\\\/:*?\"<>|\\x00-\\x1f]", "_");
        if (name.length() > 120) name = name.substring(name.length() - 120);
        String type = getContext().getContentResolver().getType(u);
        File out = new File(dir, k + ".bin");
        long n = 0;
        try (InputStream in = getContext().getContentResolver().openInputStream(u); OutputStream to = new FileOutputStream(out)) {
            byte[] buf = new byte[65536];
            for (int r; in != null && (r = in.read(buf)) > 0; ) {
                n += r;
                if (n > MOST_BYTES) throw new Exception(name + " is over 60 MB.");
                to.write(buf, 0, r);
            }
        }
        return new JSObject().put("name", name).put("type", type == null ? "" : type).put("uri", Uri.fromFile(out).toString()).put("size", n);
    }

    @PluginMethod
    public void takeShared(PluginCall call) {
        call.resolve(new JSObject().put("shared", shared == null ? JSObject.NULL : shared));
        shared = null;
    }

    @PluginMethod
    public void takeTapped(PluginCall call) {
        call.resolve(new JSObject().put("tapped", tapped == null ? JSObject.NULL : tapped));
        tapped = null;
    }

    @PluginMethod
    public void setPack(PluginCall call) {
        StudyPack.prefs(getContext()).edit().putString("pack", call.getString("json", "{}")).commit();
        StudyPack.schedule(getContext());
        StudyWidget.refresh(getContext());
        call.resolve();
    }

    /** Answers given in a notification or on the widget since last time. */
    @PluginMethod
    public void takeAnswers(PluginCall call) {
        call.resolve(new JSObject().put("json", StudyPack.takeAnswers(getContext())));
    }

    /** Shows reminder 0 of the pack in a few seconds, to see how it looks. */
    @PluginMethod
    public void test(PluginCall call) {
        new android.os.Handler(getContext().getMainLooper()).postDelayed(() -> StudyPack.show(getContext(), 0, StudyPack.nudges(getContext()).optJSONObject(0), 0, 0, ""), 8000);
        call.resolve();
    }

    /** The question and its page, in the normal Claude app (or its website when the app isn't installed). */
    @PluginMethod
    public void askClaude(PluginCall call) {
        String text = call.getString("text", "");
        Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text).setPackage("com.anthropic.claude").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(i);
            call.resolve(new JSObject().put("how", "app"));
        } catch (ActivityNotFoundException e) {
            try {
                getContext().startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://claude.ai/new?q=" + Uri.encode(text.substring(0, Math.min(text.length(), 3000))))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                call.resolve(new JSObject().put("how", "web"));
            } catch (ActivityNotFoundException e2) {
                call.reject("There's no browser to open Claude in.");
            }
        }
    }

    /** Sends one of the app's own files to another app (a Maker page to a friend). */
    @PluginMethod
    public void shareFile(PluginCall call) {
        try {
            File dir = new File(getContext().getCacheDir(), "out");
            dir.mkdirs();
            File f = new File(dir, call.getString("name", "page.html").replaceAll("[\\\\/:*?\"<>|]", "_"));
            try (OutputStream o = new FileOutputStream(f)) {
                o.write(call.getString("text", "").getBytes("UTF-8"));
            }
            Uri u = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
            Intent i = new Intent(Intent.ACTION_SEND).setType("text/html").putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            i.setClipData(ClipData.newRawUri("", u));
            getContext().startActivity(Intent.createChooser(i, null).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }
}
