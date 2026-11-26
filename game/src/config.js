export const METERS_TO_FEET = 3.28084;
export const MPS_TO_KNOTS = 1.94384;
export const MPS_TO_FPM = 196.8504;

export const AIRCRAFT_SPEC = {
  baseThrust: 44.0,
  cruiseSpeed: 58.0,
  maxSpeed: 84.0,
  stallSpeed: 22.5,
  flapStallRelief: 5.5,
  baseDrag: 0.0085,
  inducedDrag: 0.014,
  flapDrag: 0.011,
  wingLift: 0.029,
  flapLift: 0.013,
  gravity: 16.5,
  fuelBurnPerSec: 0.24,
  baseWaterCap: 100,
  baseHullMax: 100,
};

export const FLAP_STAGES = [0, 15, 30];

export const MISSIONS = [
  {
    id: 'ring-run',
    num: '01',
    title: 'Sea-Arch Express',
    badge: 'GOLDEN',
    subtitle: '8 aerial rings • 8 KT breeze',
    weather: 'golden',
    rewardCr: 450,
    timeLimit: 180,
  },
  {
    id: 'wildfire-drop',
    num: '02',
    title: 'Monte Pino Wildfire',
    badge: 'FIRE',
    subtitle: 'Seawater scoop & ridge drops • 10 KT',
    weather: 'golden',
    rewardCr: 580,
    timeLimit: 210,
  },
  {
    id: 'storm-mail',
    num: '03',
    title: 'Twilight Squall Approach',
    badge: 'STORM',
    subtitle: 'PAPI buoy approach • 18 KT XWIND',
    weather: 'storm',
    rewardCr: 680,
    timeLimit: 160,
  },
  {
    id: 'harbor-mail',
    num: '04',
    title: 'Adriatic Harbor Mail',
    badge: 'DUSK',
    subtitle: 'Island hop & quay delivery • 12 KT',
    weather: 'golden',
    rewardCr: 520,
    timeLimit: 170,
  },
];

export const UPGRADES = [
  { id: 'radial-turbo', name: 'Radial Turbo II', detail: '+18% Climb & Cruise Thrust', cost: 420, maxLevel: 3 },
  { id: 'reinforced-floats', name: 'Reinforced Floats', detail: '+25 Hull & Rough-Sea Tolerance', cost: 360, maxLevel: 3 },
  { id: 'pressurized-tank', name: '400L Water Tank', detail: '+40% Water Cap & Fast Scoop', cost: 400, maxLevel: 3 },
];
