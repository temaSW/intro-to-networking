"""Numerical clock-loop invariants and PSD normalization."""
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]


def test_clock_loop_and_spectra():
    script = r"""
import assert from 'node:assert/strict';
import {clockLoopSignals,loopSpectrum} from './course/interactives/clock-loop-model.js';
const near=(a,b,tol=1e-8)=>assert(Math.abs(a-b)<tol,`${a} != ${b}`);
const rate=32, size=16384;
const constant=loopSpectrum(new Float64Array(size*2).fill(2),rate);
const integrate=s=>s.reduce((sum,p)=>sum+p.power,0)*rate/size;
near(integrate(constant),4);
const sine=Float64Array.from({length:size*2},(_,i)=>Math.sin(2*Math.PI*i/rate));
const spectrum=loopSpectrum(sine,rate);
near(integrate(spectrum),.5);
near(spectrum.reduce((a,b)=>a.power>b.power?a:b).frequency,1);
let commonBits;
for(const key of ['nrz','rz','amiRz','hdb','manchester']) {
 const result=clockLoopSignals(key,{count:4096});
 if(commonBits) assert.equal(result.bits,commonBits); else commonBits=result.bits;
 near(result.meanFrequency,1,1e-4);
 const [raw,processed,refs,pd,filtered,clock]=result.signals;
 assert(raw.every(Number.isFinite));
 assert(clock.every(v=>v===-1||v===1));
 assert(pd.every((v,i)=>refs[i] || v===0));
 if(key==='amiRz'||key==='hdb') assert(processed.every((v,i)=>v===Math.abs(raw[i])));
 else assert.deepEqual(processed,raw);
 const mean=filtered.reduce((s,v)=>s+v,0)/filtered.length;
 near(mean,result.detuning/result.gain,1e-4);
 const before=loopSpectrum(pd,rate), after=loopSpectrum(filtered,rate);
 const high=s=>s.filter(p=>p.frequency>.5).reduce((sum,p)=>sum+p.power,0);
 assert(high(after)<high(before)*.01);
 const out=loopSpectrum(clock,rate);
 const peak=out.reduce((a,b)=>a.power>b.power?a:b);
 near(peak.frequency,1);
 // A real first-order filter must match its discrete transfer function.
 const f=.125, a=1-Math.exp(-2*Math.PI*result.filterCutoff/rate);
 const h2=a*a/(1+(1-a)**2-2*(1-a)*Math.cos(2*Math.PI*f/rate));
 const k=Math.round(f*size/rate);
 near(after[k].power/before[k].power,h2,.01);
}
const free=clockLoopSignals('hdb',{count:512,warmup:0,detuning:0});
assert(free.signals[4].every(v=>Math.abs(v)<1e-9));
assert.throws(()=>clockLoopSignals('bad'));
assert.throws(()=>loopSpectrum(new Float64Array(20),32,24));
"""
    subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT, check=True)
