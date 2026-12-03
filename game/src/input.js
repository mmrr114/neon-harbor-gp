// Keyboard and pointer input. Held keys give throttle, brake, steering, handbrake and
// boost; one-shot presses (confirm, pause) are queued as bit flags and taken once by the
// loop, so a press between two frames is never lost and never counted twice. Enter (or a
// click) confirms menus; Space is the handbrake while racing, so it never confirms.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_CODEX = 4;
export const ACTION_TAB_NEXT = 8;
export const ACTION_TAB_PREV = 16;
export const ACTION_SKILL = 32;
export const ACTION_ITEM = 64;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const HANDBRAKE = new Set(['Space']);
const BOOST = new Set(['ShiftLeft', 'ShiftRight']);
const CONFIRM = new Set(['Enter', 'NumpadEnter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const CODEX = new Set(['KeyC']);
const TAB_NEXT = new Set(['ArrowRight']);
const TAB_PREV = new Set(['ArrowLeft']);
const SKILL = new Set(['KeyF']);
const ITEM = new Set(['KeyE']);
const GAME_KEYS = new Set([...UP, ...DOWN, ...LEFT, ...RIGHT, ...HANDBRAKE, ...BOOST, ...CONFIRM, ...PAUSE, ...CODEX, ...SKILL, ...ITEM]);

export function createInput(target) {
  const held = new Set();
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (!GAME_KEYS.has(event.code)) return;
    event.preventDefault();
    held.add(event.code);
    if (!event.repeat) {
      if (CONFIRM.has(event.code)) actions |= ACTION_CONFIRM;
      else if (PAUSE.has(event.code)) actions |= ACTION_PAUSE;
      else if (CODEX.has(event.code)) actions |= ACTION_CODEX;
      else if (TAB_NEXT.has(event.code)) actions |= ACTION_TAB_NEXT;
      else if (TAB_PREV.has(event.code)) actions |= ACTION_TAB_PREV;
      else if (SKILL.has(event.code)) actions |= ACTION_SKILL;
      else if (ITEM.has(event.code)) actions |= ACTION_ITEM;
    }
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.clear();
  });
  target.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });

  const has = (set) => {
    for (const code of set) if (held.has(code)) return true;
    return false;
  };

  return {
    /** The driving input for this frame: { throttle, brake, steer, handbrake, boost }. */
    driving() {
      return {
        throttle: has(UP),
        brake: has(DOWN),
        steer: (has(RIGHT) ? 1 : 0) - (has(LEFT) ? 1 : 0),
        handbrake: has(HANDBRAKE),
        boost: has(BOOST),
      };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
