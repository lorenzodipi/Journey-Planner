package it.lorenzodipi.journeyplanner;

import android.graphics.Color;
import android.view.View;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Sfondo sotto la pagina per la mappa nativa (plugin @capacitor/google-maps).
 * Su Android la mappa nativa sta dietro la WebView: con una mappa aperta la pagina diventa trasparente (src/lib/bucoMappa.ts)
 * e qui si colora la vista che sta sotto con lo sfondo dell'app, così fuori dalla mappa non cambia niente.
 */
@CapacitorPlugin(name = "SfondoMappa")
public class SfondoMappa extends Plugin {

    @PluginMethod
    public void colore(PluginCall call) {
        String colore = call.getString("colore", "");
        int c;
        try {
            c = Color.parseColor(colore);
        } catch (IllegalArgumentException e) {
            call.reject("Colore non valido");
            return;
        }
        getActivity().runOnUiThread(() -> {
            View sotto = (View) getBridge().getWebView().getParent();
            if (sotto != null) sotto.setBackgroundColor(c);
            call.resolve();
        });
    }
}
