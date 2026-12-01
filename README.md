# Sala de cine 3D — prototipo

Visualizador de butacas en 3D con React + Vite + three.js. Sin assets: butacas, sala,
pantalla (shader procedural) y etiquetas (canvas) se generan por código.

```bash
nvm use simi   # Node 26
npm install
npm run dev
npm run check:layout   # verifica plano, orientación de butacas y picking (sin navegador)
```

- **Plano 2D** (vista inicial): toca butacas para elegirlas (máx. = nº de entradas). Arrastra para mover, pellizca o rueda para hacer zoom.
- **Ver en 3D**: el plano se transforma de forma continua en la sala (las filas se curvan, suben las gradas,
  paredes y pantalla) mientras la cámara baja hasta los ojos de la primera butaca elegida.
- En 3D, abajo se cambia de butaca (chips o flechas ‹ ›) para ver desde cada una. Arrastra para mirar alrededor.
- **Volver al plano** hace la transición inversa.

En desarrollo, `?slow=10` en la URL ralentiza las transiciones para revisarlas.

El plano está en `src/data/layout.ts` (una cadena por fila). La ocupación es simulada.
