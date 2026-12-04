// Where each room of the demo house sits in the cutaway drawing (viewBox 0 0 1060 700).
// Fixtures and valves are placed inside their room by the page. A house added by hand has no drawing: it is a list.
export const VIEW = { w: 1060, h: 700 };

export const ROOMS = {
  attic: { x: 400, y: 92, w: 220, h: 56, label: 'attic' },
  'primary-bedroom': { x: 160, y: 150, w: 200, h: 150 },
  'main-bath': { x: 360, y: 150, w: 140, h: 150 },
  'kids-bath': { x: 500, y: 150, w: 130, h: 150 },
  'bedroom-two': { x: 630, y: 150, w: 160, h: 150 },
  'bedroom-three': { x: 790, y: 150, w: 150, h: 150 },
  entry: { x: 160, y: 300, w: 110, h: 160 },
  'living-room': { x: 270, y: 300, w: 190, h: 160 },
  'dining-room': { x: 460, y: 300, w: 150, h: 160 },
  kitchen: { x: 610, y: 300, w: 210, h: 160 },
  'half-bath': { x: 820, y: 300, w: 120, h: 160 },
  garage: { x: 20, y: 330, w: 140, h: 130 },
  yard: { x: 952, y: 360, w: 98, h: 100 },
  'utility-room': { x: 160, y: 490, w: 270, h: 180 },
  laundry: { x: 430, y: 490, w: 140, h: 180 },
  workshop: { x: 570, y: 490, w: 180, h: 180 },
  'rec-room': { x: 750, y: 490, w: 190, h: 180 },
};

export const GROUND_Y = 470;

// Panels are drawn as a box; a tap opens the panel door with its breakers.
export const PANELS = {
  'main-panel': { x: 362, y: 560, w: 56, h: 96 },
  'garage-panel': { x: 120, y: 392, w: 32, h: 56 },
};

// Icon shapes by fixture kind (drawn in a 24 by 24 box).
export const ICONS = {
  tap: 'M6 9h9a3 3 0 0 1 3 3v2h-3v-2H6zM9 5h4v4H9zM16.5 16c0 1.5 1.5 3 1.5 4a1.5 1.5 0 0 1-3 0c0-1 1.5-2.5 1.5-4z',
  sink: 'M3 11h18l-2 6a3 3 0 0 1-3 2H8a3 3 0 0 1-3-2zM11 5h2v6h-2zM9 5h6v2H9z',
  toilet: 'M6 3h8v7H6zM4 10h14a4 4 0 0 1-4 5l1 6H8l1-6a5 5 0 0 1-5-5z',
  shower: 'M5 4h7a4 4 0 0 1 4 4v1h-2V8a2 2 0 0 0-2-2H7v16H5zM12 11h6l-3 3zM13 16h1v2h-1zM16 16h1v2h-1zM14.5 19h1v2h-1z',
  tub: 'M2 11h20v2a6 6 0 0 1-6 6H8a6 6 0 0 1-6-6zM4 6a2 2 0 0 1 4 0v5H6V6zM6 19l-1 2M18 19l1 2',
  appliance: 'M5 3h14v18H5zM7 6h10v2H7zM12 15m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0',
  lights: 'M12 2a7 7 0 0 1 4 12.7V17H8v-2.3A7 7 0 0 1 12 2zM9 18h6v2H9zM10 21h4v1h-4z',
  outlets: 'M4 4h16v16H4zM9 8h2v4H9zM13 8h2v4h-2zM11 15h2v2h-2z',
  fan: 'M12 10a2 2 0 1 1 0 4a2 2 0 0 1 0-4zM12 2c3 0 3 5 0 8c-3-3-3-8 0-8zM22 12c0 3-5 3-8 0c3-3 8-3 8 0zM12 22c-3 0-3-5 0-8c3 3 3 8 0 8zM2 12c0-3 5-3 8 0c-3 3-8 3-8 0z',
  pump: 'M4 8h10v10H4zM14 11h6v4h-6zM7 4h4v4H7zM6 20h6v2H6z',
  alarm: 'M12 3a8 8 0 1 1 0 16a8 8 0 0 1 0-16zM12 7a4 4 0 1 0 0 8a4 4 0 0 0 0-8zM10 20h4v2h-4z',
};
