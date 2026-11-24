// Room templates with a guided shot list. The same shot list is used at move-in and
// move-out so photos pair up one-to-one for comparison.
export const ROOM_TEMPLATES = {
  Bedroom: [
    'Whole room from doorway',
    'Opposite view (back toward door)',
    'Walls — close-up of any marks',
    'Floor / carpet',
    'Window, blinds and sill',
    'Closet (doors open)',
    'Door, frame and handle',
  ],
  Bathroom: [
    'Whole room from doorway',
    'Toilet',
    'Sink, vanity and mirror',
    'Tub / shower and grout',
    'Floor and baseboards',
    'Ceiling (check for mould)',
    'Exhaust fan and fixtures',
  ],
  Kitchen: [
    'Whole room from doorway',
    'Countertops',
    'Sink and faucet',
    'Stove top and oven (door open)',
    'Fridge inside and outside',
    'Cabinets and drawers',
    'Floor',
  ],
  'Living room': [
    'Whole room from doorway',
    'Opposite view',
    'Walls — close-up of any marks',
    'Floor / carpet',
    'Windows and blinds',
    'Light fixtures and outlets',
  ],
  'Entry / hallway': [
    'Front door (inside and outside)',
    'Lock, handle and peephole',
    'Walls',
    'Floor',
    'Closet',
  ],
  'Laundry / utility': ['Washer and dryer', 'Floor and drain', 'Walls and ceiling'],
  'Balcony / outdoor': ['Overall view', 'Railing', 'Floor / deck', 'Door and screen'],
  Custom: ['Overall view', 'Detail 1', 'Detail 2'],
};

export const DEFAULT_ROOMS = ['Entry / hallway', 'Bedroom', 'Bathroom', 'Kitchen', 'Living room'];

export const PHASES = {
  'move-in': { label: 'Move-in', short: 'In' },
  'move-out': { label: 'Move-out', short: 'Out' },
};
