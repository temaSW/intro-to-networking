import {ANTENNAS, MODES, CODINGS} from './physical-channel-model.js';

export {ANTENNAS, MODES, CODINGS};
// The same conditional equipment passport as the physical-channel practice.
export function radioBudget(c, degraded = false, reserve = false) {
  if (reserve) return {rate:80000, snr:18, threshold:11, margin:7, bler:.00005,
    rawRate:100000, codedRate:200000, eirp:12, legal:true, received:-93, noise:-111};
  const gain=ANTENNAS[c.antenna].gain, mode=MODES[c.modulation], code=CODINGS[c.coding];
  const noise=-94+10*Math.log10(c.bandwidth/5);
  const received=c.power+2*gain-(degraded ? 100 : 92);
  const snr=received-noise, threshold=mode.threshold+code.thresholdShift, margin=snr-threshold;
  const rawRate=c.bandwidth*1e6*mode.bits*code.rate;
  return {received,noise,snr,threshold,margin,rawRate,codedRate:c.bandwidth*1e6*mode.bits,
    rate:rawRate*.8*c.resource/100, eirp:c.power+gain, legal:c.power+gain<=20,
    // Explicit teaching approximation around the passport's 1% BLER point.
    // This is not a measured LDPC curve or BER-to-BLER conversion.
    bler:Math.min(.95,Math.max(.00001,.01*10**(-margin/3)))};
}

export function sourceBudget(c) {
  const frameBytes=c.width*(c.width===320?240:120);
  const sensorBytes=12+Math.ceil(c.sensorBits/8)*c.sensorBatch;
  return {frameBytes,video:c.video?frameBytes*8*c.fps:0,
    sensor:sensorBytes*8*c.sensorHz/c.sensorBatch,
    quantization:100/(2*(2**c.sensorBits-1)),samplingOK:c.sensorHz>8,
    batchDelay:(c.sensorBatch-1)/c.sensorHz};
}

export function projectCost(c, connections) {
  return (connections.radio?6+8*c.bandwidth+({omni:0,panel:4,dish:8}[c.antenna])+c.power/2:0)
    +(connections.core?2*c.trunkMbps:0)+(connections.backup?4:0)+(c.accessBackup?6:0);
}
