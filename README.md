# Running Pace Planner MVP

Prototipo web para seguimiento de carrera con dos modos:

- **Con GPX**: cargar un archivo GPX para calcular ruta, distancia y pendientes.
- **Sin GPX**: crear una actividad manual y definir ritmos distintos por cada km.

## Características

- Objetivo por **duración total** o **ritmo medio**.
- Plan de ritmo por segmento, con ajuste por pendiente en el modo GPX.
- Seguimiento en tiempo real con GPS (API de geolocalización del navegador).
- Indicador de cumplimiento por km: **verde** en objetivo, **rojo** fuera.
- Tolerancia ajustable en segundos.

## Uso

1. Abre `index.html` en un navegador moderno.
2. Selecciona modo `Con GPX` o `Sin GPX`.
3. Configura el objetivo y genera el plan.
4. Pulsa `Iniciar carrera` y permite el acceso a GPS.
5. Finaliza la carrera para ver el resumen.

> Para usar el GPS, es recomendable servir la carpeta usando un servidor local (por ejemplo `npx serve` o un servidor de archivos) porque algunos navegadores no permiten la geolocalización desde `file://`.

## Archivos principales

- `index.html` — interfaz principal.
- `style.css` — estilos.
- `src/app.js` — lógica de UI y seguimiento.
- `src/gpxParser.js` — parseo GPX y cálculo de distancias.
- `src/routeModel.js` — fragmentación de la ruta por km.
- `src/pacePlanner.js` — cálculo de ritmos y planes.
- `src/gpsTracker.js` — seguimiento GPS y estimación de ritmo.
