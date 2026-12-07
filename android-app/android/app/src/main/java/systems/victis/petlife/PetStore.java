package systems.victis.petlife;

import android.app.AlarmManager;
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
 * Keeps the reminders the page asked for, in this app's private storage on the phone, and posts
 * each one when its time comes. Only one alarm is set at a time: for the next reminder. When it
 * goes off, the due reminders are posted and the alarm moves on to the next one. After a restart,
 * ReminderReceiver sets it again.
 *
 * No exact-alarm permission is used: Android may post a reminder a few minutes late to save
 * battery, which is fine for "time to feed Biscuit" or "rabies shot due next week".
 */
final class PetStore {

    static final int MAX = 120;
    static final String PREFS = "pet_phone";
    static final String KEY_REMINDERS = "reminders";
    static final String CHANNEL = "reminders";
    static final String EXTRA_ACTION = "systems.victis.petlife.ACTION";
    static final String ACTION_ALARM = "systems.victis.petlife.REMINDER";

    // A reminder that was missed while the phone was off is still posted if it's under 6 hours old.
    private static final long STALE_MS = 6L * 60L * 60L * 1000L;

    private PetStore() {}

    static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static JSONArray reminders(Context c) {
        try {
            return new JSONArray(prefs(c).getString(KEY_REMINDERS, "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    static synchronized void save(Context c, JSONArray reminders) {
        prefs(c).edit().putString(KEY_REMINDERS, reminders.toString()).apply();
        scheduleNext(c, reminders);
    }

    /** Posts every reminder that is due, keeps the rest, and sets the alarm for the next one. */
    static synchronized void fireDue(Context c) {
        long now = System.currentTimeMillis();
        JSONArray all = reminders(c);
        JSONArray keep = new JSONArray();
        for (int i = 0; i < all.length(); i++) {
            JSONObject r = all.optJSONObject(i);
            if (r == null) continue;
            long at = r.optLong("at", 0);
            if (at <= now + 30000L) {
                if (now - at < STALE_MS) post(c, r);
            } else {
                keep.put(r);
            }
        }
        prefs(c).edit().putString(KEY_REMINDERS, keep.toString()).apply();
        scheduleNext(c, keep);
    }

    private static PendingIntent alarmIntent(Context c) {
        Intent i = new Intent(c, ReminderReceiver.class).setAction(ACTION_ALARM);
        return PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void scheduleNext(Context c, JSONArray list) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pi = alarmIntent(c);
        long next = Long.MAX_VALUE;
        for (int i = 0; i < list.length(); i++) {
            JSONObject r = list.optJSONObject(i);
            if (r != null) next = Math.min(next, r.optLong("at", Long.MAX_VALUE));
        }
        if (next == Long.MAX_VALUE) {
            am.cancel(pi);
            return;
        }
        next = Math.max(next, System.currentTimeMillis() + 1000L);
        if (Build.VERSION.SDK_INT >= 23) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, pi);
        } else {
            am.set(AlarmManager.RTC_WAKEUP, next, pi);
        }
    }

    static void ensureChannel(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || nm.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, c.getString(R.string.reminders_channel), NotificationManager.IMPORTANCE_DEFAULT);
        ch.setDescription(c.getString(R.string.reminders_channel_about));
        ch.setLockscreenVisibility(NotificationCompat.VISIBILITY_PRIVATE);
        nm.createNotificationChannel(ch);
    }

    /** Opens the app; the page then reads the action with takeAction. */
    static PendingIntent openApp(Context c, String action, int code) {
        Intent i = new Intent(c, MainActivity.class)
            .setAction(Intent.ACTION_MAIN)
            .addCategory(Intent.CATEGORY_LAUNCHER)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (action != null) i.putExtra(EXTRA_ACTION, action);
        return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void post(Context c, JSONObject r) {
        if (!NotificationManagerCompat.from(c).areNotificationsEnabled()) return;
        ensureChannel(c);
        String id = r.optString("id", "");
        int code = id.hashCode();
        String title = r.optString("title", c.getString(R.string.app_name));
        String text = r.optString("text", "");
        // On a locked screen only "Pet Life · Pet care reminder" shows, never medicine names.
        NotificationCompat.Builder pub = new NotificationCompat.Builder(c, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_pet)
            .setContentTitle(c.getString(R.string.app_name))
            .setContentText(c.getString(R.string.reminder_public));
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_pet)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
            .setColor(c.getResources().getColor(R.color.colorPrimary))
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(pub.build())
            .setAutoCancel(true)
            .setContentIntent(openApp(c, r.optString("action", "today"), code));
        try {
            NotificationManagerCompat.from(c).notify(code, b.build());
        } catch (SecurityException e) {
            // Notifications were switched off for the app; nothing to post.
        }
    }
}
