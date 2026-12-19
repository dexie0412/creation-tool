// Kant-en-klare modellen die zonder AI werken. Elk sjabloon geeft een JSON-model terug.
export const TEMPLATES = [
  {
    id: 'keychain',
    name: 'Sleutelhanger met naam',
    params: [
      { key: 'text', label: 'Tekst', type: 'text', value: 'DEXIE' },
      { key: 'width', label: 'Breedte (mm)', type: 'number', value: 60 },
    ],
    make: ({ text, width }) => ({
      name: `Sleutelhanger ${text}`,
      description: 'Plaatje met verhoogde tekst en een gat voor de sleutelring.',
      model: {
        type: 'union', children: [
          { type: 'difference', children: [
            { type: 'hull', children: [
              { type: 'cylinder', r: 9, h: 3, pos: [-width / 2, 0, 1.5] },
              { type: 'roundedbox', size: [width, 18, 3], radius: 1.2, pos: [4, 0, 1.5] },
            ] },
            { type: 'cylinder', r: 3, h: 10, pos: [-width / 2 - 2, 0, 1.5] },
          ] },
          { type: 'text', text, size: Math.min(11, (width - 8) / Math.max(1, text.length) * 1.4), h: 2, pos: [4, 0, 3] },
        ],
      },
    }),
  },
  {
    id: 'pot',
    name: 'Plantenpot',
    params: [
      { key: 'diameter', label: 'Diameter boven (mm)', type: 'number', value: 90 },
      { key: 'height', label: 'Hoogte (mm)', type: 'number', value: 80 },
      { key: 'wall', label: 'Wanddikte (mm)', type: 'number', value: 2 },
    ],
    make: ({ diameter, height, wall }) => {
      const R = diameter / 2, rb = R * 0.75;
      return {
        name: 'Plantenpot', description: 'Taps toelopende pot met afvoergat.',
        model: { type: 'difference', children: [
          { type: 'lathe', points: [[0, 0], [rb, 0], [R, height], [R - wall, height], [rb - wall, wall * 1.5], [0, wall * 1.5]] },
          { type: 'cylinder', r: 5, h: wall * 4, pos: [0, 0, 0] },
        ] },
      };
    },
  },
  {
    id: 'phone',
    name: 'Telefoonstandaard',
    params: [
      { key: 'width', label: 'Breedte (mm)', type: 'number', value: 70 },
    ],
    make: ({ width }) => ({
      name: 'Telefoonstandaard', description: 'Schuine rugsteun, opstaande rand vooraan en een uitsparing voor de kabel.',
      model: { type: 'difference', children: [
        { type: 'extrude', points: [[0, 0], [80, 0], [80, 16], [74, 16], [74, 6], [40, 6], [16, 70], [8, 70], [26, 6], [0, 6]],
          h: width, rot: [90, 0, 0], pos: [-40, width / 2, 0] },
        { type: 'box', size: [12, 14, 14], pos: [37, 0, 13] },
      ] },
    }),
  },
  {
    id: 'box',
    name: 'Doosje met vakken',
    params: [
      { key: 'x', label: 'Lengte (mm)', type: 'number', value: 100 },
      { key: 'y', label: 'Breedte (mm)', type: 'number', value: 60 },
      { key: 'z', label: 'Hoogte (mm)', type: 'number', value: 30 },
      { key: 'cells', label: 'Aantal vakken', type: 'number', value: 3 },
    ],
    make: ({ x, y, z, cells }) => {
      const wall = 1.6, n = Math.max(1, Math.round(cells));
      const inner = (x - wall * (n + 1)) / n;
      return {
        name: 'Doosje met vakken', description: `${n} vakken, wanden van ${wall} mm.`,
        model: { type: 'difference', children: [
          { type: 'roundedbox', size: [x, y, z], radius: 2, pos: [0, 0, z / 2] },
          { type: 'repeat', count: n, offset: [inner + wall, 0, 0],
            child: { type: 'roundedbox', size: [inner, y - wall * 2, z], radius: 1.5, pos: [-x / 2 + wall + inner / 2, 0, z / 2 + wall] } },
        ] },
      };
    },
  },
  {
    id: 'hook',
    name: 'Wandhaak',
    params: [{ key: 'size', label: 'Grootte (mm)', type: 'number', value: 50 }],
    make: ({ size }) => ({
      name: 'Wandhaak', description: 'Haak met twee schroefgaten, plat te printen.',
      model: { type: 'difference', children: [
        { type: 'union', children: [
          { type: 'roundedbox', size: [16, size * 1.4, 5], radius: 2, pos: [0, size * 0.2, 2.5] },
          { type: 'difference', children: [
            { type: 'cylinder', r: size / 3, h: 5, pos: [0, -size * 0.5, 2.5] },
            { type: 'cylinder', r: size / 3 - 6, h: 8, pos: [0, -size * 0.5, 2.5] },
            { type: 'box', size: [size, size, 8], pos: [size / 2, -size * 0.5 + size / 2 - 0.01, 2.5] },
          ] },
        ] },
        { type: 'cylinder', r1: 2, r2: 4, h: 5.2, pos: [0, size * 0.65, 2.5] },
        { type: 'cylinder', r1: 2, r2: 4, h: 5.2, pos: [0, size * 0.25, 2.5] },
      ] },
    }),
  },
  {
    id: 'calib',
    name: 'Kalibratiekubus 20 mm',
    params: [],
    make: () => ({
      name: 'Kalibratiekubus', description: '20 × 20 × 20 mm met X/Y/Z-letters.',
      model: { type: 'difference', children: [
        { type: 'box', size: [20, 20, 20], pos: [0, 0, 10] },
        { type: 'text', text: 'X', size: 8, h: 1, rot: [90, 0, 0], pos: [0, -9.4, 10] },
        { type: 'text', text: 'Y', size: 8, h: 1, rot: [90, 0, 90], pos: [9.4, 0, 10] },
        { type: 'text', text: 'Z', size: 8, h: 1, pos: [0, 0, 19.4] },
      ] },
    }),
  },
];
