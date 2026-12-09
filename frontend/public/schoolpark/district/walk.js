import {HUB,TAU,polar} from './layout.js';
// Starts inside A and exits through its north door. All points after the start
// are approached with the normal walking solver, including the full helix.
export function gardenWalk(){
  const at=(r,a)=>{const [x,z]=polar(r,a);return [HUB.x+x,HUB.z+z];};
  const route=[[-76,96],[-76,86],[-78,74],[-30,50],[18,54],[18,82],at(24,0)];
  for(let i=1;i<=80;i++)route.push(at(24,TAU*i/80));
  route.push(at(30,0));
  for(let i=1;i<=12;i++)route.push(at(30,-Math.PI/4*i/12));
  route.push(at(41,-Math.PI/4),at(58,-Math.PI/4));
  return route;
}
