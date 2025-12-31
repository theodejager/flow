
/**
 * Optimized Fluid Solver.
 */
export class FluidSolver {
  size: number;
  dt: number;
  diff: number;
  visc: number;

  s: Float32Array;
  density: Float32Array;
  Vx: Float32Array;
  Vy: Float32Array;
  Vx0: Float32Array;
  Vy0: Float32Array;

  densityR: Float32Array;
  densityG: Float32Array;
  densityB: Float32Array;
  sR: Float32Array;
  sG: Float32Array;
  sB: Float32Array;

  constructor(size: number, diffusion: number, viscosity: number, dt: number) {
    this.size = size;
    this.dt = dt;
    this.diff = diffusion;
    this.visc = viscosity;

    const numCells = size * size;
    this.s = new Float32Array(numCells);
    this.density = new Float32Array(numCells);
    this.Vx = new Float32Array(numCells);
    this.Vy = new Float32Array(numCells);
    this.Vx0 = new Float32Array(numCells);
    this.Vy0 = new Float32Array(numCells);

    this.densityR = new Float32Array(numCells);
    this.densityG = new Float32Array(numCells);
    this.densityB = new Float32Array(numCells);
    this.sR = new Float32Array(numCells);
    this.sG = new Float32Array(numCells);
    this.sB = new Float32Array(numCells);
  }

  IX(x: number, y: number): number {
    if (x < 0) x = 0; else if (x >= this.size) x = this.size - 1;
    if (y < 0) y = 0; else if (y >= this.size) y = this.size - 1;
    return x + y * this.size;
  }

  addDensity(x: number, y: number, amount: number, r: number, g: number, b: number) {
    const idx = this.IX(x, y);
    this.density[idx] += amount;
    this.densityR[idx] += amount * r;
    this.densityG[idx] += amount * g;
    this.densityB[idx] += amount * b;
  }

  addVelocity(x: number, y: number, amountX: number, amountY: number) {
    const idx = this.IX(x, y);
    this.Vx[idx] += amountX;
    this.Vy[idx] += amountY;
  }

  step(iterations: number, fadeSpeed: number) {
    const { visc, diff, dt, Vx, Vy, Vx0, Vy0, densityR, densityG, densityB, sR, sG, sB, size } = this;

    // Velocity
    this.diffuse(1, Vx0, Vx, visc, dt, iterations);
    this.diffuse(2, Vy0, Vy, visc, dt, iterations);
    this.project(Vx0, Vy0, Vx, Vy, iterations);
    this.advect(1, Vx, Vx0, Vx0, Vy0, dt);
    this.advect(2, Vy, Vy0, Vx0, Vy0, dt);
    this.project(Vx, Vy, Vx0, Vy0, iterations);

    // RGB Density
    this.diffuse(0, sR, densityR, diff, dt, iterations);
    this.advect(0, densityR, sR, Vx, Vy, dt);
    this.diffuse(0, sG, densityG, diff, dt, iterations);
    this.advect(0, densityG, sG, Vx, Vy, dt);
    this.diffuse(0, sB, densityB, diff, dt, iterations);
    this.advect(0, densityB, sB, Vx, Vy, dt);

    // Optimized fade loop
    const len = densityR.length;
    for (let i = 0; i < len; i++) {
      densityR[i] *= fadeSpeed;
      densityG[i] *= fadeSpeed;
      densityB[i] *= fadeSpeed;
    }
  }

  private diffuse(b: number, x: Float32Array, x0: Float32Array, diff: number, dt: number, iter: number) {
    const a = dt * diff * (this.size - 2) * (this.size - 2);
    this.lin_solve(b, x, x0, a, 1 + 6 * a, iter);
  }

  private lin_solve(b: number, x: Float32Array, x0: Float32Array, a: number, c: number, iter: number) {
    const cRecip = 1.0 / c;
    const N = this.size;
    for (let k = 0; k < iter; k++) {
      for (let j = 1; j < N - 1; j++) {
        const row = j * N;
        for (let i = 1; i < N - 1; i++) {
          const idx = row + i;
          x[idx] = (x0[idx] + a * (x[idx + 1] + x[idx - 1] + x[idx + N] + x[idx - N])) * cRecip;
        }
      }
      this.set_bnd(b, x);
    }
  }

  private project(velocX: Float32Array, velocY: Float32Array, p: Float32Array, div: Float32Array, iter: number) {
    const N = this.size;
    const h = 1.0 / N;
    for (let j = 1; j < N - 1; j++) {
      const row = j * N;
      for (let i = 1; i < N - 1; i++) {
        const idx = row + i;
        div[idx] = -0.5 * h * (velocX[idx + 1] - velocX[idx - 1] + velocY[idx + N] - velocY[idx - N]);
        p[idx] = 0;
      }
    }
    this.set_bnd(0, div);
    this.set_bnd(0, p);
    this.lin_solve(0, p, div, 1, 4, iter);

    for (let j = 1; j < N - 1; j++) {
      const row = j * N;
      for (let i = 1; i < N - 1; i++) {
        const idx = row + i;
        velocX[idx] -= 0.5 * (p[idx + 1] - p[idx - 1]) * N;
        velocY[idx] -= 0.5 * (p[idx + N] - p[idx - N]) * N;
      }
    }
    this.set_bnd(1, velocX);
    this.set_bnd(2, velocY);
  }

  private advect(b: number, d: Float32Array, d0: Float32Array, velocX: Float32Array, velocY: Float32Array, dt: number) {
    const N = this.size;
    const dt0 = dt * (N - 2);
    for (let j = 1; j < N - 1; j++) {
      const row = j * N;
      for (let i = 1; i < N - 1; i++) {
        const idx = row + i;
        let x = i - dt0 * velocX[idx];
        let y = j - dt0 * velocY[idx];

        if (x < 0.5) x = 0.5; if (x > N - 1.5) x = N - 1.5;
        if (y < 0.5) y = 0.5; if (y > N - 1.5) y = N - 1.5;

        const i0 = x | 0;
        const i1 = i0 + 1;
        const j0 = y | 0;
        const j1 = j0 + 1;

        const s1 = x - i0;
        const s0 = 1.0 - s1;
        const t1 = y - j0;
        const t0 = 1.0 - t1;

        d[idx] = s0 * (t0 * d0[i0 + j0 * N] + t1 * d0[i0 + j1 * N]) +
                 s1 * (t0 * d0[i1 + j0 * N] + t1 * d0[i1 + j1 * N]);
      }
    }
    this.set_bnd(b, d);
  }

  private set_bnd(b: number, x: Float32Array) {
    const N = this.size;
    for (let i = 1; i < N - 1; i++) {
      x[i] = b === 2 ? -x[i + N] : x[i + N];
      x[i + (N - 1) * N] = b === 2 ? -x[i + (N - 2) * N] : x[i + (N - 2) * N];
    }
    for (let j = 1; j < N - 1; j++) {
      x[j * N] = b === 1 ? -x[1 + j * N] : x[1 + j * N];
      x[(N - 1) + j * N] = b === 1 ? -x[(N - 2) + j * N] : x[(N - 2) + j * N];
    }
    x[0] = 0.5 * (x[1] + x[N]);
    x[(N - 1) * N] = 0.5 * (x[1 + (N - 1) * N] + x[(N - 2) * N]);
    x[N - 1] = 0.5 * (x[N - 2] + x[2 * N - 1]);
    x[N * N - 1] = 0.5 * (x[N * N - 2] + x[N * N - N - 1]);
  }

  reset() {
    this.densityR.fill(0);
    this.densityG.fill(0);
    this.densityB.fill(0);
    this.Vx.fill(0);
    this.Vy.fill(0);
  }
}
