// The bridge between a round's Play button and the 3D desert: if the scene is running
// and the station has a house, Play walks into it and the task is played at its table.
export interface HouseDoor {
  readonly hasHouse: boolean;
  enterHouse(): Promise<void>;
  leaveHouse(onDark?: () => void): Promise<void>;
  /** Light up one dish on the table (null: none). */
  selectDish(id: string | null): void;
}

let door: HouseDoor | null = null;
export function setHouseDoor(d: HouseDoor | null) { door = d; }
/** The house of the current station, or null (low-power mode, no WebGL, no house here). */
export function houseDoor() { return door?.hasHouse ? door : null; }
/** Step back out (if inside); `onDark` runs while the screen is black. */
export function leaveHouse(onDark?: () => void) {
  if (door) return door.leaveHouse(onDark);
  onDark?.();
  return Promise.resolve();
}

// Clicking a dish on the table: only a page that wants it (the Collection) listens, so a
// round never gives its answers away.
let dishHandler: ((id: string) => void) | null = null;
export function onDish(fn: ((id: string) => void) | null) { dishHandler = fn; if (!fn) door?.selectDish(null); }
export function dishClicks() { return dishHandler; }
export function selectDish(id: string | null) { door?.selectDish(id); }
