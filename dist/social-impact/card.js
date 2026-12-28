// Measure each side while it is still in its natural layout. Reuse the same
// keyframes in reverse, even if the gallery reflowed while the story was open.
const motion=matchMedia('(prefers-reduced-motion: reduce)');
let finish;
export function finishTurn(){finish?.();}
export function measure(node){
  if(!node||motion.matches||!node.animate)return;
  const collection=node.closest('.collection');
  return {node,box:node.getBoundingClientRect(),collection,bounds:collection?.getBoundingClientRect()};
}
function place(node,rect){
  Object.assign(node.style,{position:'fixed',margin:'0',left:rect.left+'px',top:rect.top+'px',width:rect.width+'px'});
  node.inert=true;
  node.setAttribute('aria-hidden','true');
  document.body.append(node);
}
function settle(node,closing){
  return node.animate([{opacity:0,transform:'translateY(12px) scale(.98)'},{opacity:1,transform:'none'}],
    {duration:200,direction:closing?'reverse':'normal',easing:'ease-out'}).finished.catch(()=>{});
}
export function leaveStory(){
  const story=measure(document.querySelector('.reading'));
  if(story)return settle(story.node,true);
}
export function flip(print,story,closing=false){
  if(!story||motion.matches)return;
  const {node:spread,box:target}=story;
  const {box,node:card}=print||{};
  if(closing)place(spread,target);
  if(!box||box.bottom<=0||box.top>=innerHeight||!box.width){
    settle(spread,closing).then(()=>{if(closing)spread.remove();});
    return;
  }

  const front=card.cloneNode(true),grid=print.collection;
  front.classList.add('turning');
  front.querySelector('img').loading='eager';
  front.removeAttribute('href');front.removeAttribute('data-id');
  place(front,box);
  if(!closing){
    grid.querySelector('.gallery').removeAttribute('aria-live');
    grid.classList.add('fading-grid');
    place(grid,print.bounds);
  }
  // Opacity leaves the restored link focusable during keyboard return.
  card.style.opacity='0';
  const pivot=Math.min(target.height,Math.max(160,innerHeight-target.top))*.5;
  const dx=box.left+box.width/2-target.left-target.width/2;
  const dy=box.top+box.height/2-target.top-pivot;
  spread.style.transformOrigin=`50% ${pivot}px`;
  const paper=getComputedStyle(spread).backgroundColor;
  const time={duration:closing?650:780,direction:closing?'reverse':'normal',fill:'both'};
  const depth='0 22px 42px rgb(34 62 88 / .19),0 4px 10px rgb(34 62 88 / .09)';
  const animations=[
    grid.animate([{opacity:1},{offset:.23,opacity:.68},{offset:.53,opacity:0},{opacity:0}],time),
    front.animate([
      {offset:0,transform:'perspective(1300px) translateY(0) rotateY(0) scale(1)',boxShadow:'none',backgroundColor:'#fff9eb',easing:'ease-out'},
      {offset:.21,transform:'perspective(1300px) translateY(-16px) rotateY(7deg) scale(1.065)',boxShadow:depth,backgroundColor:'#fffdf7',easing:'cubic-bezier(.5,0,.84,.57)'},
      {offset:.48,transform:`perspective(1300px) translate(${-dx*.59}px,${-dy*.59-12}px) rotateY(90deg) scale(1.34)`,opacity:1,backgroundColor:paper,boxShadow:depth},
      {offset:.481,opacity:0},{opacity:0}
    ],time),
    spread.animate([
      {opacity:0},{offset:.479,opacity:0},
      {offset:.48,opacity:1,transform:`perspective(1700px) translate(${dx*.41}px,${dy*.41-12}px) rotateY(-90deg) scale(.56)`,backgroundColor:'#fff4d7',boxShadow:depth,easing:'cubic-bezier(.18,.68,.24,1)'},
      {opacity:1,transform:'perspective(1700px) translate(0,0) rotateY(0) scale(1)',backgroundColor:paper,boxShadow:getComputedStyle(spread).boxShadow}
    ],time)
  ];
  const clean=()=>{
    if(finish!==clean)return;
    finish=null;
    for(const animation of animations)animation.cancel();
    front.remove();card.style.opacity='';spread.style.transformOrigin='';
    if(closing)spread.remove();else grid.remove();
  };
  finish=clean;
  Promise.all(animations.map(a=>a.finished)).then(clean,clean);
}
