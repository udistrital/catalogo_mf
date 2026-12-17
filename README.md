# Asistente Catálogo OATI — microcliente Single-SPA

Este proyecto monta **solo el chatbot** bajo `catalogo_root`. El root sirve `http://localhost:4200/`: muestra el header, las 25 tarjetas públicas y el footer; en `/chat` monta este microcliente a ancho completo entre ellos. El botón **Iniciar sesión** está en el header del root. No abrir `:4201` como página: solo sirve `main.js` y las traducciones.

## Ejecutar (Node 20)

En una terminal para cada proyecto:

```bash
source "$HOME/.nvm/nvm.sh"
nvm use 20
cd /ruta/a/catalogo_mf && npm ci && npm start       # bundle en :4201
cd /ruta/a/catalogo_root && npm ci && npm start  # aplicación en :4200
```

Pruebas: `npm test -- --watch=false --browsers=ChromeHeadless`; builds `npm run build:local`, `build:test`, `build:prod` (bundle SystemJS en `dist/single-spa/main.js`). El E2E integrado se ejecuta desde el root con ambos servidores activos.

## Login y API

El root entrega por props su entorno TypeScript (`TOKEN`, `CHAT_API_BASE_URL`) y la URL base de los assets del microcliente. El microcliente mantiene sus entornos originales como referencia para compilación; **el root prevalece en ejecución**. Los Client IDs y redirect URIs existentes no se cambian automáticamente entre proyectos. El redirect local efectivo es `http://localhost:4200/`.

Al pulsar el botón del header se abre `/chat` y se solicita WSO2 OIDC con `RESPONSE_TYPE='id_token token'`, como en Polux. El callback vuelve a `/` con el fragmento OAuth, que el microcliente elimina inmediatamente, valida (`state`, `nonce`, firma, expiración) y lleva a `/chat` después de autenticarse. El estado interno de la librería OIDC se guarda en **`sessionStorage`** bajo `catalogo_chat_oidc:` para conservar la sesión al recargar esa pestaña; se migra y retira cualquier copia antigua de `localStorage`. Después de validar el callback, `localStorage` contiene solo las claves de sesión compatibles `access_token`, `expires_at`, `expires_in`, `id_token` y `state` y los datos propios del catálogo; `expires_in` se actualiza en cada recarga. Las cinco claves se borran al cerrar sesión o expirar. Una pestaña nueva deberá iniciar sesión de nuevo si no dispone del estado OIDC de la pestaña anterior. No leer las cinco claves como prueba de autenticación: la validación sigue siendo responsabilidad de OIDC. Las claves globales pueden colisionar con otras apps del mismo origen; los tokens quedan accesibles al JavaScript del origen. El chat impide enviar preguntas sin sesión validada. Este flujo implícito no tiene las garantías de Code + PKCE. No poner secretos en el navegador.

`CHAT_API_BASE_URL` es una base y el servicio añade `/api/v1/catalogo/chat`. El interceptor solo adjunta Bearer a ese endpoint exacto. En desarrollo, el root proporciona el endpoint `localhost:4200/api/v1/catalogo/chat` y su servidor reenvía la petición al backend local configurado en el entorno **del root**; así no se depende del CORS del backend local. Reiniciar el root para cargar cambios de `webpack.config.js`. Este proxy no existe en los builds estáticos ni demuestra autorización por WSO2 APIM: faltan URL base oficial por entorno y validación real de CORS, scopes y suscripción. Los tests de callback usan un JWT **ficticio firmado**; no se prueban ni reutilizan credenciales o tokens reales. El catálogo sigue público.

## Conversación en esta pestaña

La vista `/chat` pertenece al root y su microcliente puede remontarse con Single-SPA o al pulsar F5. Los mensajes antes vivían solo en memoria y cada autenticación invocaba `startSession(true)`, que cambiaba el `session_id`. Ahora se guarda **solo la conversación actual** en `sessionStorage` (`catalogo_chat_conversation:v1`): versión, huella SHA-256 de `iss`/`sub`/cliente/redirect del **ID token ya validado por OIDC**, fecha de actualización, UUID v4, mensajes y fuentes HTTPS permitidas. No se guarda el token ni datos de identidad en el historial. Se restauran al recargar la misma pestaña si la identidad coincide; F5 no reenvía preguntas. Si falta identidad verificable, el chat funciona pero no restaura historial. TTL de 8 horas, máximo 80 mensajes y 256 KiB; datos corruptos, otra cuenta, expiración o almacenamiento lleno se descartan sin impedir el chat. Logout y expiración limpian mensajes; «Nueva conversación» pide confirmación, descarta la conversación anterior y crea un UUID nuevo. Una pestaña nueva o dispositivo distinto no recupera el historial: el backend no ofrece un endpoint de historial autorizado por identidad.
