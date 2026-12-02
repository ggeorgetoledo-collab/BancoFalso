#!/usr/bin/env bash
# Prepara el proyecto Android de BancoEstafo (Capacitor) a partir de index.html.
# Uso: bash apk/preparar.sh   (luego: cd android && ./gradlew assembleRelease ...)
set -euo pipefail
cd "$(dirname "$0")/.."

rm -rf www && mkdir -p www && cp index.html www/
[ -d android ] || npx cap add android

# Ícono y pantalla de carga
cp -r apk/res/. android/app/src/main/res/

# Permiso de NFC (no es obligatorio que el teléfono tenga NFC)
M=android/app/src/main/AndroidManifest.xml
add(){ grep -q "$1" "$M" || sed -i "s|<uses-permission android:name=\"android.permission.INTERNET\" />|&\\n    $2|" "$M"; }
add 'permission.NFC"' '<uses-permission android:name="android.permission.NFC" />'
add 'hardware.nfc"' '<uses-feature android:name="android.hardware.nfc" android:required="false" />'

# Plugin nativo NfcLector (modo lector de Android)
A=$(find android/app/src/main/java -name MainActivity.java)
cp apk/NfcLector.java "$(dirname "$A")/NfcLector.java"

# Se registra el plugin y la pantalla no se apaga mientras la app está abierta
cat > "$A" <<'JAVA'
package cl.bancoestafo.app;

import android.os.Bundle;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NfcLector.class);
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }
}
JAVA

# Número de versión (en GitHub Actions, el número de compilación)
N=${VERSION_CODE:-1}
sed -i -E "s/versionCode [0-9]+/versionCode $N/; s/versionName \"[^\"]*\"/versionName \"1.$N\"/" android/app/build.gradle

npx cap sync android
echo "Proyecto Android listo (versión 1.$N)"
