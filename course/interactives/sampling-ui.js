import {sampledTone, sampledToneSpectrum, spectralCopies} from "./sampling-model.js";

const format = number => Number(number.toFixed(2)).toLocaleString("ru-RU");

function waveSvg(result) {
  const left = 48, right = 756, top = 24, bottom = 214, duration = 5;
  const x = time => left + time / duration * (right - left);
  const y = amplitude => (top + bottom) / 2 - amplitude * 78;
  const curve = value => Array.from({length: 501}, (_, index) => {
    const time = index * duration / 500;
    return `${index ? "L" : "M"}${x(time).toFixed(1)} ${y(value(time)).toFixed(1)}`;
  }).join(" ");
  const ticks = Array.from({length: 6}, (_, time) => `<line class="ks-grid" x1="${x(time)}" y1="${top}" x2="${x(time)}" y2="${bottom}"/><text x="${x(time)}" y="242" text-anchor="middle">${time}</text>`).join("");
  const samples = result.samples.map(point => `<line class="ks-sample" x1="${x(point.timeMs).toFixed(1)}" y1="${y(0)}" x2="${x(point.timeMs).toFixed(1)}" y2="${y(point.amplitude).toFixed(1)}"/>`).join("");
  return `<svg viewBox="0 0 800 264" role="img" aria-label="Исходная и видимая по отсчётам синусоиды и вертикальные импульсы отсчётов за пять миллисекунд"><rect class="ks-paper" width="800" height="264"/>${ticks}<text x="48" y="17">Амплитуда, отн. ед.</text>${[-1,0,1].map(a => `<text x="38" y="${y(a)+5}" text-anchor="end">${a}</text>`).join('')}<line class="ks-axis" x1="${left}" y1="${y(0)}" x2="${right}" y2="${y(0)}"/><path class="ks-apparent" d="${curve(result.apparent)}"/><path class="ks-original" d="${curve(result.original)}"/>${samples}<text x="${right}" y="259" text-anchor="end">Время, мс</text></svg>`;
}

function toneSpectrumSvg(tone) {
  const spectrum = sampledToneSpectrum(tone.frequencyKhz, tone.sampleRateKhz);
  const left = 64, right = 756, top = 36, upperBase = 119, lowerTop = 177, lowerBase = 260;
  const x = frequency => left + (frequency + spectrum.limitKhz) / (2 * spectrum.limitKhz) * (right - left);
  const ticks = Array.from({length: 9}, (_, i) => -8 + 2 * i).map(frequency => `<line class="ks-grid" x1="${x(frequency)}" x2="${x(frequency)}" y1="${top}" y2="${lowerBase}"/><text x="${x(frequency)}" y="283" text-anchor="middle">${frequency}</text>`).join("");
  const lineSvg = (line, baseline, sampled) => {
    const alias = sampled && tone.aliases && Math.abs(line.frequencyKhz) <= spectrum.nyquistKhz + 1e-9;
    const className = alias ? "ks-tone-alias" : line.original === false ? "ks-tone-copy" : "ks-tone-original";
    const position = x(line.frequencyKhz), tip = baseline - 74 * line.amplitude;
    return `<g class="${className}" data-spectral-frequency="${line.frequencyKhz}"><title>${format(line.frequencyKhz)} кГц; амплитуда ${format(line.amplitude)}</title><line x1="${position}" x2="${position}" y1="${baseline}" y2="${tip}"/><circle cx="${position}" cy="${tip}" r="3"/></g>`;
  };
  const guides = [-spectrum.nyquistKhz, spectrum.nyquistKhz].map(frequency => `<line class="ks-nyquist" x1="${x(frequency)}" x2="${x(frequency)}" y1="${lowerTop}" y2="${lowerBase}"/>`).join("");
  const axes = [upperBase, lowerBase].map(baseline => `<line class="ks-axis" x1="${left}" x2="${right}" y1="${baseline}" y2="${baseline}"/>${[0, .5, 1].map(a => `<text x="54" y="${baseline - 74 * a + 5}" text-anchor="end">${format(a)}</text>`).join("")}`).join("");
  return `<svg viewBox="0 0 800 310" role="img" aria-label="Линейчатый спектр синусоиды и его копии после идеальной дискретизации"><rect class="ks-paper" width="800" height="310"/>${ticks}<rect class="ks-tone-zone" x="${x(-spectrum.nyquistKhz)}" y="${lowerTop}" width="${x(spectrum.nyquistKhz) - x(-spectrum.nyquistKhz)}" height="${lowerBase - lowerTop}"/>${guides}${axes}<text x="64" y="23">До дискретизации · амплитуда, отн. ед.</text><text x="64" y="164">После дискретизации · нормированная амплитуда</text><g data-spectrum-original>${spectrum.original.map(line => lineSvg(line, upperBase, false)).join("")}</g><g data-spectrum-sampled>${spectrum.sampled.map(line => lineSvg(line, lowerBase, true)).join("")}</g><text x="756" y="305" text-anchor="end">Частота, кГц</text></svg>`;
}

function spectrumSvg(result) {
  const left = 50, right = 752, top = 34, bottom = 182;
  const x = frequency => left + (frequency + 7) / 14 * (right - left);
  const rect = (start, end, className) => `<rect class="${className}" x="${x(start)}" y="${top + 24}" width="${x(end) - x(start)}" height="${bottom - top - 24}"/>`;
  const ticks = Array.from({length: 15}, (_, index) => index - 7).map(frequency => `<line class="ks-grid" x1="${x(frequency)}" y1="${top}" x2="${x(frequency)}" y2="${bottom}"/><text x="${x(frequency)}" y="207" text-anchor="middle">${frequency}</text>`).join("");
  const neighbors = result.copies.filter(copy => copy.index !== 0).map(copy => rect(copy.leftKhz, copy.rightKhz, "ks-neighbor")).join("");
  const center = rect(-result.maxFrequencyKhz, result.maxFrequencyKhz, "ks-center");
  const overlap = result.gapKhz < 0 ? [
    rect(result.sampleRateKhz - result.maxFrequencyKhz, result.maxFrequencyKhz, "ks-overlap"),
    rect(-result.maxFrequencyKhz, result.maxFrequencyKhz - result.sampleRateKhz, "ks-overlap"),
  ].join("") : "";
  const guides = [-result.nyquistKhz, result.nyquistKhz].map(frequency => `<line class="ks-nyquist" x1="${x(frequency)}" y1="${top}" x2="${x(frequency)}" y2="${bottom}"/>`).join("");
  return `<svg viewBox="0 0 800 231" role="img" aria-label="Исходная полоса и две соседние копии спектра после дискретизации"><rect class="ks-paper" width="800" height="231"/>${ticks}${neighbors}${center}${overlap}${guides}<line class="ks-axis" x1="${left}" y1="${bottom}" x2="${right}" y2="${bottom}"/><text x="${right}" y="226" text-anchor="end">Частота, кГц</text></svg>`;
}

function mountTone(root) {
  root.innerHTML = `<div class="ks-controls"><label>Частота синусоиды <output data-frequency>1,2 кГц</output><input data-frequency-input type="range" min="0.2" max="2.4" step="0.1" value="1.2"></label><label>Частота дискретизации <output data-rate>2 кГц</output><input data-rate-input type="range" min="1" max="5" step="0.1" value="2"></label></div><div class="ks-chart" data-chart tabindex="0" role="region" aria-label="График дискретизации"></div><div class="ks-legend"><span><i class="ks-original-key"></i>Исходная синусоида</span><span><i class="ks-apparent-key"></i>Частота, видимая по отсчётам</span><span><i class="ks-sample-key"></i>Импульсы отсчётов</span></div><p class="ks-result" data-result aria-live="polite"></p>`;
  const frequencyInput = root.querySelector("[data-frequency-input]");
  const rateInput = root.querySelector("[data-rate-input]");
  if (root.hasAttribute("data-tone-spectrum")) {
    const spectrum = document.createElement("div");
    spectrum.className = "ks-tone-spectrum";
    spectrum.innerHTML = `<div class="ks-legend"><span><i class="ks-original-key"></i>Исходные линии ±f₀</span><span><i class="ks-copy-key"></i>Копии kfₛ ± f₀</span><span><i class="ks-alias-key"></i>Алиас в пределах ±fₛ/2</span><span><i class="ks-nyquist-key"></i>Границы ±fₛ/2</span></div><div class="ks-chart" data-tone-spectrum-chart tabindex="0" role="region" aria-label="Спектр синусоиды до и после дискретизации. На узком экране доступна горизонтальная прокрутка."></div>`;
    root.querySelector("[data-result]").before(spectrum);
  }
  const draw = () => {
    const result = sampledTone(Number(frequencyInput.value), Number(rateInput.value));
    root.querySelector("[data-frequency]").textContent = `${format(result.frequencyKhz)} кГц`;
    root.querySelector("[data-rate]").textContent = `${format(result.sampleRateKhz)} кГц`;
    root.querySelector("[data-chart]").innerHTML = waveSvg(result);
    const spectrumChart = root.querySelector("[data-tone-spectrum-chart]");
    if (spectrumChart) spectrumChart.innerHTML = toneSpectrumSvg(result);
    root.querySelector("[data-result]").textContent = Math.abs(result.frequencyKhz - result.nyquistKhz) < 1e-9
      ? `Частота равна fₛ/2 = ${format(result.nyquistKhz)} кГц. Граничный случай: однозначность для любой фазы не гарантирована.`
      : result.aliases
      ? `Граница fₛ/2 = ${format(result.nyquistKhz)} кГц. Отсчёты также совпадают с синусоидой ${format(result.apparentKhz)} кГц: исходную частоту по ним не определить.`
      : `Граница fₛ/2 = ${format(result.nyquistKhz)} кГц. Синусоида ниже этой границы; показанная частота по отсчётам совпадает с исходной.`;
  };
  root.addEventListener("input", draw);
  draw();
}

function mountSpectrum(root) {
  root.innerHTML = `<div class="ks-controls"><label>Верхняя частота сигнала <output data-max>1,2 кГц</output><input data-max-input type="range" min="0.5" max="1.8" step="0.1" value="1.2"></label><label>Частота дискретизации <output data-rate>3,4 кГц</output><input data-rate-input type="range" min="2" max="5" step="0.1" value="3.4"></label></div><div class="ks-chart" data-chart tabindex="0" role="region" aria-label="График дискретизации"></div><div class="ks-legend"><span><i class="ks-center-key"></i>Исходная полоса</span><span><i class="ks-neighbor-key"></i>Соседние копии</span><span><i class="ks-overlap-key"></i>Наложение</span><span><i class="ks-nyquist-key"></i>±fₛ/2</span></div><p class="ks-result" data-result aria-live="polite"></p>`;
  const maxInput = root.querySelector("[data-max-input]");
  const rateInput = root.querySelector("[data-rate-input]");
  const draw = () => {
    const result = spectralCopies(Number(maxInput.value), Number(rateInput.value));
    root.querySelector("[data-max]").textContent = `${format(result.maxFrequencyKhz)} кГц`;
    root.querySelector("[data-rate]").textContent = `${format(result.sampleRateKhz)} кГц`;
    root.querySelector("[data-chart]").innerHTML = spectrumSvg(result);
    root.querySelector("[data-result]").textContent = result.gapKhz > 1e-9
      ? `Между копиями есть промежуток ${format(result.gapKhz)} кГц: fₛ > 2fₘₐₓ.`
      : result.gapKhz < -1e-9
        ? `Копии перекрываются на ${format(-result.gapKhz)} кГц: fₛ < 2fₘₐₓ, возникает наложение спектров.`
        : "Копии касаются краями: fₛ = 2fₘₐₓ. Для практического фильтра нужен запас.";
  };
  root.addEventListener("input", draw);
  draw();
}

document.querySelectorAll('[data-sampling="tone"]').forEach(mountTone);
document.querySelectorAll('[data-sampling="spectrum"]').forEach(mountSpectrum);
