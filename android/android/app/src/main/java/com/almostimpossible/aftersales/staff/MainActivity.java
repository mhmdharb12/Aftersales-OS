package com.almostimpossible.aftersales.staff;

import android.os.Bundle;
import android.view.WindowManager;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

/**
 * Phone app: a normal app. Capacitor's SystemBars plugin passes the status/navigation bar sizes to the
 * page as --safe-area-inset-* CSS variables, so the page keeps clear of them.
 * Tablet app (KIOSK): full screen with the bars hidden (swipe from the edge shows them briefly) and the
 * screen kept on, so the kiosk, queue display or desk screen stays up all day.
 * Both: sounds may play without a tap first; haptics come from the @capacitor/haptics plugin.
 */
public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppUpdaterPlugin.class); // one-tap updates (see AppUpdaterPlugin)
        super.onCreate(savedInstanceState);
        // Sounds (queue calls, tag scans, alerts) play without a tap first, also on the unattended queue display.
        if (getBridge() != null) getBridge().getWebView().getSettings().setMediaPlaybackRequiresUserGesture(false);
        if (BuildConfig.KIOSK) {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            hideSystemBars();
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus && BuildConfig.KIOSK) hideSystemBars();
    }

    private void hideSystemBars() {
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        c.hide(WindowInsetsCompat.Type.systemBars());
    }
}
