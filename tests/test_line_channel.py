"""Physical invariants of the live line-code/channel comparison."""
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]


def test_periods_spectra_and_channel_response():
    script = r"""
import assert from 'node:assert/strict';
import {CODE_TITLES, periodicCode, codeHarmonics, codeMetrics, lineTransfer, channelTrace, lineExperiment} from './course/interactives/line-channel-model.js';
const near = (a, b, tolerance = 1e-10) => assert(Math.abs(a-b) < tolerance, `${a} != ${b}`);
const constant = codeHarmonics(periodicCode('1111', 'nrz'), {ideal:true});
near(constant[0].amplitude, 1);
assert(constant.slice(1).every(line => line.amplitude < 1e-12));
const square = codeHarmonics(periodicCode('1', 'amiNrz'), {ideal:true});
near(square.find(line => line.frequency === .5).amplitude, 4/Math.PI);
near(codeMetrics(periodicCode('111000000000','nrz')).dc, .25);
near(codeMetrics(periodicCode('111000000000','rz')).dc, .125);
assert.equal(codeMetrics(periodicCode('000','nrz')).longestGap, Infinity);
near(lineTransfer(.8, {high:.8}).magnitude, 1/Math.sqrt(2));
near(lineTransfer(0, {low:.12}).magnitude, 0);
near(lineTransfer(0, {low:0}).magnitude, 1);
for (const bits of ['1','0','111000000000','101010101010','101100001011101000111000','1'.repeat(32)]) {
  for (const key of Object.keys(CODE_TITLES)) {
    const code = periodicCode(bits, key), metrics = codeMetrics(code);
    if (['amiNrz','amiRz','hdb','manchester'].includes(key)) near(metrics.dc, 0);
    if (key === 'manchester') assert(metrics.longestGap <= 1);
    if (key === 'hdb') assert(metrics.longestGap <= 3.5);
    for (const config of [{ideal:true},{high:.25,low:0},{high:4,low:.2},{high:.8,low:.01}]) {
      const trace = channelTrace(code, config, code.periodBits);
      near(trace.initialState.fast, trace.finalState.fast);
      near(trace.initialState.slow, trace.finalState.slow);
      assert(trace.points.every(point => Number.isFinite(point.received) && Math.abs(point.received) <= 2.001));
      if (config.ideal) assert(trace.points.every(point => point.received === point.transmitted));
      for (const line of codeHarmonics(code,config)) {
        assert(line.amplitude < 1.4);
        assert(line.receivedAmplitude <= line.amplitude + 1e-10);
      }
    }
  }
}
// Independently integrate the time-domain output; it must match Ck * H(k/T).
for (const key of ['nrz','amiNrz','manchester']) {
  const code = periodicCode('111000000000', key);
  for (const config of [{high:.35,low:0},{high:4,low:.12}]) {
    const points = channelTrace(code,config,code.periodBits,1024).points.slice(0,-1);
    for (const line of codeHarmonics(code,config).slice(0,18)) {
      let real = 0, imaginary = 0;
      for (const point of points) {
        const phase = 2*Math.PI*line.frequency*point.time;
        real += point.received*Math.cos(phase)/points.length;
        imaginary -= point.received*Math.sin(phase)/points.length;
      }
      const h = lineTransfer(line.frequency,config);
      near(real, line.real*h.real-line.imaginary*h.imaginary, 1e-5);
      near(imaginary, line.real*h.imaginary+line.imaginary*h.real, 1e-5);
    }
  }
}
const narrow = lineExperiment('111000000000',['nrz','rz'],{high:.35});
const peak = row => Math.max(...row.trace.points.map(point => point.received));
assert(peak(narrow.rows[1]) < peak(narrow.rows[0]));
const hp = lineExperiment('111000000000',['nrz'],{high:4,low:.12}).rows[0];
assert(hp.trace.points[8].received > hp.trace.points[88].received);
assert.throws(()=>periodicCode('','nrz'),RangeError);
assert.throws(()=>periodicCode('1','unknown'),RangeError);
assert.throws(()=>lineTransfer(1,{high:0}),RangeError);
"""
    result = subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT,
                            text=True, capture_output=True, check=False)
    assert result.returncode == 0, result.stderr


def test_long_bit_packets_fft_power_and_time_window():
    script = r"""
import assert from 'node:assert/strict';
import {randomBitPacket, packetCode, packetSpectrum, packetMetrics, packetExperiment} from './course/interactives/line-channel-model.js';
const near=(a,b,tol=1e-9)=>assert(Math.abs(a-b)<tol,`${a} != ${b}`);
const bits=randomBitPacket();
assert.equal(bits.length,4096);
assert.equal(bits,randomBitPacket());
assert.notEqual(bits,randomBitPacket({seed:43}));
const large=randomBitPacket({count:16384});
assert.equal(large.length,16384);
assert.equal(packetCode(large,'hdb').levels.length,32768);
const largeSpectrum=packetSpectrum(packetCode(large,'nrz'));
assert(largeSpectrum[0].power>100*largeSpectrum.find(line=>line.frequency===.5).power);
const ones=s=>[...s].filter(b=>b==='1').length/s.length;
assert(Math.abs(ones(bits)-.5)<.03);
assert(ones(randomBitPacket({ones:.1}))<.15);
assert(ones(randomBitPacket({ones:.9}))>.85);
assert(packetMetrics(packetCode(randomBitPacket({runFactor:8}),'nrz')).longestGap>packetMetrics(packetCode(bits,'nrz')).longestGap*2);
const dc=packetSpectrum(packetCode('1'.repeat(4096),'nrz'));
assert(dc[0].power>300);
near(dc.reduce((sum,line)=>sum+line.power,0)/512,1,.005);
const rz=packetSpectrum(packetCode('1'.repeat(4096),'rz'));
assert(rz.find(line=>line.frequency===1).power>50);
for (const key of ['nrz','rz','amiNrz','hdb','manchester']) {
  const code=packetCode(bits,key), spectrum=packetSpectrum(code);
  assert(spectrum.every(line=>Number.isFinite(line.power)&&line.power>=0));
  const meanSquare=code.levels.reduce((sum,x)=>sum+x*x,0)/code.levels.length;
  const integrated=spectrum.reduce((sum,line)=>sum+line.power,0)/512;
  assert(Math.abs(integrated-meanSquare)<.12*meanSquare+.01,`${key}: integrated power ${integrated}, mean square ${meanSquare}`);
  for (const frequency of [0,.125,.5,1.25,2.25,3.75]) {
    let power=0, windows=0;
    for(let start=0;start+1024<=code.levels.length;start+=512) {
      let re=0,im=0,energy=0;
      for(let i=0;i<1024;i++) {
        const weight=.5-.5*Math.cos(2*Math.PI*i/1024);
        const phase=2*Math.PI*frequency*i/2;
        re+=code.levels[start+i]*weight*Math.cos(phase);
        im-=code.levels[start+i]*weight*Math.sin(phase);
        energy+=weight*weight;
      }
      power+=(re*re+im*im)/energy; windows++;
    }
    const sinc=frequency===0?1:Math.sin(Math.PI*frequency/2)/(Math.PI*frequency/2);
    near(spectrum.find(line=>line.frequency===frequency).power,power/windows*sinc*sinc*(frequency===0?.5:1),1e-8);
  }
}
const a=packetExperiment(bits,['nrz','rz'],{high:.8},0);
const b=packetExperiment(bits,['nrz','rz'],{high:.8},4072,a.source);
assert.notEqual(a.bits,b.bits);
assert.equal(b.bits,bits.slice(4072));
for(let i=0;i<2;i++) {
  assert.deepEqual(a.rows[i].spectrum,b.rows[i].spectrum);
  assert.deepEqual(b.rows[i].displayLevels,b.rows[i].levels.slice(8144));
  assert(a.rows[i].spectrum.every(line=>line.receivedPower<=line.power+1e-10));
}
"""
    result = subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT,
                            text=True, capture_output=True, check=False)
    assert result.returncode == 0, result.stderr


def test_hdb3_half_bit_marks_and_rectified_clock_component():
    script = r"""
import assert from 'node:assert/strict';
import {lineCodes} from './course/interactives/companding-line-model.js';
import {randomBitPacket,packetCode,packetSpectrum} from './course/interactives/line-channel-model.js';
const symbols=lineCodes('111000000000').hdb;
assert.equal(symbols.filter(cell=>cell.marker==='V').length,2);
assert(symbols.every(cell=>cell.halves[0]===cell.level && cell.halves[1]===0));
const code=packetCode(randomBitPacket({count:16384}),'hdb');
assert(code.levels.every((level,i)=>i%2===0 || level===0));
const source=packetSpectrum(code);
const rectified=packetSpectrum({...code,levels:code.levels.map(Math.abs)});
const at=(s,f)=>s.find(line=>line.frequency===f).power;
// Clock extraction uses a nonlinear transformation, not a fabricated raw line.
assert(at(rectified,1)>10000*at(source,1));
assert(at(rectified,1)>100*at(rectified,.900390625));
assert(at(source,1)<at(source,.900390625));
"""
    result = subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT,
                            text=True, capture_output=True, check=False)
    assert result.returncode == 0, result.stderr


def test_clock_recovery_references_and_holdover():
    script = r"""
import assert from 'node:assert/strict';
import {CLOCK_CODES, CLOCK_BITS, clockRecovery} from './course/interactives/clock-recovery-model.js';
const near = (a,b) => assert(Math.abs(a-b)<1e-9, `${a} != ${b}`);
const zeros = '0'.repeat(24);
for (const key of ['nrz','rz','amiRz']) {
  const row = clockRecovery(key, zeros);
  assert.equal(row.references.length,0);
  near(row.error.at(-1).value,.48);
  row.ticks.forEach((time,i)=>near(time,i/1.02));
}
const rz = clockRecovery('rz'), ami = clockRecovery('amiRz');
assert.deepEqual(rz.references, ami.references);
assert.deepEqual(clockRecovery('nrz','11111111').references, []);
assert.deepEqual(clockRecovery('rz','11111111').references, [1,2,3,4,5,6,7]);
for (const key of CLOCK_CODES) {
 const row = clockRecovery(key);
 assert(row.ticks.every((t,i)=>t>=0 && t<CLOCK_BITS.length && (!i || t>row.ticks[i-1])));
 const perfect = clockRecovery(key,CLOCK_BITS,0);
 assert.deepEqual(perfect.ticks,Array.from({length:24},(_,i)=>i));
 if (key==='hdb') {
  assert(row.segments.every(s=>s.to-s.from<=4));
  assert(row.error.every(p=>p.value<=.080000001));
  assert(row.code.markers.some(Boolean));
 }
 if (key==='manchester') {
  assert.deepEqual(row.references,Array.from({length:24},(_,i)=>i+.5));
  assert(row.error.every(p=>p.value<=.020000001));
 }
}
// Event times independently satisfy phase = reference + 1.02*(t-reference).
for (const key of CLOCK_CODES) {
 const row=clockRecovery(key);
 for (const t of row.ticks.slice(1)) {
  const ref = [0,...row.references].filter(r=>r<t).at(-1);
  const phase=ref+1.02*(t-ref);
  near(phase,Math.round(phase));
 }
}
assert.throws(()=>clockRecovery('bad'));
assert.throws(()=>clockRecovery('nrz','01',NaN));
"""
    subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT, check=True)
