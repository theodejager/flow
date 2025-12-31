
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { FluidSolver } from './fluidSolver.ts';
import { SimulationConfig } from './types.ts';

const INITIAL_CONFIG: SimulationConfig = {
  iterations: 12, 
  dt: 0.15,
  diff: 0.00001, 
  visc: 0.00001, 
  resolution: 128, 
  splatRadius: 1.8, 
  splatStrength: 150,
  colorSpeed: 0.05, 
  fadeSpeed: 0.94 
};

const App: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const solverRef = useRef<FluidSolver | null>(null);
  const [config, setConfig] = useState<SimulationConfig>(INITIAL_CONFIG);
  const [showControls, setShowControls] = useState(false);
  const mouseRef = useRef({ x: 0, y: 0, px: 0, py: 0, down: false });
  const requestRef = useRef<number>(0);
  const hueRef = useRef(0);

  useEffect(() => {
    solverRef.current = new FluidSolver(
      config.resolution,
      config.diff,
      config.visc,
      config.dt
    );
    offscreenCanvasRef.current = document.createElement('canvas');
    offscreenCanvasRef.current.width = config.resolution;
    offscreenCanvasRef.current.height = config.resolution;
    
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [config.resolution]);

  useEffect(() => {
    const handleResize = () => {
      if (canvasRef.current) {
        canvasRef.current.width = window.innerWidth;
        canvasRef.current.height = window.innerHeight;
      }
    };
    window.addEventListener('resize', handleResize);
    handleResize();
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const hslToRgb = (h: number, s: number, l: number) => {
    let r, g, b;
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const hue2rgb = (t: number) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1/6) return p + (q - p) * 6 * t;
      if (t < 1/2) return q;
      if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
      return p;
    };
    r = hue2rgb(h + 1/3);
    g = hue2rgb(h);
    b = hue2rgb(h - 1/3);
    return [r, g, b];
  };

  const animate = useCallback(() => {
    if (!canvasRef.current || !solverRef.current || !offscreenCanvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d', { alpha: false });
    const offCtx = offscreenCanvasRef.current.getContext('2d', { alpha: false });
    if (!ctx || !offCtx) return;

    const solver = solverRef.current;
    const N = solver.size;
    const cw = canvasRef.current.width;
    const ch = canvasRef.current.height;
    const scaleX = cw / N;
    const scaleY = ch / N;

    const { x, y, px, py } = mouseRef.current;
    const gridX = Math.floor(x / scaleX);
    const gridY = Math.floor(y / scaleY);
    const gridPX = Math.floor(px / scaleX);
    const gridPY = Math.floor(py / scaleY);
    
    const dx = (gridX - gridPX) * 5;
    const dy = (gridY - gridPY) * 5;
    const moving = Math.abs(dx) > 0.05 || Math.abs(dy) > 0.05;

    hueRef.current = (hueRef.current + config.colorSpeed * 0.1) % 1;

    if (moving || mouseRef.current.down) {
      const secondaryHue = (hueRef.current + 0.3) % 1;
      const [r1, g1, b1] = hslToRgb(hueRef.current, 1, 0.5);
      const [r2, g2, b2] = hslToRgb(secondaryHue, 1, 0.5);
      
      const radius = mouseRef.current.down ? config.splatRadius * 2.5 : config.splatRadius;
      const strength = mouseRef.current.down ? config.splatStrength * 4 : config.splatStrength;

      const rCeil = Math.ceil(radius);
      for (let i = -rCeil; i <= rCeil; i++) {
        for (let j = -rCeil; j <= rCeil; j++) {
          const distSq = i * i + j * j;
          if (distSq <= radius * radius) {
            const weight = 1.0 - Math.sqrt(distSq) / radius;
            const tx = gridX + i;
            const ty = gridY + j;
            
            const mix = 0.5 + 0.5 * Math.sin(Date.now() * 0.01 + tx * 0.15);
            solver.addDensity(tx, ty, strength * weight, r1 * mix + r2 * (1-mix), g1 * mix + g2 * (1-mix), b1 * mix + b2 * (1-mix));
            solver.addVelocity(tx, ty, dx * weight * 0.8, dy * weight * 0.8);
          }
        }
      }
    }

    solver.visc = config.visc;
    solver.diff = config.diff;
    solver.step(config.iterations, config.fadeSpeed);

    const imgData = offCtx.createImageData(N, N);
    const pixelData = imgData.data;
    const exposure = 2.0;

    for (let idx = 0; idx < N * N; idx++) {
      const pIdx = idx << 2;
      const dr = solver.densityR[idx] * exposure;
      const dg = solver.densityG[idx] * exposure;
      const db = solver.densityB[idx] * exposure;
      
      pixelData[pIdx]     = dr > 1 ? 255 : dr * 255;
      pixelData[pIdx + 1] = dg > 1 ? 255 : dg * 255;
      pixelData[pIdx + 2] = db > 1 ? 255 : db * 255;
      pixelData[pIdx + 3] = 255; 
    }
    offCtx.putImageData(imgData, 0, 0);

    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(offscreenCanvasRef.current, 0, 0, cw, ch);

    mouseRef.current.px = mouseRef.current.x;
    mouseRef.current.py = mouseRef.current.y;

    requestRef.current = requestAnimationFrame(animate);
  }, [config]);

  useEffect(() => {
    requestRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(requestRef.current);
  }, [animate]);

  const resetSimulation = () => solverRef.current?.reset();

  const ControlGroup = ({ label, min, max, step, value, onChange, color }: any) => (
    <div className="mb-4">
      <div className="flex justify-between items-center mb-1">
        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">{label}</label>
        <span className={`text-[10px] font-mono ${color}`}>{typeof value === 'number' && value < 1 && value > 0 ? value.toFixed(5) : value}</span>
      </div>
      <input
        type="range" min={min} max={max} step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className={`w-full h-1 bg-white/10 rounded-full appearance-none cursor-pointer accent-current ${color}`}
      />
    </div>
  );

  return (
    <div className="relative w-full h-screen bg-[#010101] overflow-hidden select-none">
      <canvas
        ref={canvasRef}
        onMouseMove={(e) => {
          mouseRef.current.x = e.clientX;
          mouseRef.current.y = e.clientY;
        }}
        onMouseDown={() => { mouseRef.current.down = true; }}
        onMouseUp={() => { mouseRef.current.down = false; }}
        onTouchMove={(e) => {
          const touch = e.touches[0];
          mouseRef.current.x = touch.clientX;
          mouseRef.current.y = touch.clientY;
        }}
        onTouchStart={() => { mouseRef.current.down = true; }}
        onTouchEnd={() => { mouseRef.current.down = false; }}
        className="w-full h-full cursor-none"
      />

      <div className="absolute top-6 left-8 text-white pointer-events-none z-10">
        <h1 className="text-2xl font-black tracking-[0.2em] text-white/90">
          FLOW<span className="text-indigo-500 animate-pulse">.</span>
        </h1>
        <p className="text-[9px] font-bold text-gray-500 tracking-[0.3em] uppercase opacity-60">High Performance Fluid</p>
      </div>

      <div className="absolute bottom-8 right-8 flex items-center space-x-3 z-30">
        <button
          onClick={() => setShowControls(!showControls)}
          className={`backdrop-blur-xl p-3.5 rounded-2xl border border-white/10 transition-all duration-300 shadow-2xl ${showControls ? 'bg-indigo-500/20 border-indigo-500/50 text-indigo-300' : 'bg-white/5 text-white/70 hover:bg-white/10'}`}
        >
          <i className={`fas ${showControls ? 'fa-times' : 'fa-sliders-h'} text-sm`}></i>
        </button>
        <button
          onClick={resetSimulation}
          className="bg-white/5 hover:bg-red-500/20 backdrop-blur-xl text-white/70 p-3.5 rounded-2xl border border-white/10 transition-all shadow-2xl"
          title="Reset Simulation"
        >
          <i className="fas fa-sync-alt text-sm"></i>
        </button>
      </div>

      {showControls && (
        <div className="absolute top-24 right-8 w-72 bg-black/60 backdrop-blur-3xl border border-white/10 p-6 rounded-3xl text-white shadow-[0_20px_50px_rgba(0,0,0,0.5)] animate-in fade-in slide-in-from-right-8 duration-300 z-20 max-h-[calc(100vh-160px)] overflow-y-auto no-scrollbar">
          <h2 className="text-xs font-black tracking-widest uppercase mb-6 text-indigo-400 flex items-center">
            <i className="fas fa-cog mr-2"></i> Configuration
          </h2>
          
          <ControlGroup 
            label="Resolution" min="64" max="256" step="32" value={config.resolution} 
            onChange={(v: number) => setConfig({...config, resolution: v})} color="text-blue-400"
          />
          
          <ControlGroup 
            label="Physics Iterations" min="4" max="40" step="2" value={config.iterations} 
            onChange={(v: number) => setConfig({...config, iterations: v})} color="text-indigo-400"
          />

          <ControlGroup 
            label="Decay / Persistence" min="0.85" max="0.99" step="0.005" value={config.fadeSpeed} 
            onChange={(v: number) => setConfig({...config, fadeSpeed: v})} color="text-purple-400"
          />

          <ControlGroup 
            label="Impact Radius" min="0.5" max="8.0" step="0.1" value={config.splatRadius} 
            onChange={(v: number) => setConfig({...config, splatRadius: v})} color="text-pink-400"
          />

          <ControlGroup 
            label="Color Velocity" min="10" max="1000" step="10" value={config.splatStrength} 
            onChange={(v: number) => setConfig({...config, splatStrength: v})} color="text-rose-400"
          />

          <ControlGroup 
            label="Color Cycle Speed" min="0.01" max="0.3" step="0.01" value={config.colorSpeed} 
            onChange={(v: number) => setConfig({...config, colorSpeed: v})} color="text-orange-400"
          />

          <ControlGroup 
            label="Viscosity (Thick)" min="0.000001" max="0.001" step="0.00001" value={config.visc} 
            onChange={(v: number) => setConfig({...config, visc: v})} color="text-teal-400"
          />

          <ControlGroup 
            label="Diffusion (Spread)" min="0.000001" max="0.001" step="0.00001" value={config.diff} 
            onChange={(v: number) => setConfig({...config, diff: v})} color="text-emerald-400"
          />

          <div className="pt-4 border-t border-white/5">
            <div className="flex items-center justify-center space-x-2 opacity-30">
              <span className="h-1 w-1 bg-white rounded-full"></span>
              <span className="h-1 w-1 bg-white rounded-full"></span>
              <span className="h-1 w-1 bg-white rounded-full"></span>
            </div>
            <p className="text-[8px] text-gray-500 text-center mt-3 uppercase tracking-widest font-bold">
              Stable Fluids Engine v2.1
            </p>
          </div>
        </div>
      )}

      <div className="absolute inset-0 pointer-events-none shadow-[inset_0_0_200px_rgba(0,0,0,0.9)]"></div>
      
      <div 
        className="fixed w-6 h-6 border-2 border-white/20 rounded-full pointer-events-none z-50 mix-blend-difference"
        style={{ 
          left: mouseRef.current.x, 
          top: mouseRef.current.y, 
          transform: 'translate(-50%, -50%) scale(' + (mouseRef.current.down ? 2 : 1) + ')',
          transition: 'transform 0.1s ease-out'
        }}
      ></div>
    </div>
  );
};

export default App;
