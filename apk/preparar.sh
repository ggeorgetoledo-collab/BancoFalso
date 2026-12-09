#!/usr/bin/env bash
# Prepara el proyecto Android de BancoEstafo (Capacitor) a partir de index.html.
# VARIANTE=completo (profesor, por defecto) | cuenta (estudiante: Mi cuenta) | caja (estudiante: terminal de pago)
# Uso: VARIANTE=caja bash apk/preparar.sh   (luego: cd android && ./gradlew assembleRelease ...)
set -euo pipefail
cd "$(dirname "$0")/.."

V=${VARIANTE:-completo}
case "$V" in
  completo) APPID=cl.bancoestafo.app;    NOMBRE="BancoEstafo";        RES=apk/res ;;
  cuenta)   APPID=cl.bancoestafo.cuenta; NOMBRE="BancoEstafo Cuenta"; RES=apk/res ;;
  caja)     APPID=cl.bancoestafo.caja;   NOMBRE="BancoEstafo Caja";   RES=apk/res-caja ;;
  *) echo "VARIANTE desconocida: $V"; exit 1 ;;
esac

# La app abre un cargador que descarga la última versión de index.html desde GitHub (se actualiza sola).
# app.html es la copia de respaldo que viene dentro del APK, por si nunca hubo internet.
rm -rf www android && mkdir -p www
sed "s/^const MODO = \"completo\";/const MODO = \"$V\";/" index.html > www/app.html
grep -q "const MODO = \"$V\";" www/app.html
sed "s/__MODO__/$V/" apk/cargador.html > www/index.html
grep -q "var MODO = \"$V\";" www/index.html

# Identidad de la app (cada variante se instala por separado)
node -e '
const fs = require("fs"), c = JSON.parse(fs.readFileSync("capacitor.config.json", "utf8"));
c.appId = process.argv[1]; c.appName = process.argv[2];
fs.writeFileSync("capacitor.config.json", JSON.stringify(c, null, 2) + "\n");' "$APPID" "$NOMBRE"
npx cap add android

# Ícono y pantalla de carga
cp -r "$RES"/. android/app/src/main/res/

# Permiso de NFC (no es obligatorio que el teléfono tenga NFC)
M=android/app/src/main/AndroidManifest.xml
add(){ grep -q "$1" "$M" || sed -i "s|<uses-permission android:name=\"android.permission.INTERNET\" />|&\\n    $2|" "$M"; }
add 'permission.NFC"' '<uses-permission android:name="android.permission.NFC" />'
add 'hardware.nfc"' '<uses-feature android:name="android.hardware.nfc" android:required="false" />'

# Plugin nativo NfcLector (modo lector de Android)
A=$(find android/app/src/main/java -name MainActivity.java)
sed "s/^package cl\.bancoestafo\.app;/package $APPID;/" apk/NfcLector.java > "$(dirname "$A")/NfcLector.java"

# Se registra el plugin y la pantalla no se apaga mientras la app está abierta
cat > "$A" <<JAVA
package $APPID;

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
echo "Proyecto Android listo: $NOMBRE ($APPID, versión 1.$N)"
