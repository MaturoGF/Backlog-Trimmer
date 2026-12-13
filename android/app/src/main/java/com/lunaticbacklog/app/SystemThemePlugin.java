package com.lunaticbacklog.app;

import android.content.Context;
import android.content.res.Configuration;
import android.content.res.Resources;
import android.os.Build;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "SystemTheme")
public class SystemThemePlugin extends Plugin {

    private String lastSignature = "";

    @PluginMethod
    public void getSystemTheme(PluginCall call) {
        JSObject snapshot = buildThemeSnapshot(getContext());
        lastSignature = snapshot.toString();
        call.resolve(snapshot);
    }

    @Override
    protected void handleOnConfigurationChanged(Configuration newConfig) {
        super.handleOnConfigurationChanged(newConfig);
        emitIfChanged();
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        emitIfChanged();
    }

    private void emitIfChanged() {
        Context ctx = getContext();
        if (ctx == null) return;
        JSObject snapshot = buildThemeSnapshot(ctx);
        String sig = snapshot.toString();
        if (!sig.equals(lastSignature)) {
            lastSignature = sig;
            notifyListeners("systemThemeChanged", snapshot);
        }
    }

    private JSObject buildThemeSnapshot(Context ctx) {
        JSObject result = new JSObject();
        boolean isDark = false;
        if (ctx != null && ctx.getResources() != null) {
            int nightMask = ctx.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
            isDark = nightMask == Configuration.UI_MODE_NIGHT_YES;
        }
        result.put("isDark", isDark);
        result.put("sdkInt", Build.VERSION.SDK_INT);

        boolean monetSupported = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && ctx != null;
        result.put("monetSupported", monetSupported);

        if (monetSupported) {
            JSObject palette = new JSObject();
            putHex(palette, "accentSeed", ctx, android.R.color.system_accent1_500);
            putHex(palette, "accent1_100", ctx, android.R.color.system_accent1_100);
            putHex(palette, "accent1_200", ctx, android.R.color.system_accent1_200);
            putHex(palette, "accent1_300", ctx, android.R.color.system_accent1_300);
            putHex(palette, "accent1_500", ctx, android.R.color.system_accent1_500);
            putHex(palette, "accent1_600", ctx, android.R.color.system_accent1_600);
            putHex(palette, "accent1_700", ctx, android.R.color.system_accent1_700);
            putHex(palette, "accent1_800", ctx, android.R.color.system_accent1_800);
            putHex(palette, "accent1_900", ctx, android.R.color.system_accent1_900);

            putHex(palette, "accent2_100", ctx, android.R.color.system_accent2_100);
            putHex(palette, "accent2_200", ctx, android.R.color.system_accent2_200);
            putHex(palette, "accent2_700", ctx, android.R.color.system_accent2_700);
            putHex(palette, "accent2_800", ctx, android.R.color.system_accent2_800);

            putHex(palette, "neutral1_10", ctx, android.R.color.system_neutral1_10);
            putHex(palette, "neutral1_50", ctx, android.R.color.system_neutral1_50);
            putHex(palette, "neutral1_100", ctx, android.R.color.system_neutral1_100);
            putHex(palette, "neutral1_200", ctx, android.R.color.system_neutral1_200);
            putHex(palette, "neutral1_700", ctx, android.R.color.system_neutral1_700);
            putHex(palette, "neutral1_800", ctx, android.R.color.system_neutral1_800);
            putHex(palette, "neutral1_900", ctx, android.R.color.system_neutral1_900);
            putHex(palette, "neutral1_1000", ctx, android.R.color.system_neutral1_1000);

            putHex(palette, "neutral2_100", ctx, android.R.color.system_neutral2_100);
            putHex(palette, "neutral2_200", ctx, android.R.color.system_neutral2_200);
            putHex(palette, "neutral2_700", ctx, android.R.color.system_neutral2_700);
            putHex(palette, "neutral2_800", ctx, android.R.color.system_neutral2_800);
            putHex(palette, "neutral2_900", ctx, android.R.color.system_neutral2_900);

            result.put("palette", palette);
        }

        return result;
    }

    private void putHex(JSObject target, String key, Context ctx, int colorResId) {
        try {
            int color = ContextCompat.getColor(ctx, colorResId);
            String hex = String.format("#%06X", (0xFFFFFF & color));
            target.put(key, hex);
        } catch (Resources.NotFoundException ignored) {
            // Skip unavailable vendor token
        }
    }
}
