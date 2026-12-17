/** Constantes globales del juego. Sin lógica. */

export const GAME_W = 480;          // resolución interna (px)
export const GAME_H = 640;
export const MAX_DT = 1 / 20;       // tope del delta time (s) para evitar saltos tras perder foco
export const SCROLL_SPEED = 60;     // velocidad base de scroll del mundo (px/s)

/** Escala de los píxeles de los sprites (1 píxel de arte = PX píxeles internos). */
export const PX = 2;

export const PLAYER = {
  speed: 270,       // px/s a máxima inclinación del stick
  margin: 22,       // distancia mínima al borde del área de juego
  bankSmooth: 12,   // suavizado de la inclinación (alabeo) visual
  propFps: 30,      // fotogramas/s de la animación de hélices
  respawnDelay: 5,  // s antes de poder reaparecer (con compañero vivo)
  hp: 3,            // bloques de vitalidad iniciales
  maxHp: 6,         // bloques de vitalidad máximos
  invulnTime: 1.8,  // s de invulnerabilidad tras recibir daño
  fireRate: 0.11,   // s entre disparos normales
  bulletSpeed: 520,  // px/s de los proyectiles del jugador
  hitW: 10,         // hitbox: ancho (menor que el sprite)
  hitH: 12,         // hitbox: alto
};

export const BULLET = {
  poolSize: 200,     // tamaño del pool de proyectiles
  playerW: 4,        // ancho del proyectil del jugador
  playerH: 12,       // alto
  playerDmg: 1,      // daño base por impacto
  enemyW: 6,
  enemyH: 6,
};

export const ENEMY = {
  poolSize: 40,      // máximo de enemigos simultáneos
  spawnMargin: 30,   // margen de aparición fuera de pantalla
  scoreBase: 100,    // puntos base por enemigo destruido
};

export const PARTICLE = {
  poolSize: 300,     // partículas de explosión simultáneas
};
