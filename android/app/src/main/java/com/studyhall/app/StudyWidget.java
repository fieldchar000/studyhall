package com.studyhall.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.text.format.DateFormat;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.Date;

/** The home-screen widget: your next class, what's due, and one question to answer on the spot. */
public class StudyWidget extends AppWidgetProvider {
    private static final int[] OPTIONS = { R.id.opt_a, R.id.opt_b, R.id.opt_c };

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) draw(c, m, id);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) {
        draw(c, m, id);
    }

    static void refresh(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (int id : m.getAppWidgetIds(new ComponentName(c, StudyWidget.class))) draw(c, m, id);
    }

    private static JSONArray part(Context c, String key) {
        JSONObject w = StudyPack.read(c).optJSONObject("widget");
        JSONArray a = w == null ? null : w.optJSONArray(key);
        return a == null ? new JSONArray() : a;
    }

    static void answer(Context c, int x) {
        JSONArray qs = part(c, "qs");
        int at = StudyPack.prefs(c).getInt("widget_at", 0);
        if (qs.length() == 0 || StudyPack.prefs(c).getInt("widget_said", -1) >= 0) return;
        JSONObject q = qs.optJSONObject(at % qs.length());
        StudyPack.record(c, q.optString("id"), x == q.optInt("a"));
        StudyPack.prefs(c).edit().putInt("widget_said", x).commit();
        refresh(c);
    }

    static void next(Context c) {
        StudyPack.prefs(c).edit().putInt("widget_at", StudyPack.prefs(c).getInt("widget_at", 0) + 1).putInt("widget_said", -1).commit();
        refresh(c);
    }

    private static String day(long t) {
        Calendar a = Calendar.getInstance();
        Calendar b = Calendar.getInstance();
        b.setTimeInMillis(t);
        a.set(Calendar.HOUR_OF_DAY, 0);
        a.set(Calendar.MINUTE, 0);
        a.set(Calendar.SECOND, 0);
        a.set(Calendar.MILLISECOND, 0);
        long days = (t - a.getTimeInMillis()) / 86_400_000L;
        return days <= 0 ? "today" : days == 1 ? "tomorrow" : DateFormat.format("EEE", b).toString();
    }

    private static void draw(Context c, AppWidgetManager m, int id) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.study_widget);
        long now = System.currentTimeMillis();
        // Your next class (or the one you're in).
        String line = "No classes coming up";
        JSONArray cs = part(c, "classes");
        for (int i = 0; i < cs.length(); i++) {
            JSONObject k = cs.optJSONObject(i);
            if (k.optLong("end") <= now) continue;
            String time = DateFormat.getTimeFormat(c).format(new Date(k.optLong("start")));
            String when = k.optLong("start") <= now ? "Now" : day(k.optLong("start")).equals("today") ? time : day(k.optLong("start")) + " " + time;
            line = when.substring(0, 1).toUpperCase() + when.substring(1) + "  " + k.optString("name") + (k.optString("room").isEmpty() ? "" : ", " + k.optString("room"));
            break;
        }
        v.setTextViewText(R.id.next_class, line);
        StringBuilder due = new StringBuilder();
        JSONArray ds = part(c, "due");
        int shown = 0;
        for (int i = 0; i < ds.length() && shown < 2; i++) {
            JSONObject d = ds.optJSONObject(i);
            if (d.optLong("at") < now) continue;
            due.append(shown > 0 ? "\n" : "").append("Due ").append(day(d.optLong("at"))).append("  ").append(d.optString("name"));
            shown++;
        }
        v.setTextViewText(R.id.due, due);
        v.setViewVisibility(R.id.due, shown > 0 ? View.VISIBLE : View.GONE);
        v.setOnClickPendingIntent(R.id.top, StudyPack.open(c, 9001, "timetable", null));

        // One question, when there's room for it.
        JSONArray qs = part(c, "qs");
        int tall = m.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 300);
        boolean ask = qs.length() > 0 && tall >= 190;
        v.setViewVisibility(R.id.quiz, ask ? View.VISIBLE : View.GONE);
        if (ask) {
            JSONObject q = qs.optJSONObject(StudyPack.prefs(c).getInt("widget_at", 0) % qs.length());
            int said = StudyPack.prefs(c).getInt("widget_said", -1);
            int right = q.optInt("a");
            v.setTextViewText(R.id.question, q.optString("q"));
            JSONArray o = q.optJSONArray("o");
            for (int x = 0; x < 3; x++) {
                v.setTextViewText(OPTIONS[x], StudyPack.LETTERS[x] + "  " + (o == null ? "" : o.optString(x)));
                v.setInt(OPTIONS[x], "setBackgroundResource", said < 0 ? R.drawable.widget_option : x == right ? R.drawable.widget_right : x == said ? R.drawable.widget_wrong : R.drawable.widget_option);
                v.setOnClickPendingIntent(OPTIONS[x], PendingIntent.getBroadcast(c, 9100 + x, new Intent(c, StudyReceiver.class).setAction(said < 0 ? StudyPack.WIDGET_ANSWER : StudyPack.WIDGET_NEXT).putExtra("x", x), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
            }
            v.setViewVisibility(R.id.next, said < 0 ? View.GONE : View.VISIBLE);
            v.setTextViewText(R.id.next, said == right ? "Right. Next question" : "Next question");
            v.setOnClickPendingIntent(R.id.next, PendingIntent.getBroadcast(c, 9110, new Intent(c, StudyReceiver.class).setAction(StudyPack.WIDGET_NEXT), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        }
        m.updateAppWidget(id, v);
    }
}
