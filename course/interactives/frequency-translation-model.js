import {fft} from './line-channel-model.js';

export const SAMPLE_RATE = 44100;
export const BASEBAND_TONES = [{frequency: 100, amplitude: 1}, {frequency: 200, amplitude: 1}];
const n = SAMPLE_RATE, fftSize = 131072;
const cosine = Float64Array.from({length:n}, (_,i)=>Math.cos(Math.PI*(i*i % (2*n))/n));
const sine = Float64Array.from({length:n}, (_,i)=>Math.sin(Math.PI*(i*i % (2*n))/n));
const kernelReal = new Float64Array(fftSize), kernelImaginary = new Float64Array(fftSize);
for(let i=0;i<n;i++) {
  kernelReal[i]=cosine[i]; kernelImaginary[i]=sine[i];
  if(i) {kernelReal[fftSize-i]=cosine[i];kernelImaginary[fftSize-i]=sine[i];}
}
fft(kernelReal,kernelImaginary);

// Bluestein: exact 44100-point DFT via a radix-2 convolution. The
// convolution padding does not change the 1 Hz analysis grid.
export function recordSpectrum(signal) {
  if(signal.length!==n) throw new RangeError('One second at 44100 Hz required');
  const real=new Float64Array(fftSize), imaginary=new Float64Array(fftSize);
  for(let i=0;i<n;i++) {real[i]=signal[i]*cosine[i];imaginary[i]=-signal[i]*sine[i];}
  fft(real,imaginary);
  for(let i=0;i<fftSize;i++) {
    const re=real[i]*kernelReal[i]-imaginary[i]*kernelImaginary[i];
    imaginary[i]=-(real[i]*kernelImaginary[i]+imaginary[i]*kernelReal[i]);
    real[i]=re;
  }
  fft(real,imaginary);
  return Array.from({length:n/2+1},(_,k)=>{
    const re=(real[k]*cosine[k]-imaginary[k]*sine[k])/fftSize;
    const im=(-imaginary[k]*cosine[k]-real[k]*sine[k])/fftSize;
    return {frequency:k, amplitude:Math.hypot(re,im)/n*(k===0||k===n/2?1:2)};
  });
}

const baseband=Float64Array.from({length:n},(_,i)=>BASEBAND_TONES.reduce((sum,tone)=>sum+Math.sin(2*Math.PI*tone.frequency*i/n),0));
const inputSpectrum=recordSpectrum(baseband);

// Frequencies in Hz, time in seconds: exactly t[k] = k/Fs, 0 <= k < Fs.
export function frequencyTranslation(carrier = 1000) {
  if (!Number.isInteger(carrier) || carrier < 500 || carrier > 2000) throw new RangeError('Integer carrier outside 500--2000 Hz');
  const samples=Array.from({length:n},(_,i)=>{
    const time=i/n, oscillator=Math.cos(2*Math.PI*carrier*time);
    return {time,baseband:baseband[i],oscillator,transmitted:baseband[i]*oscillator};
  });
  const outputSpectrum=recordSpectrum(samples.map(p=>p.transmitted));
  const spectrum=BASEBAND_TONES.flatMap((tone,index)=>[-1,1].map(sign=>{
    const frequency=carrier+sign*tone.frequency;
    return {...outputSpectrum[frequency],tone:index};
  })).sort((a,b)=>a.frequency-b.frequency);
  return {carrier,tones:BASEBAND_TONES.map(tone=>inputSpectrum[tone.frequency]),samples,spectrum,
    inputSpectrum,outputSpectrum,sampleRate:SAMPLE_RATE,lower:carrier-200,upper:carrier+200};
}
