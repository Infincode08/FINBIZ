package com.infincode.manager;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import androidx.core.content.FileProvider;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;

/** Opens WhatsApp straight on one customer's chat with a file attached; the shopkeeper only taps send. */
@CapacitorPlugin(name = "WaShare")
public class WaSharePlugin extends Plugin {
    @PluginMethod
    public void send(PluginCall call) {
        String path = call.getString("path"), phone = call.getString("phone", ""), text = call.getString("text", "");
        if (path == null) { call.reject("No file"); return; }
        File f = new File(Uri.parse(path).getPath());
        Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
        String digits = phone.replaceAll("\\D", "");
        if (digits.length() == 10) digits = "91" + digits;
        for (String pkg : new String[] { "com.whatsapp", "com.whatsapp.w4b" }) {
            Intent i = new Intent(Intent.ACTION_SEND).setType("application/pdf").setPackage(pkg)
                .putExtra(Intent.EXTRA_STREAM, uri).putExtra(Intent.EXTRA_TEXT, text)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            if (!digits.isEmpty()) i.putExtra("jid", digits + "@s.whatsapp.net"); // WhatsApp's own extra for "send to this number"
            try { getContext().startActivity(i); call.resolve(); return; } catch (ActivityNotFoundException ignored) {}
        }
        call.reject("WhatsApp is not installed", "NO_WHATSAPP");
    }
}
