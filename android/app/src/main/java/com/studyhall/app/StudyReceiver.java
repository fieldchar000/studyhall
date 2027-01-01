package com.studyhall.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import org.json.JSONArray;
import org.json.JSONObject;

/** Reminders going off, answers tapped in a notification or on the widget, and putting it all back after a restart. */
public class StudyReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent in) {
        String what = String.valueOf(in.getAction());
        switch (what) {
            case StudyPack.NUDGE:
                StudyPack.show(c, in.getIntExtra("i", 0), StudyPack.nudges(c).optJSONObject(in.getIntExtra("i", -1)), 0, 0, "");
                break;
            case StudyPack.ANSWER: {
                int i = in.getIntExtra("i", -1);
                int k = in.getIntExtra("k", 0);
                JSONObject n;
                try {
                    n = new JSONObject(String.valueOf(in.getStringExtra("n")));
                } catch (Exception e) {
                    return;
                }
                JSONArray qs = n.optJSONArray("qs");
                JSONObject q = qs == null ? null : qs.optJSONObject(k);
                if (q == null) return;
                boolean right = in.getIntExtra("x", -1) == q.optInt("a");
                StudyPack.record(c, q.optString("id"), right);
                StudyPack.show(c, i, n, k + 1, in.getIntExtra("right", 0) + (right ? 1 : 0), StudyPack.verdict(q, right));
                break;
            }
            case StudyPack.WIDGET_ANSWER:
                StudyWidget.answer(c, in.getIntExtra("x", -1));
                break;
            case StudyPack.WIDGET_NEXT:
                StudyWidget.next(c);
                break;
            case Intent.ACTION_BOOT_COMPLETED:
            case Intent.ACTION_MY_PACKAGE_REPLACED:
                StudyPack.schedule(c);
                StudyWidget.refresh(c);
                break;
            default:
        }
    }
}
