# API de recorridos publicados

casilla2027 guarda los recorridos que el editor privado publica. La lectura es pública. La escritura exige el token de la tarjeta Secrets.

## Lectura

`GET /api/routes`

Respuesta `200`:

```json
{
  "updated_at": "2027-01-02T12:00:00.000Z",
  "routes": [
    {
      "id": "ruta-1",
      "section": 1720,
      "sections": ["1720", "1721"],
      "zona": "Cabecera municipal",
      "juntas": ["Cabecera municipal"],
      "date": "2026-05-12",
      "name": "",
      "nodes": [[19.2841, -98.4382], [19.2850, -98.4371]],
      "default_view": { "center": [19.2845, -98.4376], "zoom": 16 },
      "updated_at": "2027-01-02T12:00:00.000Z"
    }
  ]
}
```

`section` es el número de `sections[0]`. `sections` es la lista de secciones que cruza el recorrido, como textos. Si un recorrido antiguo no trae `sections`, la lectura devuelve `[section]`. `juntas` son los nombres de zona; si faltan, la lectura devuelve `[zona]`. `zona` es `Cabecera municipal` o el nombre de una junta auxiliar. `date` usa `YYYY-MM-DD`. `name` puede ir vacío. `nodes` son pares `[lat, lng]` en orden. `default_view` puede ser `null`.

Si no hay recorridos, `routes` es `[]`.

## Escritura

Encabezado:

```http
Authorization: Bearer <token>
Content-Type: application/json
```

El token lo genera la plataforma. El dueño lo copia de la tarjeta Secrets. No se inventa a mano.

### Publicar o actualizar

`PUT /api/routes/{id}`

El `id` de la URL debe coincidir con el del cuerpo, si el cuerpo lo incluye. Cuerpo:

```json
{
  "id": "ruta-1",
  "section": 1720,
  "sections": ["1720", "1721"],
  "zona": "Cabecera municipal",
  "juntas": ["Cabecera municipal"],
  "date": "2026-05-12",
  "name": "",
  "nodes": [[19.2841, -98.4382], [19.2850, -98.4371]],
  "default_view": { "center": [19.2845, -98.4376], "zoom": 16 }
}
```

`sections` y `juntas` son opcionales. Si vienen `sections`, `section` queda igual a `sections[0]`. Si no vienen, se usa `section` y `sections` queda como `[section]`. `default_view` es opcional y puede ser `null`. Respuesta `200` con el recorrido guardado.

### Borrar

`DELETE /api/routes/{id}`

Respuesta `200`:

```json
{ "ok": true, "id": "ruta-1" }
```

Si el recorrido no existe, `404`.

## CORS

`GET /api/routes` acepta el origen `https://memopelayo.github.io`. Las escrituras aceptan el origen `https://recorridos.apps.grok.bot`. El preflight es `OPTIONS` sobre la misma ruta. Las escrituras siguen pidiendo `Authorization` y `Content-Type`.

## Errores

- `400` cuerpo o `id` inválido
- `401` token ausente o incorrecto
- `404` recorrido inexistente al borrar
- `503` el token de escritura todavía no está configurado
