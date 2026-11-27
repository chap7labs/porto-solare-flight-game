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

export const AIRFRAMES = [
  { id: 'mail', name: 'S-24 ADRIATIC MAIL', badge: 'MAIL', detail: 'Balanced • 100L Tank', thrustMul: 1.0, hullBonus: 0, tankBonus: 0, primary: [0.88, 0.16, 0.12], trim: [0.96, 0.91, 0.80] },
  { id: 'firebomber', name: 'S-24 FIREBOMBER', badge: 'FIREBOMBER', detail: '+80L Tank • +20 Hull', thrustMul: 0.96, hullBonus: 20, tankBonus: 80, primary: [0.96, 0.34, 0.08], trim: [1.0, 0.86, 0.24] },
  { id: 'corsa', name: 'S-24 CORSA RACER', badge: 'CORSA', detail: '+16% Thrust • Agile', thrustMul: 1.16, hullBonus: -10, tankBonus: -20, primary: [0.12, 0.32, 0.72], trim: [0.95, 0.82, 0.42] },
];

export const MISSIONS = [
  { id: 'ring-run', num: '01', title: 'Sea-Arch Express', badge: 'GOLDEN', subtitle: '8 aerial rings • 8 KT breeze', weather: 'golden', rewardCr: 450, timeLimit: 180 },
  { id: 'wildfire-drop', num: '02', title: 'Monte Pino Wildfire', badge: 'FIRE', subtitle: 'Seawater scoop & ridge drops • 10 KT', weather: 'golden', rewardCr: 580, timeLimit: 210 },
  { id: 'storm-mail', num: '03', title: 'Twilight Squall PAPI', badge: 'STORM', subtitle: 'PAPI buoy approach • 18 KT XWIND', weather: 'storm', rewardCr: 680, timeLimit: 160 },
  { id: 'harbor-mail', num: '04', title: 'Adriatic Harbor Mail', badge: 'DUSK', subtitle: 'Island hop & quay delivery • 12 KT', weather: 'golden', rewardCr: 520, timeLimit: 170 },
  { id: 'canyon-slalom', num: '05', title: 'Lighthouse Canyon Slalom', badge: 'SLALOM', subtitle: 'Low-level cliff slalom • 11 KT', weather: 'golden', rewardCr: 610, timeLimit: 165 },
  { id: 'dawn-scoop', num: '06', title: 'Dawn Fog Scoop', badge: 'SCOOP', subtitle: 'Rapid twin water scoops • 9 KT', weather: 'golden', rewardCr: 560, timeLimit: 195 },
  { id: 'mistral-rescue', num: '07', title: 'Mistral Crosswind Rescue', badge: 'RESCUE', subtitle: 'Outer reef mail drop • 16 KT', weather: 'storm', rewardCr: 740, timeLimit: 175 },
  { id: 'grand-circuit', num: '08', title: 'Grand Adriatic Circuit', badge: 'CHAMP', subtitle: 'Full 8-gate + harbor splash • 14 KT', weather: 'golden', rewardCr: 880, timeLimit: 240 },
];

export const UPGRADES = [
  { id: 'radial-turbo', name: 'Radial Turbo II', detail: '+18% Climb & Cruise Thrust', cost: 420, maxLevel: 3 },
  { id: 'reinforced-floats', name: 'Reinforced Floats', detail: '+25 Hull & Rough-Sea Tolerance', cost: 360, maxLevel: 3 },
  { id: 'pressurized-tank', name: '400L Water Tank', detail: '+40% Water Cap & Fast Scoop', cost: 400, maxLevel: 3 },
];
