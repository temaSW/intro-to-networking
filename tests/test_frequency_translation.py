"""Sampled frequency translation and exact-length DFT normalization."""
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]


def test_frequency_translation():
    script = r"""
import assert from 'node:assert/strict';
import {frequencyTranslation,recordSpectrum,SAMPLE_RATE} from './course/interactives/frequency-translation-model.js';
const near=(a,b,tol=1e-8)=>assert(Math.abs(a-b)<tol,`${a} != ${b}`);
const n=SAMPLE_RATE;
for(const fc of [500,1000,1550,2000]) {
 const result=frequencyTranslation(fc);
 assert.equal(result.samples.length,44100);
 near(result.samples.at(-1).time,1-1/44100);
 near(result.upper-result.lower,400);
 assert.deepEqual(result.spectrum.map(p=>p.frequency),[fc-200,fc-100,fc+100,fc+200]);
 result.spectrum.forEach(p=>near(p.amplitude,.5));
 near(result.inputSpectrum[100].amplitude,1);near(result.inputSpectrum[200].amplitude,1);
 for(const point of result.samples) {
  const expected=Math.sin(2*Math.PI*100*point.time)+Math.sin(2*Math.PI*200*point.time);
  near(point.baseband,expected);
  near(point.transmitted,point.baseband*point.oscillator);
  const reconstructed=[100,200].reduce((sum,f)=>sum+.5*Math.sin(2*Math.PI*(f+fc)*point.time)+.5*Math.sin(2*Math.PI*(f-fc)*point.time),0);
  near(point.transmitted,reconstructed);
 }
 // Direct DFT, independent of the Bluestein transform.
 for(const f of [0,fc-200,fc-100,fc,fc+100,fc+200,2500]) {
  let re=0,im=0;
  for(const p of result.samples) {re+=p.transmitted*Math.cos(2*Math.PI*f*p.time);im-=p.transmitted*Math.sin(2*Math.PI*f*p.time);}
  near(result.outputSpectrum[f].amplitude,Math.hypot(re,im)/n*(f===0?1:2));
 }
 const spectralPower=result.outputSpectrum.reduce((sum,p)=>sum+p.amplitude**2*(p.frequency===0||p.frequency===n/2?1:.5),0);
 const timePower=result.samples.reduce((sum,p)=>sum+p.transmitted**2,0)/n;
 near(spectralPower,timePower);near(timePower,.5);
 near(result.outputSpectrum[fc].amplitude,0);
}
const dc=recordSpectrum(new Float64Array(n).fill(2));near(dc[0].amplitude,2);
assert(dc.slice(1).every(p=>p.amplitude<1e-8));
const nyquist=recordSpectrum(Float64Array.from({length:n},(_,i)=>i%2?-1:1));
near(nyquist[n/2].amplitude,1);
for(const bad of [0,499,2001,NaN,Infinity,1000.5]) assert.throws(()=>frequencyTranslation(bad));
assert.throws(()=>recordSpectrum(new Float64Array(1024)));
"""
    subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT, check=True)
