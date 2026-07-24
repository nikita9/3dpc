/* Спільний змінний стан застосунку.
   Модулі UI мутують його, цикл анімації в main.js читає. */
export const state = {
  mode: 'explore',
  selectedId: null,
  hoverId: null,
  explodeT: 1,        // поточне значення (старт — «розібрано» для вступної анімації)
  explodeTarget: 0,   // цільове значення слайдера
  labelsOn: true,
  focusAnim: null,    // { fromT, toT, fromC, toC, t } — політ камери
  factIdx: {}
};
