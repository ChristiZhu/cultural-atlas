const ns='http://www.w3.org/2000/svg';
export function movePin(pin,bounds,point){
  pin.setAttribute('transform','translate('+(bounds.x+bounds.width*point.x)+' '+(bounds.y+bounds.height*point.y)+')');
}

// Fit the original pin (y = -44 to 1) uniformly into the existing 42-unit
// symbol height. The circular head is centered at (0, -25) in the source path.
const fitPin=42/45;
const sizes={guangzhou:44,beijing:62,shanghai:47,dehong:49,taiyuan:58};
export const pinScale=city=>(sizes[city]||42)/48;
export function makePin(bounds,point,city){
  const pin=document.createElementNS(ns,'g');
  pin.innerHTML=`<g transform="scale(${pinScale(city)}) translate(0 -22)">
    <ellipse class="voice-hit" rx="23" ry="26" fill="transparent"/>
    <g class="voice-symbol" stroke-linejoin="round">
      <g transform="scale(${fitPin}) translate(0 21.5)" stroke="var(--deep, #185992)">
        <path class="voice-seal" d="M-19-25a19 19 0 1 1 38 0Q19-13 0 1Q-19-13-19-25Z"
          fill="var(--sky, #c8e5f9)" stroke-width="2.5"/>
        <rect class="voice-letter" x="-8.5" y="-30.5" width="17" height="11" rx="1.5"
          fill="var(--pink, #f7cada)" stroke-width="1.7"/>
        <path class="voice-flap" d="M-8-29.9 0-24 8-29.9" fill="none" stroke-width="1.6"/>
      </g>
    </g>
  </g>`;
  movePin(pin,bounds,point);
  return pin;
}
