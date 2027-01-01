package com.studyhall.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * What the phone carries so quizzes work with the app closed and no internet: the next few days of reminders with
 * their questions, and what the home-screen widget shows. The app writes it (src/main/phonePack.ts) each time
 * something changes; answers given here wait in a list until the app next opens and files them in Active recall.
 */
final class StudyPack {
    static final String NUDGE = "com.studyhall.app.NUDGE";
    static final String ANSWER = "com.studyhall.app.ANSWER";
    static final String WIDGET_ANSWER = "com.studyhall.app.WIDGET_ANSWER";
    static final String WIDGET_NEXT = "com.studyhall.app.WIDGET_NEXT";
    private static final String CHANNEL = "quiz";
    private static final int MOST = 40;
    private static final int IDS = 7500; // (notification ids 7500–7539 are these)
    static final String[] LETTERS = { "A", "B", "C" };

    private StudyPack() {}

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("studypack", Context.MODE_PRIVATE);
    }

    static JSONObject read(Context c) {
        try {
            return new JSONObject(prefs(c).getString("pack", "{}"));
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    static JSONArray nudges(Context c) {
        JSONArray a = read(c).optJSONArray("nudges");
        return a == null ? new JSONArray() : a;
    }

    /** One alarm per reminder. Android gives or takes a few minutes, which is fine and needs no permission. */
    static void schedule(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        JSONArray ns = nudges(c);
        for (int i = 0; i < MOST; i++) {
            PendingIntent p = PendingIntent.getBroadcast(c, IDS + i, new Intent(c, StudyReceiver.class).setAction(NUDGE).putExtra("i", i), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            am.cancel(p);
            JSONObject n = ns.optJSONObject(i);
            long at = n == null ? 0 : n.optLong("at");
            if (at > System.currentTimeMillis()) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
        }
    }

    /** Kept until the app opens. */
    static synchronized void record(Context c, String id, boolean right) {
        try {
            JSONArray a = new JSONArray(prefs(c).getString("answers", "[]"));
            a.put(new JSONObject().put("id", id).put("right", right).put("at", System.currentTimeMillis()));
            prefs(c).edit().putString("answers", a.toString()).commit();
        } catch (Exception ignored) {}
    }

    static synchronized String takeAnswers(Context c) {
        String a = prefs(c).getString("answers", "[]");
        prefs(c).edit().remove("answers").commit();
        return a;
    }

    /** Opens the app, on a page, with a quiz to start if there is one. */
    static PendingIntent open(Context c, int code, String page, JSONObject ask) {
        Intent i = new Intent(c, MainActivity.class).setAction("com.studyhall.app.OPEN." + code).putExtra("sh_page", page).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (ask != null) i.putExtra("sh_ask", ask.toString());
        return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static String question(JSONObject q) {
        StringBuilder s = new StringBuilder(q.optString("q"));
        JSONArray o = q.optJSONArray("o");
        for (int k = 0; o != null && k < Math.min(3, o.length()); k++) s.append('\n').append(LETTERS[k]).append("  ").append(o.optString(k));
        return s.toString();
    }

    /**
     * Reminder i (n: its title and questions, carried along so a new pack can't change a quiz half-way) at its
     * question k. `before` says how the last one went ("" for the first). After the last question it turns into the score.
     */
    static void show(Context c, int i, JSONObject n, int k, int right, String before) {
        if (n == null) return;
        JSONArray qs = n.optJSONArray("qs");
        if (qs == null || qs.length() == 0) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Quick quizzes", NotificationManager.IMPORTANCE_HIGH));
        boolean done = k >= qs.length();
        String title = done ? right + " of " + qs.length() + (right == qs.length() ? ". Locked in." : ". The ones you missed come back soon.") : before.isEmpty() ? n.optString("title") : before;
        String body = done ? before : question(qs.optJSONObject(k));
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CHANNEL)
            .setSmallIcon(R.drawable.ic_study)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(Notification.CATEGORY_REMINDER)
            .setOnlyAlertOnce(true)
            .setAutoCancel(true)
            .setContentIntent(open(c, IDS + 100 + i, "recall", n.optJSONObject("ask")));
        if (done) b.setTimeoutAfter(60_000);
        else {
            JSONArray o = qs.optJSONObject(k).optJSONArray("o");
            for (int x = 0; o != null && x < Math.min(3, o.length()); x++) {
                Intent a = new Intent(c, StudyReceiver.class).setAction(ANSWER).putExtra("i", i).putExtra("n", n.toString()).putExtra("k", k).putExtra("x", x).putExtra("right", right);
                b.addAction(0, LETTERS[x], PendingIntent.getBroadcast(c, IDS + 1000 + i * 30 + k * 3 + x, a, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
            }
        }
        try {
            NotificationManagerCompat.from(c).notify(IDS + i, b.build());
        } catch (SecurityException ignored) {} // (notifications are turned off)
    }

    /** "Right." or the answer it should have been. */
    static String verdict(JSONObject q, boolean right) {
        int a = q.optInt("a");
        JSONArray o = q.optJSONArray("o");
        return right ? "Right." : "It was " + LETTERS[Math.min(2, Math.max(0, a))] + ": " + (o == null ? "" : o.optString(a));
    }
}
