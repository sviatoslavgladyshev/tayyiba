// The bridge between a round's Play button and the 3D desert: if the scene is running
// and the station has a house, Play walks into it and the task is played at its table.
export interface HouseDoor {
  readonly hasHouse: boolean;
  /** where the page stands inside this step's house: beside the scene on the right / left, or below it */
  readonly layout: 'right' | 'left' | 'bottom';
  enterHouse(): Promise<void>;
  leaveHouse(onDark?: () => void): Promise<void>;
  /** Light up one dish on the table (null: none). */
  selectDish(id: string | null): void;
  /** Bring the camera close to a dish (null: back to the seat). */
  focusDish(id: string | null): void;
  /** The dallah pours a cup. */
  pourCoffee(): void;
  /** The guest shakes the empty finjan: enough, thank you. */
  shakeCup(): void;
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
let dishLabel: ((id: string) => string) | null = null;
export function onDish(fn: ((id: string) => void) | null, label?: (id: string) => string) {
  dishHandler = fn; dishLabel = label ?? null;
  if (!fn) { door?.selectDish(null); door?.focusDish(null); }
}
export function dishName(id: string) { return dishLabel?.(id) ?? ''; }
export function focusDish(id: string | null) { door?.focusDish(id); }

// Clicking the door carpet inside: the open page closes and we walk out.
let doorHandler: (() => void) | null = null;
export function onDoorClick(fn: (() => void) | null) { doorHandler = fn; }
export function doorClick() { return doorHandler; }
export function dishClicks() { return dishHandler; }
export function selectDish(id: string | null) { door?.selectDish(id); }
export function pourCoffee() { door?.pourCoffee(); }
export function shakeCup() { door?.shakeCup(); return !!door?.hasHouse; }
