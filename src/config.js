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
  poolSize: 50,      // máximo de enemigos simultáneos
  spawnMargin: 30,   // margen de aparición fuera de pantalla
  scoreBase: 100,    // puntos base por enemigo destruido
};

export const BOSS = {
  enterSpeed: 40,    // px/s al entrar en pantalla
  targetY: 90,       // posición vertical de combate
  hp: 50,            // vida base (escala con stage)
  hpPerStage: 15,    // HP extra por stage
  score: 5000,       // puntos base por boss
  fireRate1: 0.8,    // s entre disparos fase 1
  fireRate2: 0.5,    // s entre disparos fase 2 (<50% HP)
  bulletSpeed: 180,
  hitW: 60,
  hitH: 40,
};

export const PARTICLE = {
  poolSize: 300,     // partículas de explosión simultáneas
};

export const CHARGE = {
  time: 0.8,           // s para carga completa
  threshold: 0.3,      // s mínimo para disparo cargado
  bulletW: 10,         // ancho del proyectil cargado
  bulletH: 24,         // alto
  dmgPartial: 3,       // daño con carga parcial
  dmgFull: 5,          // daño con carga completa
  speed: 440,          // px/s
  spreadCount: 5,      // balas en carga completa
  spreadAngle: 0.18,   // radianes entre balas del abanico
  slowRate: 0.25,      // cadencia durante la carga (factor sobre fireRate)
};

export const LOOP = {
  charges: 3,          // cargas iniciales
  maxCharges: 6,
  duration: 0.55,      // duración de la voltereta (s)
  cooldown: 0.3,       // pausa tras la voltereta antes de poder repetir
  blastRadius: 100,    // radio para limpiar balas enemigas (px)
  damage: 3,           // daño a enemigos tocados durante el loop
};

export const POWERUP = {
  poolSize: 16,
  speed: 55,           // velocidad de caída (px/s)
  lifetime: 8,         // segundos antes de desaparecer
  blinkTime: 2,        // s antes de desaparecer: empieza a parpadear
  size: 18,            // tamaño visual / colisión (px)
  dropChance: 0.22,    // probabilidad de que un enemigo suelte un ítem
};
