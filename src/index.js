import { mat4 } from "gl-matrix";

const vertexShaderSource = `#version 300 es
precision mediump float;
in vec3 aCoordinates;
uniform mat4 uModelMatrix;
uniform mat4 uViewMatrix;
void main(void) {
  gl_Position = uViewMatrix * uModelMatrix * vec4(aCoordinates, 1.0);
}`;

const fragmentShaderSource = `#version 300 es
precision mediump float;
uniform vec4 uColor;
out vec4 fragColor;
void main(void) {
  fragColor = uColor;
}`;

let canvas, gl, shaderProgram;
let vertexBuffer, indexBuffer;
let coordLocation, colorLocation, modelMatrixLoc, viewMatrixLoc;
let modelMatrix;
const matrixStack = [];

const mapSize = 13;
const tileSize = 2.0;
const mapLevel = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1],
  [1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 1, 0, 1],
  [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1],
  [1, 1, 1, 0, 1, 1, 1, 1, 1, 0, 1, 1, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 0, 1, 1, 0, 1, 0, 1, 0, 1, 1, 0, 1],
  [1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 1],
  [1, 1, 1, 0, 1, 1, 1, 1, 1, 0, 1, 1, 1],
  [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1],
  [1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 1, 0, 1],
  [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
];

const SPAWN_COL = 1;
const SPAWN_ROW = 1;
const SPAWN_SAFE_RADIUS = 3;
const PLAYER_RADIUS = 0.35;
const TOTEM_COUNT = 5;
const TOTEM_PICKUP_RADIUS = 0.8;

let isGameOver = false;
let isVictory = false;
let score = 0;
let totemsCollected = 0;
const keys = {};

let gameOverEl, victoryEl, hpFillEl, scoreEl, totemCounterEl;

const player = {
  x: SPAWN_COL * tileSize,
  y: 0.9,
  z: SPAWN_ROW * tileSize,
  vx: 0,
  vy: 0,
  vz: 0,
  ori: 0,
  speed: 0.025,
  friction: 0.88,
  turnSpeed: 0.05,
  hp: 100,
  isGrounded: true,
};

const ENEMY_HEIGHT = 1.8;
const ENEMY_WIDTH = 0.9;

let bullets = [];
let enemies = [];
let totems = [];

function glPushMatrix() {
  const copy = mat4.create();
  mat4.copy(copy, modelMatrix);
  matrixStack.push(copy);
}
function glPopMatrix() {
  modelMatrix = matrixStack.pop();
}

function createShader(type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return shader;
}

function getMapCell(x, z) {
  const col = Math.round(x / tileSize);
  const row = Math.round(z / tileSize);
  if (row >= 0 && row < mapSize && col >= 0 && col < mapSize) {
    return mapLevel[row][col];
  }
  return 1;
}

function collidesWithWall(x, z, radius) {
  const minCol = Math.round((x - radius) / tileSize);
  const maxCol = Math.round((x + radius) / tileSize);
  const minRow = Math.round((z - radius) / tileSize);
  const maxRow = Math.round((z + radius) / tileSize);

  for (let r = minRow; r <= maxRow; r++) {
    for (let c = minCol; c <= maxCol; c++) {
      const isWall =
        r < 0 || r >= mapSize || c < 0 || c >= mapSize || mapLevel[r][c] === 1;
      if (!isWall) continue;

      const tileX = c * tileSize;
      const tileZ = r * tileSize;
      const halfTile = tileSize / 2;

      const closestX = Math.max(
        tileX - halfTile,
        Math.min(x, tileX + halfTile)
      );
      const closestZ = Math.max(
        tileZ - halfTile,
        Math.min(z, tileZ + halfTile)
      );

      const dist = Math.hypot(x - closestX, z - closestZ);
      if (dist < radius) return true;
    }
  }
  return false;
}

function findFreeCell(minDistFromSpawn) {
  let c, r, dist;
  let attempts = 0;
  do {
    c = Math.floor(Math.random() * mapSize);
    r = Math.floor(Math.random() * mapSize);
    dist = Math.hypot(c - SPAWN_COL, r - SPAWN_ROW);
    attempts++;
  } while ((mapLevel[r][c] !== 0 || dist < minDistFromSpawn) && attempts < 200);
  return { c, r };
}

function spawnEnemy() {
  if (isGameOver || isVictory) return;
  const { c, r } = findFreeCell(SPAWN_SAFE_RADIUS);

  enemies.push({
    x: c * tileSize,
    y: 0,
    z: r * tileSize,
    speed: 0.035,
    size: ENEMY_WIDTH,
    height: ENEMY_HEIGHT,
    color: [0.9, 0.2, 0.2, 1],
  });
}

function spawnTotems() {
  totems = [];
  const usedCells = [];
  for (let i = 0; i < TOTEM_COUNT; i++) {
    let cell, isDuplicate;
    let safetyCounter = 0;
    do {
      cell = findFreeCell(SPAWN_SAFE_RADIUS - 1);
      isDuplicate = usedCells.some((u) => u.c === cell.c && u.r === cell.r);
      safetyCounter++;
    } while (isDuplicate && safetyCounter < 100);

    usedCells.push(cell);
    totems.push({
      x: cell.c * tileSize,
      z: cell.r * tileSize,
    });
  }
}

function triggerGameOver() {
  isGameOver = true;
  player.vx = 0;
  player.vy = 0;
  player.vz = 0;
  gameOverEl.style.display = "flex";
}

function triggerVictory() {
  isVictory = true;
  player.vx = 0;
  player.vy = 0;
  player.vz = 0;
  victoryEl.style.display = "flex";
}

function init() {
  canvas = document.getElementById("myCanvas");
  gl = canvas.getContext("webgl2");

  gameOverEl = document.getElementById("gameOver");
  victoryEl = document.getElementById("victory");
  hpFillEl = document.getElementById("hpFill");
  scoreEl = document.getElementById("scoreDisplay");
  totemCounterEl = document.getElementById("totemCounter");

  gameOverEl.style.display = "none";
  victoryEl.style.display = "none";

  shaderProgram = gl.createProgram();
  gl.attachShader(
    shaderProgram,
    createShader(gl.VERTEX_SHADER, vertexShaderSource)
  );
  gl.attachShader(
    shaderProgram,
    createShader(gl.FRAGMENT_SHADER, fragmentShaderSource)
  );
  gl.linkProgram(shaderProgram);
  gl.useProgram(shaderProgram);

  vertexBuffer = gl.createBuffer();
  indexBuffer = gl.createBuffer();

  gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
  coordLocation = gl.getAttribLocation(shaderProgram, "aCoordinates");
  gl.vertexAttribPointer(coordLocation, 3, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(coordLocation);

  colorLocation = gl.getUniformLocation(shaderProgram, "uColor");
  modelMatrixLoc = gl.getUniformLocation(shaderProgram, "uModelMatrix");
  viewMatrixLoc = gl.getUniformLocation(shaderProgram, "uViewMatrix");

  gl.enable(gl.DEPTH_TEST);

  window.addEventListener("keydown", (e) => {
    keys[e.code] = true;
    if (e.code === "Space" && player.isGrounded && !isGameOver && !isVictory) {
      player.vy = 0.2;
      player.isGrounded = false;
    }
  });
  window.addEventListener("keyup", (e) => (keys[e.code] = false));

  window.addEventListener("mousedown", () => {
    if (!isGameOver && !isVictory) {
      bullets.push({
        x: player.x,
        y: player.y,
        z: player.z,
        vx: Math.cos(player.ori) * 0.6,
        vz: Math.sin(player.ori) * 0.6,
        life: 60,
      });
    }
  });

  spawnTotems();
  setInterval(spawnEnemy, 4000);
  for (let i = 0; i < 3; i++) spawnEnemy();
}

function updatePhysics() {
  if (isGameOver || isVictory) return;

  if (keys["ArrowLeft"]) player.ori -= player.turnSpeed;
  if (keys["ArrowRight"]) player.ori += player.turnSpeed;

  if (keys["KeyW"] || keys["ArrowUp"]) {
    player.vx += Math.cos(player.ori) * player.speed;
    player.vz += Math.sin(player.ori) * player.speed;
  }
  if (keys["KeyS"] || keys["ArrowDown"]) {
    player.vx -= Math.cos(player.ori) * player.speed;
    player.vz -= Math.sin(player.ori) * player.speed;
  }

  const strafeAngle = player.ori + Math.PI / 2;
  if (keys["KeyA"]) {
    player.vx -= Math.cos(strafeAngle) * player.speed;
    player.vz -= Math.sin(strafeAngle) * player.speed;
  }
  if (keys["KeyD"]) {
    player.vx += Math.cos(strafeAngle) * player.speed;
    player.vz += Math.sin(strafeAngle) * player.speed;
  }

  player.vx *= player.friction;
  player.vz *= player.friction;

  player.vy -= 0.01;
  player.y += player.vy;
  if (player.y <= 0.9) {
    player.y = 0.9;
    player.vy = 0;
    player.isGrounded = true;
  }

  let nextX = player.x + player.vx;
  let nextZ = player.z + player.vz;

  if (!collidesWithWall(nextX, player.z, PLAYER_RADIUS)) {
    player.x = nextX;
  } else {
    player.vx = 0;
  }

  if (!collidesWithWall(player.x, nextZ, PLAYER_RADIUS)) {
    player.z = nextZ;
  } else {
    player.vz = 0;
  }

  for (let i = totems.length - 1; i >= 0; i--) {
    const t = totems[i];
    if (Math.hypot(player.x - t.x, player.z - t.z) < TOTEM_PICKUP_RADIUS) {
      totems.splice(i, 1);
      totemsCollected++;
      totemCounterEl.textContent = `TÓTEMS: ${totemsCollected}/${TOTEM_COUNT}`;
    }
  }

  if (totems.length === 0 && !isVictory) {
    triggerVictory();
    return;
  }

  for (let i = bullets.length - 1; i >= 0; i--) {
    let b = bullets[i];
    b.x += b.vx;
    b.z += b.vz;
    b.life--;
    if (b.life <= 0 || getMapCell(b.x, b.z) === 1) {
      bullets.splice(i, 1);
    }
  }

  for (let i = enemies.length - 1; i >= 0; i--) {
    let e = enemies[i];
    let dx = player.x - e.x;
    let dz = player.z - e.z;
    let dist = Math.hypot(dx, dz);

    if (dist < 1.0) {
      player.hp -= 1.5;
      hpFillEl.style.width = Math.max(0, player.hp) + "%";
      if (player.hp <= 0) {
        triggerGameOver();
        return;
      }
    } else {
      let ex = e.x + (dx / dist) * e.speed;
      let ez = e.z + (dz / dist) * e.speed;
      if (!collidesWithWall(ex, e.z, e.size / 2)) e.x = ex;
      if (!collidesWithWall(e.x, ez, e.size / 2)) e.z = ez;
    }

    for (let j = bullets.length - 1; j >= 0; j--) {
      let b = bullets[j];
      const horizontalHit = Math.hypot(b.x - e.x, b.z - e.z) < e.size;
      const verticalHit = b.y <= e.height;
      if (horizontalHit && verticalHit) {
        enemies.splice(i, 1);
        bullets.splice(j, 1);
        score += 50;
        scoreEl.innerText = "PUNTOS: " + score;
        break;
      }
    }
  }
}

function setCamera() {
  const eye = [player.x, player.y, player.z];
  if (
    !isGameOver &&
    !isVictory &&
    player.isGrounded &&
    (Math.abs(player.vx) > 0.01 || Math.abs(player.vz) > 0.01)
  ) {
    eye[1] += Math.sin(Date.now() * 0.01) * 0.05;
  }

  const center = [
    player.x + Math.cos(player.ori),
    eye[1],
    player.z + Math.sin(player.ori),
  ];

  const viewMatrix = mat4.create();
  mat4.perspective(
    viewMatrix,
    Math.PI / 3,
    canvas.width / canvas.height,
    0.05,
    100.0
  );

  const lookAtMatrix = mat4.create();
  mat4.lookAt(lookAtMatrix, eye, center, [0, 1, 0]);

  mat4.multiply(viewMatrix, viewMatrix, lookAtMatrix);
  gl.uniformMatrix4fv(viewMatrixLoc, false, viewMatrix);
}

function drawCube(
  x,
  y,
  z,
  scaleX,
  scaleY,
  scaleZ,
  solidColor,
  edgeColor = [0, 0, 0, 1],
  rotationY = 0
) {
  glPushMatrix();
  mat4.translate(modelMatrix, modelMatrix, [x, y, z]);
  if (rotationY !== 0) {
    mat4.rotateY(modelMatrix, modelMatrix, rotationY);
  }
  mat4.scale(modelMatrix, modelMatrix, [scaleX, scaleY, scaleZ]);
  mat4.translate(modelMatrix, modelMatrix, [-0.5, -0.5, -0.5]);
  gl.uniformMatrix4fv(modelMatrixLoc, false, modelMatrix);

  const vertices = new Float32Array([
    0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1,
  ]);
  const faces = new Uint16Array([
    1, 0, 3, 1, 3, 2, 4, 5, 6, 4, 6, 7, 7, 6, 2, 7, 2, 3, 0, 1, 5, 0, 5, 4, 5,
    1, 2, 5, 2, 6, 0, 4, 7, 0, 7, 3,
  ]);
  const edges = new Uint16Array([
    0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7,
  ]);

  gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);

  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, faces, gl.STATIC_DRAW);
  gl.uniform4fv(colorLocation, solidColor);
  gl.drawElements(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0);

  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, edges, gl.STATIC_DRAW);
  gl.uniform4fv(colorLocation, edgeColor);
  gl.drawElements(gl.LINES, 24, gl.UNSIGNED_SHORT, 0);

  glPopMatrix();
}

function renderMap() {
  for (let r = 0; r < mapSize; r++) {
    for (let c = 0; c < mapSize; c++) {
      let x = c * tileSize;
      let z = r * tileSize;

      drawCube(
        x,
        -0.5,
        z,
        tileSize,
        1,
        tileSize,
        [0.3, 0.3, 0.35, 1.0],
        [0.2, 0.2, 0.2, 1]
      );

      if (mapLevel[r][c] === 1) {
        drawCube(x, 1, z, tileSize, 2, tileSize, [0.5, 0.6, 0.7, 1.0]);
      }
    }
  }
}

function render() {
  updatePhysics();

  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.clearColor(0.1, 0.1, 0.15, 1.0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  modelMatrix = mat4.create();
  mat4.identity(modelMatrix);
  setCamera();

  renderMap();

  for (let e of enemies) {
    let bounce = Math.sin(Date.now() * 0.005) * 0.1;
    drawCube(
      e.x,
      e.height / 2 + bounce,
      e.z,
      e.size,
      e.height,
      e.size,
      e.color
    );
  }

  for (let t of totems) {
    const floatY = 0.6 + Math.sin(Date.now() * 0.003 + t.x) * 0.15;
    const spin = (Date.now() * 0.002) % (Math.PI * 2);
    drawCube(
      t.x,
      floatY,
      t.z,
      0.5,
      0.5,
      0.5,
      [1.0, 0.85, 0.0, 1.0],
      [0.6, 0.4, 0.0, 1.0],
      spin
    );
  }

  for (let b of bullets) {
    drawCube(
      b.x,
      b.y,
      b.z,
      0.15,
      0.15,
      0.15,
      [1.0, 0.8, 0.0, 1.0],
      [1, 1, 1, 1]
    );
  }

  window.requestAnimationFrame(render);
}

init();
render();
