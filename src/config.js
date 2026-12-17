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
  respawnDelay: 5,  // segundos de espera antes de poder reaparecer (si el compañero sigue vivo)
};
