package cl.bancoestafo.app;

import android.app.Activity;
import android.nfc.NfcAdapter;
import android.nfc.Tag;
import android.os.Bundle;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Lector NFC para la caja de BancoEstafo (simulador de pagos con dinero ficticio).
 * Usa el modo lector de Android: detecta cualquier tarjeta (Bip!, TNE, credenciales, bancarias)
 * y entrega solo el número del chip (UID). No lee datos de la tarjeta ni hace cobros.
 */
@CapacitorPlugin(name = "NfcLector")
public class NfcLector extends Plugin implements NfcAdapter.ReaderCallback {
    private boolean activo = false;

    private NfcAdapter adaptador() {
        return NfcAdapter.getDefaultAdapter(getContext());
    }

    @PluginMethod
    public void iniciar(PluginCall call) {
        NfcAdapter a = adaptador();
        JSObject r = new JSObject();
        if (a == null) { r.put("estado", "sin"); call.resolve(r); return; }
        if (!a.isEnabled()) { r.put("estado", "apagado"); call.resolve(r); return; }
        activo = true;
        activar();
        r.put("estado", "ok");
        call.resolve(r);
    }

    @PluginMethod
    public void detener(PluginCall call) {
        activo = false;
        desactivar();
        call.resolve();
    }

    private void activar() {
        final Activity act = getActivity();
        final NfcAdapter a = adaptador();
        if (act == null || a == null) return;
        final NfcLector yo = this;
        act.runOnUiThread(() -> {
            try {
                Bundle op = new Bundle();
                op.putInt(NfcAdapter.EXTRA_READER_PRESENCE_CHECK_DELAY, 250);
                a.enableReaderMode(act, yo,
                    NfcAdapter.FLAG_READER_NFC_A | NfcAdapter.FLAG_READER_NFC_B | NfcAdapter.FLAG_READER_NFC_F
                        | NfcAdapter.FLAG_READER_NFC_V | NfcAdapter.FLAG_READER_SKIP_NDEF_CHECK, op);
            } catch (Exception e) { }
        });
    }

    private void desactivar() {
        final Activity act = getActivity();
        final NfcAdapter a = adaptador();
        if (act == null || a == null) return;
        act.runOnUiThread(() -> {
            try { a.disableReaderMode(act); } catch (Exception e) { }
        });
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        if (activo) activar();
    }

    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        desactivar();
    }

    @Override
    public void onTagDiscovered(Tag tag) {
        byte[] id = tag.getId();
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < id.length; i++) {
            if (i > 0) sb.append(':');
            sb.append(String.format("%02x", id[i] & 0xFF));
        }
        // Un UID de 4 bytes que empieza en 0x08 es aleatorio (cambia en cada toque), típico de tarjetas bancarias
        boolean aleatorio = id.length == 4 && (id[0] & 0xFF) == 0x08;
        JSObject d = new JSObject();
        d.put("id", sb.toString());
        d.put("fijo", id.length > 0 && !aleatorio);
        notifyListeners("tag", d);
    }
}
