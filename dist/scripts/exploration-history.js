import {archivesByCity} from './archive-entries.js';
/** Scene URLs and contextual return routes, using the application's native history. */
const cityIds=['guangzhou','beijing','shanghai','dehong','taiyuan'];
export const workflowScenes=['library','choose-icons','pattern-creating','pattern-preview','pattern-save','pattern-saved'];
const routeScenes=['home','world','corkboard','map','about','community',...workflowScenes];
export function routeFromHash(hash){
  const [scene,part,book]=hash.replace(/^#/,'').split('/');
  const route={scene:routeScenes.includes(scene)?scene:'home'};
  if(scene==='map'&&cityIds.includes(part))route.cityId=part;
  if(scene==='community'&&/^[a-f0-9-]{36}$/i.test(part))route.detail=part;
  const archive=scene==='library'?part:book;
  const catalog=scene==='map'?[archivesByCity[part]]:scene==='library'||route.detail?Object.values(archivesByCity):[];
  if(archive&&catalog.some(items=>Object.values(items||{}).includes(archive)))route.archive=archive;
  return route;
}
export function routeHash({scene,cityId,archive,detail}){
  if(scene==='home')return '';
  const parent=scene==='map'&&cityIds.includes(cityId)?cityId:scene==='community'?detail:null;
  return '#'+[scene,parent,archive].filter(Boolean).join('/');
}
export function nextEntry(previous,destination,cityId,{replace=false}={}){
  const from={scene:previous.scene,cityId:previous.cityId};
  const trail=replace?(previous.trail||[]):[...(previous.trail||[]),from].slice(-60);
  const enteringCreation=workflowScenes.includes(destination)&&!workflowScenes.includes(previous.scene)&&!['community','about'].includes(previous.scene);
  return {atlas:true,scene:destination,cityId,trail,
    creationOrigin:enteringCreation?from:previous.creationOrigin,
    index:replace?(previous.index||0):(previous.index||0)+1};
}
export function backTarget(entry){
  if(entry.scene==='world')return {scene:'home'};
  if(entry.scene==='corkboard')return {scene:'world'};
  if(entry.scene==='map')return {scene:'corkboard'};
  if(entry.scene==='library')return entry.creationOrigin||{scene:'corkboard'};
  if(entry.scene==='pattern-save')return {scene:'pattern-preview',cityId:entry.cityId};
  if(entry.scene==='pattern-creating')return {scene:'choose-icons',cityId:entry.cityId};
  return entry.trail?.at(-1)||{scene:'corkboard'};
}
export function backDistance(entry,target){
  const trail=entry.trail||[];
  for(let i=trail.length-1;i>=0;i--){
    if(trail[i].scene===target.scene&&(!target.cityId||trail[i].cityId===target.cityId))
      return trail.length-i;
  }
  return 0;
}
