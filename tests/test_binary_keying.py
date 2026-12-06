"""Binary keying: bit mapping, frequency, phase and power."""
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]


def test_binary_keying():
    script = r"""
import assert from 'node:assert/strict';
import {binaryKeying} from './course/interactives/binary-keying-model.js';
const near=(a,b)=>assert(Math.abs(a-b)<1e-10,`${a} != ${b}`);
for(const bits of ['00000000','11111111','10110010','00111100']) {
 const result=binaryKeying(bits);
 const [ask,fsk,bpsk]=result.rows;
 for(let j=0;j<8;j++) {
  const one=bits[j]==='1';
  for(let i=0;i<97;i++) {
   const a=ask.segments[j].samples[i],p=bpsk.segments[j].samples[i];
   near(a.value,one?a.reference:0);
   near(p.value,one?p.reference:-p.reference);
  }
  const samples=fsk.segments[j].samples;
  let crossings=0;
  for(let i=1;i<samples.length;i++) if(samples[i-1].value>0 && samples[i].value<=0) crossings++;
  assert.equal(crossings,one?5:3);
  if(j) near(fsk.segments[j-1].samples.at(-1).value,samples[0].value);
  assert.equal(ask.segments[j].samples[0].time,j*4);
  assert.equal(samples.at(-1).time,(j+1)*4);
 }
 const power=row=>row.segments.reduce((sum,s)=>sum+s.samples.slice(0,-1).reduce((a,p)=>a+p.value*p.value,0),0)/(8*96);
 near(power(ask),.5*[...bits].filter(b=>b==='1').length/8);
 near(power(fsk),.5);near(power(bpsk),.5);
}
for(const bad of ['','01','1111111x','111111111']) assert.throws(()=>binaryKeying(bad));
"""
    subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT, check=True)
