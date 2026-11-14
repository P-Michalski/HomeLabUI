import {clamp, isHexColor} from './geometry';
import {BOWL_STYLES, DECORATIONS, defaultRoom, FLOORS, PlacedDecoration, RoomConfig, WALLS} from './room';

/** Reads a saved room, falling back to the default for anything it cannot draw. The server checks rooms too. */
export function sanitizeRoom(raw: unknown): RoomConfig {
  const room = defaultRoom();
  if (!raw || typeof raw !== 'object') return room;
  const value = raw as Record<string, any>;
  const floor = FLOORS.find(f => f.id === value['floor']?.style);
  if (floor) room.floor = {style: floor.id, color: isHexColor(value['floor'].color) ? value['floor'].color : floor.color!};
  const wall = WALLS.find(w => w.id === value['wall']?.style);
  if (wall) room.wall = {style: wall.id, color: isHexColor(value['wall'].color) ? value['wall'].color : wall.color!};
  if (Array.isArray(value['decorations'])) {
    room.decorations = value['decorations']
      .filter((d: any) => DECORATIONS.some(item => item.id === d?.id))
      .slice(0, 40)
      .map((d: any): PlacedDecoration => ({
        id: d.id, x: clamp(Number(d.x) || 0.5, 0, 1), y: clamp(Number(d.y) || 0.8, 0, 1), s: clamp(Number(d.s) || 1, 0.4, 2.5),
        ...(d.flip ? {flip: true} : {}),
      }));
  }
  const bowls = value['bowls'];
  if (bowls && typeof bowls === 'object') {
    room.bowls = {
      style: BOWL_STYLES.some(b => b.id === bowls.style) ? bowls.style : 'classic',
      food: clamp(Number(bowls.food) || room.bowls.food, 0, 1),
      water: clamp(Number(bowls.water) || room.bowls.water, 0, 1),
    };
  }
  return room;
}
