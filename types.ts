
export interface SimulationConfig {
  iterations: number;
  dt: number;
  diff: number;
  visc: number;
  resolution: number;
  splatRadius: number;
  splatStrength: number;
  colorSpeed: number;
  fadeSpeed: number;
}

export enum InteractionMode {
  ADD_FORCE = 'ADD_FORCE',
  ADD_DENSITY = 'ADD_DENSITY',
  BOTH = 'BOTH'
}
