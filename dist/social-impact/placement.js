// Work in the city's illustration coordinates. Only the display centre moves.
// UUID order and the initial angle are independent of fetch order and locale.
function angle(id){
  let seed=2166136261;
  for(const c of id)seed=Math.imul(seed^c.charCodeAt(0),16777619);
  return (seed>>>0)/4294967296*2*Math.PI;
}
export function placePins(items,bounds,official,size,padding){
  const w=22*size+padding,h=26*size+padding;
  const obstacles=official.map(r=>({x:r.x+r.width/2,y:r.y+r.height/2,w:r.width/2,h:r.height/2}));
  const pins=[];
  const anchors=[...items].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0).map(item=>({
    item,ax:bounds.x+bounds.width*item.x,ay:bounds.y+bounds.height*item.y
  }));
  for(const anchor of anchors){
    const {item,ax,ay}=anchor,originY=ay-22*size;
    const nearby=anchors.some(a=>a!==anchor&&Math.hypot(a.ax-ax,a.ay-ay)<2*w);
    const start=angle(item.id);
    const blocked=(x,y)=>obstacles.some(o=>Math.abs(x-o.x)<o.w+w&&Math.abs(y-o.y)<o.h+h);
    let spot;
    // Offer nearby objects a common ring before trying successively wider ones.
    // Only a dense local overflow shares a pin and the existing Next control.
    for(let ring=nearby?5:0;ring<=20&&!spot;ring++){
      const count=ring?24:1;
      for(let i=0;i<count;i++){
        const a=start+i*Math.PI/12,rx=w*ring/5,ry=h*ring/5;
        const x=ax+Math.cos(a)*rx,y=originY+Math.sin(a)*ry;
        if(!blocked(x,y)){spot={x,y,moved:ring>0};break;}
      }
      if(ring===16&&!spot){
        const closest=pins.filter(p=>Math.hypot(p.ax-ax,p.ay-ay)<2.5*h)
          .sort((a,b)=>Math.hypot(a.x-ax,a.y-originY)-Math.hypot(b.x-ax,b.y-originY))[0];
        if(closest){closest.items.push(item);break;}
      }
    }
    if(!spot&&pins.some(p=>p.items.includes(item)))continue;
    // A single anchor inside an unusually large official hit zone still needs
    // to be reachable. Move only as far as the nearest edge of that zone.
    if(!spot){
      const options=obstacles.flatMap(o=>[
        {x:o.x-o.w-w-1,y:originY},{x:o.x+o.w+w+1,y:originY},
        {x:ax,y:o.y-o.h-h-1},{x:ax,y:o.y+o.h+h+1}
      ]).filter(p=>!blocked(p.x,p.y));
      spot=options.sort((a,b)=>Math.hypot(a.x-ax,a.y-originY)-Math.hypot(b.x-ax,b.y-originY))[0];
      spot.moved=true;
    }
    obstacles.push({...spot,w,h});
    pins.push({...spot,ax,ay,items:[item]});
  }
  return pins;
}
