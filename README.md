# Arkana - Sitio web progresivo

Aplicación web progresiva (PWA) del Proyecto Arkana, juego de cartas coleccionables con chip NFC y batallas 1 vs 1 en tiempo real. Se publica con GitHub Pages y consume la API de microservicios desplegada en Microsoft Azure.

Sitio publicado: https://proyectoarkana.github.io/arkana-web/

## Apartados

| Apartado | Ruta | Descripción | Servicios del API |
|---|---|---|---|
| Sitio de presencia | `#inicio`, `#cartas`, `#servicios` | Información del proyecto, cifras en vivo, reglas, catálogo de cartas, servicios desarrollados, arquitectura y equipo. | `/health`, `/api/public/stats`, `/api/public/catalog`, `/api/public/effectiveness` |
| Portal del jugador (cliente) | `#jugador` | Registro e inicio de sesión, perfil con estadísticas, galería de cartas, escaneo de cartas (Web NFC o UID), historial y clasificación. | `/api/auth/*`, `/api/users/me`, `/api/users/me/history`, `/api/users/leaderboard`, `/api/cards/gallery`, `/api/cards/scan` |
| Panel de administración | `#admin` | Indicadores del sistema, usuarios y roles, registro y baja de chips NFC, uso de cartas y últimas partidas. Solo para administradores. | `/api/admin/*` |

El módulo principal del proyecto, la validación de cartas físicas, se ejecuta desde el portal del jugador: el navegador lee el UID del chip con Web NFC (Chrome para Android) o lo recibe escrito, y el servidor valida la carta y la agrega a la galería del jugador. Toda la lógica de negocio vive en la API; el sitio solo presenta la información.

## Tecnologías

- HTML5, CSS3 y JavaScript (módulos ES) sin dependencias ni proceso de compilación.
- Web App Manifest y Service Worker para instalación y funcionamiento sin conexión.
- Web NFC para leer chips desde Chrome para Android.
- Fetch API con token JWT en el encabezado `Authorization`.
- GitHub Pages como alojamiento estático con HTTPS.

## Estructura

```
arkana-web/
├── index.html             # Estructura de los tres apartados
├── manifest.webmanifest   # Instalación como aplicación
├── sw.js                  # Service worker: caché de la interfaz y datos públicos
├── css/styles.css         # Identidad visual migrada del prototipo en Godot
├── js/config.js           # URL del API, enlaces y catálogo de elementos y rarezas
├── js/api.js              # Cliente HTTP del API Gateway
├── js/app.js              # Navegación, vistas y lógica de presentación
└── assets/                # Arte de cartas, fondos, logotipo e íconos
```

## Ejecución local

```bash
# Con el backend corriendo en http://localhost:3000
python -m http.server 8080
# Abrir http://localhost:8080/?api=http://localhost:3000
```

Sin el parámetro `api`, el sitio usa la API en Azure. El parámetro solo se acepta cuando el sitio se abre desde `localhost`.

## Publicación en GitHub Pages

1. Subir el contenido de esta carpeta a la rama `main` del repositorio `ProyectoArkana/arkana-web`.
2. En GitHub: Settings, Pages, Source "Deploy from a branch", rama `main`, carpeta `/ (root)`.
3. Esperar a que termine la acción "pages build and deployment". El sitio queda en `https://proyectoarkana.github.io/arkana-web/`.

Todas las rutas del sitio son relativas, por lo que funciona tanto en la raíz de un dominio como en una subcarpeta.

## Administradores

Un usuario es administrador si su columna `role` vale `admin` o si su correo está en la variable `ADMIN_EMAILS` del backend. Desde el panel, un administrador puede conceder o retirar el rol a otros usuarios.

## Seguridad

- Política de seguridad de contenido (CSP): solo se ejecutan scripts propios y solo se conecta con la API de Arkana.
- Todo dato recibido del servidor se inserta como texto, nunca como HTML.
- El service worker no guarda en caché ninguna respuesta autenticada.
- El panel de administración se oculta a quien no es administrador, y la API rechaza con 403 cualquier petición sin permiso.

## Repositorios relacionados

- Aplicación móvil: https://github.com/ProyectoArkana/ArkanaMobile
- API de microservicios: https://github.com/ProyectoArkana/arkana-backend
