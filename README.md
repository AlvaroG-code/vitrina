# 🏆 La Vitrina de Álvaro

Web con mis logros de Steam: juegos **completados**, **completando ahora**, **a completar** y **juegos buenos**, con progreso, logros separados por juego base y DLC, guías, actividad y estadísticas. Se puede instalar en el móvil como app.

## Cómo funciona

| Parte | Qué hace | Cada cuánto |
|---|---|---|
| `scripts/sync-colecciones.py` (en mi PC) | Lee mis colecciones de Steam y las sube a GitHub | Al iniciar sesión y cada 10 minutos (tarea programada) |
| `.github/workflows/sync.yml` (en GitHub) | Descarga juegos y logros con la API de Steam y publica la web | Cada 30 min y en cada push |
| `index.html` + `js/app.js` | La web: solo lee los JSON de `data/` | — |

La clave de la API de Steam está guardada como secreto `STEAM_API_KEY` en GitHub y en `.env` en local. **Nunca** se sube al repo.

## Diseño

La web se ve como un **álbum de cromos**: cada juego se colorea según su progreso y los que están al 100 % son brillantes. `css/styles.css` es la base, `css/album.css` el diseño y `js/temas.js` pinta la portada.

Hay otro diseño guardado, la **estantería**. Para usarlo, en `index.html` cambia `data-tema="album"` por `data-tema="estanteria"`, `css/album.css` por `css/estanteria.css` y la fuente de Google por `Sofia+Sans:wght@400;500;600;700&family=Sofia+Sans+Extra+Condensed:wght@600;700;800`.

## Guías de logros

Las guías se guardan en `guides/<appid>.md`. Para crear una, se la pido a Claude Code:

> Genera la guía de logros de *Juego* (appid 123) para La Vitrina

## Logros de DLC

Si Steam no separa los logros por DLC, se agrupan con `data/dlc/<appid>.json`:

```json
{ "baseName": "Juego base", "groups": [
  { "name": "Nombre del DLC", "ids": ["ACH_API_NAME_1", "ACH_API_NAME_2"] },
  { "name": "Otro DLC", "match": "^DLC2_" },
  { "name": "Expansión", "tag": "EXPANSIÓN GRATIS", "ids": ["ACH_40"] }
] }
```

`ids` es la lista exacta, `match` es una expresión regular sobre el id interno del logro y `tag` cambia la etiqueta (por defecto "DLC").

## Comandos útiles

```powershell
python scripts/sync-colecciones.py         # subir colecciones ahora
node scripts/sync-steam.mjs                # sincronizar logros en local (usa .env)
$env:FULL=1; node scripts/sync-steam.mjs   # pasada completa
python -m http.server 8080                 # ver la web en local
```

Requisito: perfil de Steam con los **detalles de juegos públicos**.
