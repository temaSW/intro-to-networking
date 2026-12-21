export function drawScene(canvas, frame, waiting, theme) {
  const width = frame?.width ?? 320, height = frame?.height ?? 240;
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
  const ctx = canvas.getContext('2d');
  ctx.save(); ctx.scale(width / 320, height / 240);
  if (!frame) {
    ctx.fillStyle = theme.bg; ctx.fillRect(0,0,320,240);
    ctx.fillStyle = theme.ink; ctx.font = '16px system-ui'; ctx.textAlign = 'center'; ctx.fillText(waiting,160,120);
  } else {
    ctx.fillStyle = '#d7d7d7'; ctx.fillRect(0,0,320,240);
    ctx.fillStyle = '#aaaaaa'; ctx.fillRect(0,160,320,80);
    ctx.fillStyle = '#ededed'; ctx.fillRect(30,55,125,105);
    ctx.fillStyle = '#666666'; ctx.beginPath(); ctx.moveTo(20,55); ctx.lineTo(92,18); ctx.lineTo(165,55); ctx.fill();
    ctx.fillStyle = '#777777'; ctx.fillRect(52,85,30,30); ctx.fillRect(104,85,30,30);
    ctx.fillStyle = '#444444'; ctx.fillRect(80,125,28,35);
    const x = 20 + (frame.time * 35) % 255;
    ctx.fillStyle = '#444444'; ctx.fillRect(x,182,45,20); ctx.fillRect(x+8,173,25,12);
    ctx.fillStyle = '#111111'; for (const dx of [10,35]) { ctx.beginPath(); ctx.arc(x+dx,204,6,0,Math.PI*2); ctx.fill(); }
    if(frame.showFan!==false){ctx.save(); ctx.translate(245,95); ctx.strokeStyle = '#444444'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0,0,30,0,Math.PI*2); ctx.stroke();
    ctx.rotate(frame.fan ? frame.time * 8 : 0); ctx.fillStyle = '#666666';
    for (let i=0;i<4;i++) { ctx.rotate(Math.PI/2); ctx.fillRect(-4,0,8,25); }
    ctx.restore();}
    if(frame.missing?.length){
      ctx.fillStyle='#252525';
      for(const part of frame.missing){const top=part/frame.parts*240;ctx.fillRect(0,top,320,Math.max(1,240/frame.parts));}
    }
    ctx.fillStyle = '#222222'; ctx.font = '13px monospace'; ctx.fillText(`t=${frame.time.toFixed(2)} s`,12,230);
  }
  ctx.restore();
}
