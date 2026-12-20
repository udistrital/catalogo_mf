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

Pruebas: `npm test -- --watch=false --browsers=ChromeHeadless`; builds `npm run build:local`, `build:test`, `build:prod` (bundle SystemJS en `dist/main.js`, verificado automáticamente). El pipeline publica `dist/**/*` en `cliente-pruebas/catalogo/catalogo_mf/` (producción: `cliente-prod/catalogo/catalogo_mf/`), el mismo prefijo `catalogo/` usado por el root. La URL pública `https://pruebascatalogochatbot.portaloas.udistrital.edu.co/main.js` debe comenzar por `System.register(`, no por el bootstrap Angular standalone. Si el objeto en S3 ya cambió pero el dominio sigue sirviendo el anterior, verificar el origen/path de CloudFront e invalidar `/main.js`. Para compilar la aplicación independiente sin publicarla como microfrontend: `npm run build:standalone` (salida `standalone-dist/`). El E2E integrado se ejecuta desde el root con ambos servidores activos.

## Login y API

Como en Oikos, **solo el root** define `TOKEN`, el Client ID, el redirect y los controles visibles de iniciar/cerrar sesión. Los tres entornos del microcliente contienen `microcliente_url` (origen de los assets y traducciones) y `api_gestor_vectorial_conocimiento` (base del servicio de chat), no credenciales OAuth. En ejecución el root transmite `TOKEN` y la URL de assets mediante props; el microcliente utiliza `microcliente_url` si está configurada, o la URL de assets que suministra el root. El microcliente valida la sesión OIDC para proteger el chat y el interceptor, pero no muestra botones de login/logout propios. El build standalone sin root no habilita autenticación. El redirect local efectivo es `http://localhost:4200/`.

Al pulsar el botón del header se abre `/chat` y se solicita WSO2 OIDC con `RESPONSE_TYPE='id_token token'`, como en Polux. El callback vuelve a `/` con el fragmento OAuth, que el microcliente elimina inmediatamente, valida (`state`, `nonce`, firma, expiración) y lleva a `/chat` después de autenticarse. El estado interno de la librería OIDC se guarda en **`sessionStorage`** bajo `catalogo_chat_oidc:` para conservar la sesión al recargar esa pestaña; se migra y retira cualquier copia antigua de `localStorage`. Después de validar el callback, `localStorage` contiene solo las claves de sesión compatibles `access_token`, `expires_at`, `expires_in`, `id_token` y `state` y los datos propios del catálogo; `expires_in` se actualiza en cada recarga. Las cinco claves se borran al cerrar sesión o expirar. Una pestaña nueva deberá iniciar sesión de nuevo si no dispone del estado OIDC de la pestaña anterior. No leer las cinco claves como prueba de autenticación: la validación sigue siendo responsabilidad de OIDC. Las claves globales pueden colisionar con otras apps del mismo origen; los tokens quedan accesibles al JavaScript del origen. El chat impide enviar preguntas sin sesión validada. Este flujo implícito no tiene las garantías de Code + PKCE. No poner secretos en el navegador.

`api_gestor_vectorial_conocimiento` del **microcliente** es una base y el servicio añade `/api/v1/catalogo/chat`. El interceptor solo adjunta Bearer a ese endpoint exacto. En desarrollo, el microcliente utiliza `localhost:4200/api/v1/catalogo/chat` y el root lo reenvía al backend configurado en el entorno local **del root**; así no se depende del CORS del backend local. Reiniciar el root para cargar cambios de `webpack.config.js`. En pruebas la URL actual del microcliente es HTTP: el navegador la bloqueará desde HTTPS; es necesario sustituirla por una URL HTTPS aprobada y configurar CORS, scopes y suscripción en WSO2 APIM. Los tests de callback usan un JWT **ficticio firmado**; no se prueban ni reutilizan credenciales o tokens reales. El catálogo sigue público.
