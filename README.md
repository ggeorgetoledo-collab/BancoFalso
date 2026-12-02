# BancoEstafo

Banco ficticio para practicar educación financiera en clases: **todo el dinero es ficticio** y los comprobantes dicen "simulación".

- **Caja** (pantalla completa): terminal de pago genérico con teclado. 1 Venta, 2 Giro (con tarjeta o con código), 3 Consulta de saldo. Con tarjeta pide el PIN. Modo práctica: antes de terminar, el estudiante calcula el saldo que le queda.
- **Actividades de práctica** (opción 4 de la caja): el profesor arma (o pega desde Excel, Sheets o Word) una lista de compras, cada una con su precio y el saldo que tendrá el estudiante en ese momento. El estudiante las paga una tras otra (monto, tarjeta y PIN), calcula cuánto le queda o se da cuenta de que no le alcanza, y al final se guarda su resultado (correctas sin errores y errores). Usa un saldo de práctica: no cambia los saldos reales.
- **Mi cuenta**: cada estudiante ve su saldo y movimientos, transfiere y genera giros sin tarjeta. En el primer uso crea su clave de acceso (4 dígitos), el PIN de su tarjeta (4) y su clave de aprobación (6), que aprueba transferencias y giros; puede cambiarlas en Seguridad. Tres errores seguidos bloquean la cuenta.
- **Profesor** (con clave): agregar estudiantes (se puede pegar la lista del curso), abonar o descontar dinero, vincular tarjetas, desbloquear, restablecer claves y ver todos los movimientos.

Se pueden vincular tarjetas que ya existen (Bip!, TNE, credenciales): solo se lee el número del chip, nunca datos de cuentas reales. Las tarjetas bancarias que cambian su número en cada toque igual sirven eligiendo al titular. Los datos se guardan solo en el teléfono donde se usa la app.

**App Android (APK):** https://github.com/ggeorgetoledo-collab/BancoFalso/releases/download/apk/BancoEstafo.apk

**Versión web:** https://ggeorgetoledo-collab.github.io/BancoFalso/ (el NFC solo funciona en Chrome para Android).

El APK se compila solo con GitHub Actions (`.github/workflows/apk.yml`) usando Capacitor: `apk/preparar.sh` arma el proyecto Android desde `index.html`, con el lector NFC nativo (`apk/NfcLector.java`). `apk/iconos.py` genera los íconos de `apk/res`.

Profesor Gonzalo George Toledo
