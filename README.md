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

## Chat del catálogo

El componente standalone `src/app/components/catalogo-chat/` se monta en `AppComponent`, por lo que aparece sobre el catálogo sin cambiar la ruta ni reemplazar tarjetas, enlaces o traducciones.

Incluye:

- panel flotante responsive y operable por teclado;
- bienvenida descriptiva que orienta cómo formular la consulta, sin preguntas predeterminadas ni acciones rápidas;
- interfaz disponible en español e inglés mediante `ngx-translate`;
- texto plano, sin ejecutar HTML ni Markdown de Flowise;
- fuentes HTTPS con `noopener noreferrer`;
- espera, errores controlados y reintento;
- conversación nueva y aislamiento por UUID v4 anónimo;
- historial solo en memoria y únicamente el UUID en `sessionStorage`;
- soporte para Enter, Shift+Enter, Escape y `prefers-reduced-motion`.

El navegador llama exclusivamente a:

```http
POST /api/v1/public/catalogo/chat
Content-Type: application/json

{
  "mensaje": "¿Para qué sirve Argo?",
  "session_id": "uuid-v4-generado-en-el-navegador"
}
```

Respuesta:

```json
{
  "respuesta": "Texto normalizado por el proxy.",
  "session_id": "mismo-uuid-v4",
  "fuentes": [
    {
      "titulo": "Fuente institucional autorizada",
      "url": "https://dominio-institucional-autorizado/ruta"
    }
  ],
  "request_id": "uuid-de-diagnostico"
}
```

Los archivos `src/environments/environment*.ts` contienen únicamente la ruta pública relativa y el timeout del cliente. No deben contener `FLOWISE_API_KEY`, `FLOWISE_FLOW_ID`, la URL interna de Flowise ni credenciales.

## API unificada y proxy seguro

El chat está registrado junto con las rutas RAG en la única aplicación Flask levantada por `gestor_vectorial_conocimiento_v2/api.py`.

```text
catalogo_mf :4200 -> /api/v1/public/catalogo/chat -> api:app :8081
                                                   -> Flowise :3000
                                                       -> Agentflow autorizado
                                                           -> API RAG :8081
```

En producción, el proxy inverso debe publicar exclusivamente la ruta de chat y otras rutas expresamente aprobadas. Compartir proceso Flask no autoriza exponer rutas RAG, ingesta, crawling, Swagger, PostgreSQL, Ollama ni el panel de Flowise.

## Desarrollo local

Seleccionar Node 20:

```bash
source "$HOME/.nvm/nvm.sh"
nvm use 20
npm install
npm start
```

`angular.json` carga `proxy.conf.json` con `npm start` y envía la ruta pública a `http://127.0.0.1:8081`. Esa dirección solo pertenece al servidor de desarrollo y no se incluye en los assets compilados.

En otra terminal, iniciar la única API Python desde `gestor_vectorial_conocimiento_v2`. Con `ENV=dev`, `api.py` carga `.env.local` sin sobreescribir variables del proceso:

```bash
source .venv/bin/activate
python api.py
```

Flowise, Ollama y PostgreSQL continúan como servicios independientes. No es necesario ejecutar `public_api:app` ni usar el puerto 8082.

## Selección del Agentflow

Antes de habilitar el BFF:

1. Seleccionar un Agentflow V2 dedicado al catálogo, no un chatbot interno de soporte.
2. Revisar el nodo `Start`: usar `FLOWISE_INPUT_MODE=question` para Chat Input o `form` y `FLOWISE_FORM_FIELD` para Form Input.
3. Confirmar que el Custom Tool solo consulta conocimiento público autorizado del catálogo.
4. Verificar mediante Prediction API los campos `text`, `sourceDocuments` y la continuidad con `overrideConfig.sessionId`.
5. Configurar `FLOWISE_FLOW_ID` y `FLOWISE_API_KEY` únicamente en secretos del servidor.
6. Configurar `CATALOGO_SOURCE_ALLOWED_HOSTS`; si está vacío, el proxy no publica enlaces.
7. Habilitar `CATALOGO_CHAT_ENABLED=true` solo después de validar cobertura y respuestas fuera de alcance.

La instancia local inspeccionada reporta Flowise `3.1.2`. La Prediction API configurada respondió 200 con `text` usando `question`, `streaming: false` y `overrideConfig.sessionId`; también devolvió datos internos de ejecución que el BFF no publica. No devolvió `sourceDocuments`, por lo que no se fabrican fuentes. La aprobación del contenido y fuentes del Agentflow sigue siendo un requisito antes de exponerlo anónimamente en producción.

## Build y pruebas

```bash
source "$HOME/.nvm/nvm.sh"
nvm use 20
npm run build:test
npm run build:prod
npm test -- --watch=false --browsers=ChromeHeadless
```

El proyecto no tiene un target de lint configurado en `angular.json`.

## Despliegue y seguridad

- Enrutar `/api/v1/public/catalogo/chat` a `api:app` en el mismo origen del catálogo sin publicar las rutas internas de esa aplicación.
- Mantener HTTPS desde el visitante hasta el gateway y red privada entre BFF, Flowise, API RAG, PostgreSQL y Ollama.
- Usar `connect-src 'self'` para el chat en CSP. El proyecto conserva imports externos de iconos de Material que deben considerarse en `style-src` o migrarse por separado.
- No registrar conversaciones completas, claves, prompts ni respuestas de herramientas.
- Verificar que `dist/` no contenga claves, IDs privados, `localhost:3000` ni `/api/v1/prediction/`.
- Complementar los límites por worker del BFF con rate limiting distribuido en gateway/WAF.
