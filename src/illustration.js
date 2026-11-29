// 작은 화면에서도 얼굴과 역할을 읽을 수 있도록 모든 오브젝트에 같은 외곽선·광원을 쓴다.
export function paintCharacter(ctx, kind, x, y, size, time = 0, moving = false) {
  const enemy = ['chaser','spitter','dasher','cutter','boss'].includes(kind);
  const boss = kind === 'boss';
  ctx.save(); ctx.translate(x, y); ctx.scale(size / 60, size / 60);
  const ellipse = (x,y,rx,ry,color) => {ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fill();ctx.stroke();};
  const line = (points,color,width=3) => {ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();points.forEach(([a,b],i)=>i?ctx.lineTo(a,b):ctx.moveTo(a,b));ctx.stroke();};
  ctx.lineJoin='round';ctx.lineCap='round';ctx.lineWidth=2.3;ctx.strokeStyle='#23363b';
  ctx.save();ctx.strokeStyle='transparent';ellipse(0,4,19,6,'#152c3444');ctx.restore();
  ctx.translate(0,moving?Math.sin(time*13)*2:Math.sin(time*2)*.6);
  if(enemy){
    const palette={chaser:'#9a74b0',spitter:'#739943',dasher:'#ec9860',cutter:'#cc6e92',boss:'#bd593c'};
    const fill=palette[kind];
    for(const side of [-1,1]) for(let leg=0;leg<3;leg++)line([[side*12,-14+leg*8],[side*(25+Math.sin(time*9+leg)*2),-18+leg*10],[side*27,-7+leg*9]],'#293842',3.5);
    ctx.strokeStyle='#293842';ellipse(0,-10,boss?23:19,boss?25:19,fill);
    ctx.save();ctx.strokeStyle='transparent';ellipse(-6,-19,7,9,'#ffffff27');ctx.restore();
    line([[0,-31],[0,6]],'#293842',2);
    if(boss||kind==='dasher'){line([[-13,-25],[-17,-42],[-7,-33]],'#ffe3a0',5);line([[13,-25],[17,-42],[7,-33]],'#ffe3a0',5);}
    ctx.strokeStyle='#293842';ellipse(0,-1,14,11,'#384452');
    for(const side of [-1,1]){ctx.strokeStyle='transparent';ellipse(side*6,-4,3,4,'#fff4c1');ellipse(side*6,-3,1.5,2.5,'#263640');}
    if(kind==='spitter'){ctx.strokeStyle='#334b38';ellipse(0,4,6,5,'#c9e58b');}
    if(kind==='cutter'){line([[-22,-15],[-30,-32],[-20,-25]],'#ffd3e0',4);line([[22,-15],[30,-32],[20,-25]],'#ffd3e0',4);}
  }else{
    const coat={pio:'#37aaa0',medic:'#e6e1bc',mechanic:'#e4a448',scout:'#83b070',nuri:'#de8495'}[kind]||'#72b8a8';
    const stride=moving?Math.sin(time*13)*4:0;
    line([[-7,-2],[-9,5+stride]],'#33434c',7);line([[7,-2],[9,5-stride]],'#33434c',7);
    ctx.fillStyle=coat;ctx.beginPath();ctx.moveTo(-11,-25);ctx.quadraticCurveTo(-18,-7,-17,0);ctx.quadraticCurveTo(0,8,17,0);ctx.quadraticCurveTo(15,-12,11,-25);ctx.closePath();ctx.fill();ctx.stroke();
    line([[-8,-22],[0,-10],[9,-22]],'#f8cf72',4);
    ctx.strokeStyle='#263840';ellipse(0,-30,15,14,'#f4c89a');
    ctx.fillStyle='#624437';ctx.beginPath();ctx.arc(0,-32,16,Math.PI,Math.PI*2);ctx.lineTo(13,-30);ctx.lineTo(4,-38);ctx.lineTo(-3,-29);ctx.lineTo(-11,-34);ctx.closePath();ctx.fill();ctx.stroke();
    for(const side of [-1,1]){ctx.strokeStyle='transparent';ellipse(side*6,-29,2,2.8,'#263840');ellipse(side*10,-24,3,1.5,'#e99e85');}
    line([[-2,-23],[0,-22],[3,-23]],'#754b3e',1.5);
    if(kind==='medic'){ctx.fillStyle='#fff8df';ctx.fillRect(-14,-39,28,6);ctx.fillStyle='#df725e';ctx.fillRect(-2,-42,4,12);ctx.fillRect(-6,-38,12,4);}
    if(kind==='mechanic'){line([[-13,-38],[13,-38]],'#573f31',5);ctx.strokeStyle='#573f31';ellipse(-7,-38,4,4,'#99dedb');ellipse(7,-38,4,4,'#99dedb');}
    if(kind==='scout'){ctx.fillStyle='#507b51';ctx.beginPath();ctx.moveTo(-19,-38);ctx.lineTo(4,-53);ctx.lineTo(19,-36);ctx.closePath();ctx.fill();ctx.stroke();}
    if(kind==='nuri'){ctx.fillStyle='#ffd178';ctx.beginPath();ctx.moveTo(10,-38);ctx.lineTo(19,-44);ctx.lineTo(19,-31);ctx.closePath();ctx.fill();ctx.stroke();}
    if(kind==='pio'){
      line([[20,3],[20,-39]],'#775d42',4);
      ctx.shadowColor='#ffe59b';ctx.shadowBlur=15;ctx.fillStyle='#ffe2a0';ctx.strokeStyle='#9e693c';ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(12,-37,16,20,4);ctx.fill();ctx.stroke();
      line([[17,-31],[23,-31]],'#fffbe0',3);
    }
  }
  ctx.restore();
}

export function paintWorld(ctx, width, height, state, time) {
  const act=state.act||1;
  const colors=[null,['#244b50','#386b63','#70907a'],['#25495b','#37677b','#87a5a0'],['#594437','#856449','#b19a72'],['#313b57','#565f78','#a5a6aa']][act]||['#244b50','#386b63','#70907a'];
  ctx.fillStyle=colors[0];ctx.fillRect(0,0,width,height);
  ctx.strokeStyle='#172f3644';ctx.lineWidth=2;
  // 길·나무·건물 배치가 막마다 바뀌어 목표 전환이 공간 변화로 이어진다.
  ctx.fillStyle=colors[1];ctx.beginPath();ctx.moveTo(width*.34,height);ctx.bezierCurveTo(width*.16,height*.6,width*.66,height*.35,width*.35,0);ctx.lineTo(width*.67,0);ctx.bezierCurveTo(width*.9,height*.4,width*.32,height*.66,width*.7,height);ctx.closePath();ctx.fill();
  if(act===2){ctx.fillStyle='#76a1ac55';ctx.fillRect(0,height*.34,width,height*.17);ctx.fillStyle='#c2a173';for(let i=0;i<7;i++)ctx.fillRect(width*.42+i*width*.035,height*.3,width*.028,height*.25);}
  for(let i=0;i<60;i++){
    const x=((i*137+33)%997)/997*width,y=((i*179+13)%991)/991*height;
    ctx.fillStyle=i%3?`${colors[2]}35`:'#d9c7a355';ctx.beginPath();ctx.ellipse(x,y,3+i%4,1.5+i%2,0,0,Math.PI*2);ctx.fill();
  }
  if(act===4){
    ctx.fillStyle='#747e85';ctx.strokeStyle='#273644';ctx.lineWidth=5;ctx.beginPath();ctx.ellipse(width*.5,height*.48,width*.39,height*.35,0,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.strokeStyle='#c0c5b866';ctx.lineWidth=2;for(let r=0;r<3;r++){ctx.beginPath();ctx.ellipse(width*.5,height*.48,width*(.18+r*.08),height*(.16+r*.07),0,0,Math.PI*2);ctx.stroke();}
  } else for(let side=0;side<2;side++) for(let row=0;row<6;row++){
    const x=width*(side?.9:.09)+(row%2?8:-6),y=height*(.16+row*.145);
    ctx.fillStyle='#142e3544';ctx.beginPath();ctx.ellipse(x,y+15,27,12,0,0,7);ctx.fill();
    if(act===3){
      ctx.fillStyle='#dfbe86';ctx.strokeStyle='#503b36';ctx.lineWidth=3;ctx.beginPath();ctx.roundRect(x-22,y-26,44,40,4);ctx.fill();ctx.stroke();
      ctx.fillStyle=row%2?'#b76a50':'#719e95';ctx.beginPath();ctx.moveTo(x-29,y-24);ctx.lineTo(x,y-49);ctx.lineTo(x+29,y-24);ctx.closePath();ctx.fill();ctx.stroke();ctx.fillStyle='#ffe49e';ctx.fillRect(x-6,y-15,12,17);
    }else{
      ctx.fillStyle='#926c47';ctx.fillRect(x-4,y-12,8,28);
      for(let crown=0;crown<3;crown++){ctx.fillStyle=['#3c8171','#509a78','#75ac7e'][crown];ctx.strokeStyle='#254f4d';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(x+(crown-1)*10,y-12-crown%2*13,19,23,0,0,7);ctx.fill();ctx.stroke();}
      ctx.fillStyle='#efb75d';for(let fruit=0;fruit<3;fruit++){ctx.beginPath();ctx.arc(x-10+fruit*10,y-17+(fruit%2)*9,3,0,7);ctx.fill();}
    }
  }
  const vignette=ctx.createRadialGradient(width*.5,height*.52,width*.1,width*.5,height*.5,height*.75);vignette.addColorStop(0,'#07192c00');vignette.addColorStop(1,'#07192c85');ctx.fillStyle=vignette;ctx.fillRect(0,0,width,height);
  for(let i=0;i<14;i++){ctx.fillStyle=i%2?'#ffe8a099':'#b4f7df88';ctx.beginPath();ctx.arc((i*71+Math.sin(time+i)*8)%width,(i*97-time*8+height*10)%height,1.5,0,7);ctx.fill();}
}
