// Independent of the match seed. The six overlapping headlands share a
// promenade, but have different radii and a scalloped waterline.
// x, z, east-west radius, north-south radius
export const promontories=[
  [-738,1067,85,82],[-665,1078,76,105],[-599,1075,64,89],
  [-535,1076,73,70],[-466,1084,69,92],[-400,1062,61,74]
];
export function seaEdge(x){
  return Math.max(...promontories.map(([a,b,w,d])=>
    Math.abs(x-a)<w?b+d*Math.sqrt(1-((x-a)/w)**2):-Infinity));
}
export function quayPalms(rand){
  const trees=[];
  for(let i=0;i<71;i++){
    const x=-792+i*6.12+rand()*1.6;
    trees.push([x,seaEdge(x)-10-rand()*5,10+rand()*6,rand()*6.28]);
  }
  for(const side of [-1,1])for(let i=0;i<6;i++){
    const a=.29+i*.246;
    trees.push([-170+side*35*Math.cos(a),1120+27*Math.sin(a),7+rand()*4,rand()*6.28]);
  }
  return trees;
}
