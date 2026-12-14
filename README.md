# catalogo_mf

SPA pública del **Catálogo de Aplicativos** de OATI. Presenta los sistemas institucionales por categoría y no requiere autenticación para consultar el listado.

## Aplicación real

- Framework: Angular 19.2, TypeScript 5.7 y componentes standalone.
- Navegación: vista raíz `/`; `app.routes.ts` no define rutas adicionales.
- Desarrollo local: `http://localhost:4200/`.
- Pruebas: `https://pruebascatalogo.portaloas.udistrital.edu.co/`.
- Producción: `https://catalogo.portaloas.udistrital.edu.co`.
- CI: Node 20, según `.drone.yml`.

`https://pruebasverificacion.portaloas.udistrital.edu.co/#/login` pertenece a la aplicación de Verificación y no es una ruta de este repositorio.

## Asistente OATI

`src/app/components/catalogo-chat/` se monta dentro de `AppComponent`: el catálogo, sus tarjetas y enlaces siguen siendo públicos. El flujo OIDC se conserva, pero el login está deshabilitado en local y pruebas mediante `chatAuth.required: false`; producción conserva `true`.

- Anónimo: bienvenida y botón **Iniciar sesión institucional**; no existen compositor ni POST de chat.
- Autenticado: conversación, nueva sesión, logout, mensajes y fuentes autorizadas.
- 401: limpia el hilo y solicita autenticación nueva; 403: informa permiso insuficiente sin cerrar el catálogo.
- Historial y tokens en memoria. `sessionStorage` conserva solo estado, nonce y, para Code Flow, el verificador PKCE necesario para completar el redirect, además del UUID del hilo autenticado.
- No se usan `localStorage`, `client_secret` ni ID token para llamar al API. El modo local temporal usa implicit flow porque así está registrado el cliente de desarrollo de `verificacion_cliente`; pruebas y producción no lo habilitan.
- El interceptor compara origen y ruta exactos: nunca añade Bearer a tarjetas ni a otros endpoints.

Contrato del único endpoint de chat:

```http
POST /api/v1/catalogo/chat
Authorization: Bearer <access_token-del-usuario>
Content-Type: application/json

{
  "mensaje": "¿Para qué sirve Argo?",
  "session_id": "uuid-v4-generado-en-el-navegador"
}
```

El `session_id` identifica el hilo, no al usuario. Flask combina la identidad validada y ese UUID mediante HMAC antes de entregarlo a Flowise, por lo que dos usuarios que envíen el mismo UUID obtienen sesiones distintas.

## Flujos OIDC implementados

La configuración objetivo para pruebas y producción usa `angular-auth-oidc-client` con Authorization Code + PKCE S256:

```text
Catálogo público
  -> abre Asistente OATI
  -> WSO2 /oauth2/authorize (code, state, nonce, code_challenge S256)
  <- callback registrado con code y state
  -> WSO2 /oauth2/token (code + code_verifier, sin client_secret)
  <- access token en memoria
  -> WSO2 APIM: POST /api/v1/catalogo/chat + Bearer
  -> api.py:8081 -> Flowise autorizado -> RAG
```

El discovery verificado es:

```text
https://autenticacion.portaloas.udistrital.edu.co/oauth2/oidcdiscovery/.well-known/openid-configuration
```

Publica `authorization_code`, PKCE `S256`, token, JWKS y logout. El issuer anunciado es exactamente `https://autenticacion.portaloas.udistrital.edu.co/oauth2/token`; no debe sustituirse por otro valor supuesto.

`environment.ts`, utilizado por `npm start`, habilita temporalmente el cliente local documentado por `udistrital/verificacion_cliente`: `responseType: 'id_token token'`, redirect `http://localhost:4200/` y scopes `openid email role documento`. Los entornos de pruebas y producción conservan `clientId` vacío y `responseType: 'code'` hasta recibir un cliente propio PKCE.

`environment.ts` y `environment.development.ts` conservan esa configuración pero usan `chatAuth.required: false`: el compositor se muestra directamente y el interceptor no adjunta Bearer. Para reactivar el login basta cambiarlo a `true`; no se eliminó el flujo OIDC. Producción permanece en `true`.

Una recarga posterior al callback pierde los tokens en memoria y exige login nuevo. No hay renovación silenciosa. El implicit flow es una excepción local para demostración y no debe desplegarse.

## Referencia OIKOS observada

El ZIP `oikos_root_mf` y el repositorio público `udistrital/core_mf_cliente` cumplen funciones distintas:

```text
oikos_root_mf
  -> environment.TOKEN (authorize, Client ID, scope, callbacks)
  -> microfrontend-layout monta @udistrital/core-mf
  -> root config entrega environment al microfrontend

core_mf_cliente
  -> muestra login y procesa autenticación
  -> usa RESPONSE_TYPE="id_token token" (implicit flow)
  -> persiste tokens en localStorage y consulta autenticacion_mid
```

El ZIP de OIKOS no contiene el procesamiento detallado del login. El Client ID temporal no se tomó de OIKOS sino del entorno local público de `verificacion_cliente`, y solo está en `environment.ts`. El objetivo de despliegue sigue siendo reemplazar el flujo legado por Code + PKCE con un cliente propio.

## Registro requerido en WSO2 y APIM

Solicitar al administrador, sin inventar valores:

1. Cliente OAuth/OIDC **público SPA**, propio del catálogo, sin secreto y con `authorization_code` + PKCE S256 obligatorio; deshabilitar implicit flow.
2. Redirect URIs exactos: `http://localhost:4200/`, pruebas y producción; registrar también los post-logout redirects exactos.
3. CORS del token endpoint para los tres orígenes del catálogo.
4. Scope de APIM para `POST /api/v1/catalogo/chat`, roles/grupos autorizados, audience real y formato del access token.
5. Si el access token es JWT: confirmar firma RS256, issuer, JWKS, `aud`, claim de scopes e identidad estable. Si es opaco: definir cabeceras firmes de APIM y CIDR privado del gateway para el modo `trusted_gateway` del backend.
6. API de APIM que exponga solo la ruta del chat, rechace token ausente, inválido, expirado o sin scope, aplique cuotas por usuario y no permita bypass público hacia Flask.
7. Logout OIDC y parámetros soportados por la versión desplegada.

## API unificada y operación local

```text
catalogo_mf :4200 -> WSO2 APIM -> /api/v1/catalogo/chat -> api.py :8081
                                                            -> Flowise :3000
                                                                -> RAG existente
```

En local, `proxy.conf.json` lleva `/api/v1/catalogo` a `http://127.0.0.1:8081`. Arranque Angular con Node 20:

```bash
source "$HOME/.nvm/nvm.sh"
nvm use 20
npm install
npm start
```

En otra terminal, desde `gestor_vectorial_conocimiento_v2`:

```bash
source .venv/bin/activate
python api.py
```

Ese es el único proceso Flask. No ejecutar `public_api.py`, no iniciar `public_api:app` y no usar un segundo puerto. Flowise, Ollama y PostgreSQL siguen siendo servicios separados y privados.

## Flowise y fuentes

- Usar un Agentflow V2 dedicado al catálogo y conocimiento permitido; un login válido no autoriza fuentes internas.
- Mantener `FLOWISE_FLOW_ID`, `FLOWISE_API_KEY`, URLs internas y credenciales solo en Python/secret manager.
- Para Chat Input usar `FLOWISE_INPUT_MODE=question`; para Form Input, `form` y el nombre exacto en `FLOWISE_FORM_FIELD`.
- Permitir únicamente `overrideConfig.sessionId`; el navegador no puede elegir flow, host, herramientas ni overrides.
- Configurar `CATALOGO_SOURCE_ALLOWED_HOSTS`; si está vacío, el API no publica enlaces.

## Build y pruebas

```bash
source "$HOME/.nvm/nvm.sh"
nvm use 20
npm run build:test
npm run build:prod
npm test -- --watch=false --browsers=ChromeHeadless
```

El proyecto no tiene script ni target de lint en `package.json`/`angular.json`.

Las pruebas cubren gate anónimo, callback válido/fallido, recarga sin tokens, almacenamiento de estado, logout, expiración, 401/403, Bearer exclusivo del chat, i18n, XSS/fuentes y continuidad de sesión. El modo local permite demostrar WSO2 directamente; el E2E objetivo con WSO2/APIM y PKCE sigue pendiente del registro propio, audience y scope descritos arriba.

## Despliegue y seguridad

- Mantener HTTPS y red privada entre APIM, Flask, Flowise, Ollama y PostgreSQL.
- Impedir acceso público directo a `api.py`; CORS no sustituye firewall, ingress ni autenticación.
- No exponer rutas RAG, ingesta, crawling, Swagger, Flowise, BD u Ollama por el API público.
- No registrar tokens, conversaciones completas, prompts, claves ni respuestas internas de herramientas.
- Verificar que `dist/` no contenga secretos, Client IDs ajenos, `localhost:3000` ni `/api/v1/prediction/`.
- Aplicar cuotas distribuidas en APIM/WAF además de los límites defensivos por proceso de Flask.
