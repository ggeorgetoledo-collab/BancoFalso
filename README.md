# BancoEstafo

Banco ficticio para practicar educación financiera en clases: **todo el dinero es ficticio** y los comprobantes dicen "simulación". Cada estudiante usa la app en su propio teléfono; las cuentas y movimientos se guardan en una **planilla de Google Drive** del profesor, y un script de Google Apps Script vinculado a esa planilla aplica las reglas.

- **Mi cuenta**: saldo y movimientos, **cobrar** con un código de 6 dígitos (para el negocio de cada estudiante), **pagar con código**, **transferir** y **giro sin tarjeta**. Cada operación se aprueba con la clave de aprobación de 6 dígitos.
- **Caja** (pantalla completa): el teléfono de quien vende funciona como terminal (1 Venta, 2 Giro, 3 Consulta de saldo). El comprador acerca su tarjeta vinculada o se le busca por nombre, y escribe su PIN. Los giros solo se entregan en la caja de un profesor. Modo práctica con la tecla `*`.
- **Actividades de práctica** (opción 4 de la caja): un profesor arma (o pega desde Excel, Sheets o Word) una lista de compras con precio y el saldo que tendrá el estudiante en cada una. El estudiante las paga una tras otra (monto, tarjeta y PIN), calcula cuánto le queda o se da cuenta de que no le alcanza, y su resultado queda en la hoja Resultados. Usan saldo de práctica: no cambian los saldos reales.
- **Crédito en cuotas**: el profesor fija la tasa de interés mensual, los planes de cuotas, el cupo por estudiante y si 1 cuota va sin interés. En la caja se elige crédito y cuotas (cuota fija, sistema francés) y se muestran valor cuota, costo total, intereses y CAE aproximada. En Mi cuenta › Crédito el estudiante ve su deuda, paga cuotas o paga todo, y usa un simulador. El profesor cobra la cuota del mes a todos; si no alcanza el saldo, la cuota queda atrasada. Los créditos quedan en la hoja Creditos.
- **Profesor**: abrir la cuenta de cualquier estudiante sin cerrar la propia (las operaciones se aprueban con la clave del profesor), agregar estudiantes por curso (pegando la lista), entregar códigos de activación o activar la cuenta él mismo creando sus claves, **abonar o descontar dinero** (solo profesores y administrador pueden hacerlo), desbloquear cuentas, cambiar las claves de un estudiante, dar un código nuevo (teléfono nuevo o claves olvidadas) y vincular tarjetas. El **administrador** además agrega profesores.

**Versión web (iPhone y computador)**: con GitHub Pages activado (Settings › Pages › Deploy from a branch › main / root) la app queda en `https://ggeorgetoledo-collab.github.io/BancoFalso/` (profesor), `?modo=cuenta` (Mi cuenta) y `?modo=caja` (terminal de pago). En iPhone se abre en Safari y se agrega con Compartir › Agregar a inicio. Safari no lee NFC: en la caja el comprador se busca por nombre.

**Actualización automática**: las apps se instalan una sola vez. Al abrirse descargan la última versión de `index.html` desde este repositorio (GitHub demora hasta 5 minutos en mostrar un cambio), y si no hay internet usan la última versión descargada. El servidor también se actualiza solo con el cargador de Apps Script. Solo hay que reinstalar el APK si cambia la parte nativa (lector NFC).

Seguridad: las claves (acceso de 4 dígitos, PIN de tarjeta de 4 y aprobación de 6) se guardan con hash en la planilla y se revisan en el servidor; tres errores seguidos bloquean la cuenta; cada teléfono queda vinculado a una sola cuenta con una llave propia; si la app pasa más de 5 minutos en segundo plano vuelve a pedir la clave. Se pueden vincular tarjetas existentes (Bip!, TNE, credenciales): solo se lee el número del chip.

## Instalar la base de datos (una vez, desde un computador)

1. En Google Drive, crea una planilla nueva (por ejemplo "BancoEstafo - datos"). Conviene usar una cuenta personal de Gmail: algunas cuentas de colegio no permiten publicar aplicaciones web para "cualquier usuario".
2. En la planilla: **Extensiones › Apps Script**. Borra el código que aparece y pega todo el archivo [`apps-script/Cargador.gs`](apps-script/Cargador.gs). Guarda. El cargador lee el código del banco ([`apps-script/Codigo.gs`](apps-script/Codigo.gs)) desde este repositorio y guarda una copia de respaldo en la pestaña oculta "Servidor"; así, cada cambio en `Codigo.gs` se aplica solo en unos 10 minutos, sin volver a pegar nada.
3. Arriba, elige la función **configurar** y presiona **Ejecutar**. Acepta los permisos (Google avisará que la app no está verificada: *Configuración avanzada › Ir a…*). Se crean las hojas Usuarios, Movimientos y Codigos.
4. **Implementar › Nueva implementación**, tipo **Aplicación web**. *Ejecutar como:* Yo. *Quién tiene acceso:* Cualquier usuario. Implementar y copia la **URL de la aplicación web** (termina en `/exec`).
5. Abre la app, pega la URL en **Conectar** y crea el **administrador**. Luego, en **Profesor**, agrega a los estudiantes y entrega a cada uno su código de activación.

La versión anterior, que guarda todo en un solo teléfono sin internet, quedó en la rama `sin-conexion`.

Si cambias el cargador, usa **Implementar › Gestionar implementaciones › Editar › Nueva versión** para que la URL siga siendo la misma.

**Apps Android (APK):**
- Profesor (completa: Mi cuenta, Caja y Profesor): https://github.com/ggeorgetoledo-collab/BancoFalso/releases/download/apk/BancoEstafo.apk
- Estudiantes, Mi cuenta: https://github.com/ggeorgetoledo-collab/BancoFalso/releases/download/apk/BancoEstafo-Cuenta.apk
- Estudiantes, terminal de pago: https://github.com/ggeorgetoledo-collab/BancoFalso/releases/download/apk/BancoEstafo-Caja.apk

Las tres salen del mismo `index.html` (constante `MODO`, que `apk/preparar.sh` cambia según `VARIANTE`). El estudiante activa su cuenta en una app con su código de activación y vincula la otra con el mismo código y su clave de acceso.

**Versión web** (si GitHub Pages está activado): https://ggeorgetoledo-collab.github.io/BancoFalso/

El APK se compila solo con GitHub Actions (`.github/workflows/apk.yml`) usando Capacitor: `apk/preparar.sh` arma el proyecto Android desde `index.html`, con el lector NFC nativo (`apk/NfcLector.java`). `apk/iconos.py` genera los íconos de `apk/res`.

Profesor Gonzalo George Toledo
