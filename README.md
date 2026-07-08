# Práctica 4 - Perspectiva (WebGL2)

Proyecto de la asignatura de Informática Gráfica, práctica 4, centrada en proyección en perspectiva, cámara en primera persona y transformación de vista con `gl-matrix`. Partiendo de la plantilla base del guion de la práctica, el proyecto se amplió hasta convertirse en un mini motor de laberinto en 3D jugable, con colisiones, enemigos, disparo y un objetivo de recolección.

## Objetivo académico

La práctica desarrolla los siguientes conceptos de la asignatura:

- Construcción de geometría 3D mediante buffers de índices (aristas y caras).
- Pila de matrices (`glPushMatrix` / `glPopMatrix`) para jerarquías de transformación.
- Activación de `gl.DEPTH_TEST` para resolver el orden de dibujado de las caras.
- Separación de `uModelMatrix` y `uViewMatrix` en el vertex shader.
- Proyección en perspectiva con `mat4.perspective` y transformación de vista con `mat4.lookAt`.
- Cámara controlada por teclado mediante un objeto `player` con posición y orientación.

## Controles

| Tecla | Acción |
|---|---|
| W / S / Flechas arriba-abajo | Avanzar / retroceder |
| A / D | Desplazamiento lateral (strafe) |
| Flechas izquierda-derecha | Girar la cámara |
| Click izquierdo | Disparar |
| Espacio | Saltar |

## Probar el juego online (CodeSandbox)

No es necesario instalar nada en local para probar el proyecto. Está disponible en CodeSandbox:

- **Ver y editar el código**: [CodeSandbox - Práctica 4 Perspectiva](https://codesandbox.io/p/devbox/webgl-prac4-inicial-forked-ytjvtk?workspaceId=ws_F62KGdD97NjxZnTR8JKqWG)
- **Jugar directamente**: [https://ytjvtk.csb.app/](https://ytjvtk.csb.app/)

El enlace de juego levanta la build en vivo del proyecto, así que basta con abrirlo en el navegador y usar los controles indicados en la sección anterior para empezar a jugar.

## Mecánicas implementadas

- **Laberinto por matriz**: el nivel se genera a partir de una matriz 2D (`mapLevel`), donde cada celda indica si es pared o espacio libre, siguiendo la recomendación del guion de usar un mapa de casillas para las colisiones.
- **Colisiones jugador-pared**: comprobación de colisión tipo círculo-rectángulo (`collidesWithWall`) que evita que la cámara atraviese los muros, resolviendo los ejes X y Z por separado para permitir deslizamiento suave junto a las paredes.
- **Enemigos con persecución**: cubos rojos que calculan el vector hacia el jugador en cada fotograma y avanzan hacia él, respetando las mismas colisiones que el jugador.
- **Sistema de disparo**: proyectiles generados con click izquierdo, con detección de impacto horizontal y vertical contra los enemigos.
- **Tótems coleccionables**: objetivo de recolección (5 tótems dorados) repartidos en celdas libres del laberinto, que se recogen automáticamente por proximidad y activan la condición de victoria al completarse.
- **Zona de seguridad de aparición**: tanto enemigos como tótems evitan generarse cerca del punto de inicio del jugador (`SPAWN_SAFE_RADIUS`), para que la partida nunca empiece con una muerte instantánea.
- **Pantallas de estado**: overlays independientes de "Estás muerto" y "Nivel completado", con la física del jugador congelada en el instante exacto de cualquiera de los dos desenlaces.

## Arquitectura técnica

El proyecto usa un único bucle de renderizado (`render()`) que en cada fotograma llama a `updatePhysics()` para resolver movimiento, colisiones y lógica de juego, y después dibuja la escena completa (suelo, paredes, enemigos, tótems y balas) usando una única función reutilizable `drawCube()` que soporta escalado no uniforme y rotación en Y.


## Historial de correcciones relevantes

Durante el desarrollo se identificaron y corrigieron los siguientes problemas:

- Bug de colisión por inconsistencia entre `Math.floor` y `Math.round` al convertir coordenadas del mundo a índices de la matriz del mapa, que permitía atravesar paredes cerca de ciertos bordes.
- Enemigos que podían aparecer sobre el punto de spawn del jugador, matándolo instantáneamente.
- "Movimiento fantasma" de la cámara tras la muerte del jugador, causado por no resetear la velocidad al activar el game over.

## Posibles ampliaciones futuras

Siguiendo las sugerencias del guion original de la práctica, quedan abiertas las siguientes líneas de trabajo:

- Sistema de vida/daño diferenciado por tipo de enemigo.
- Niveles adicionales con distintas matrices de mapa.
- Sonido y efectos de partículas al recoger tótems o eliminar enemigos.
