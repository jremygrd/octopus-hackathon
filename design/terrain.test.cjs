const test = require('node:test');
const assert = require('node:assert/strict');
const {generate,nextMap,example} = require('./terrain.js');
const eps = 1e-7;
const distance = (a,b) => Math.hypot(a.x-b.x, a.y-b.y);
function clearance(a,b,p) {
  const d=distance(a,b);
  const projection=((p.x-a.x)*(b.x-a.x)+(p.y-a.y)*(b.y-a.y))/d;
  if (projection<=0 || projection>=d) return Math.min(distance(a,p),distance(b,p))-p.r;
  return Math.sqrt(Math.max(0,distance(a,p)**2-projection**2))-p.r;
}
test('1 000 cartes reproductibles, symétriques et praticables',()=>{
  const depths=new Set(), modes=new Set();
  for(let id=0;id<1000;id++){
    const m=generate(id);
    assert.deepEqual(m,generate(id));
    depths.add(m.depth);
    modes.add([m.blocked,m.fork].join());
    const obstacles=[...m.bases,...m.mines,...m.rocks];
    for(const p of obstacles){
      assert.ok(distance(p,m.center)+p.r <= m.radius+eps);
      const rotated={x:-p.x/2-p.y*Math.sqrt(3)/2,y:-p.y/2+p.x*Math.sqrt(3)/2};
      for (const q of [rotated,{x:-p.x,y:p.y}]) {
        assert.ok(obstacles.some(o=>o.r===p.r && distance(o,q)<eps), 'symétrie '+id);
      }
    }
    for (const p of m.rocks) {
      for (const q of [m.center,...obstacles]) if (p!==q)
        assert.ok(distance(p,q)>=p.r+q.r+3-eps, 'espacement '+id);
      for(const path of m.routes) for(let j=1;j<path.length;j++)
        assert.ok(clearance(path[j-1],path[j],p)>=4-eps,'passage '+id);
    }
    for(const [i,b] of m.bases.entries()){
      const lanes=m.routes.filter(path=>path[0]===b && path.at(-1)===m.center);
      assert.equal(lanes.length,m.fork?2:1);
      assert.equal(m.exits[i].length,m.blocked?2:1);
      for(const end of [m.center,m.mines[i],m.mines[(i+2)%3]])
        assert.ok(m.routes.some(route=>route[0]===b && route.at(-1)===end));
      for(const exit of m.exits[i]){
        assert.equal(exit[0],m.mines[i]);
        assert.equal(exit.at(-1),m.center);
      }
    }
  }
  assert.equal(depths.size,33);
  assert.equal(modes.size,4);
});
test('nouvelle planète • même en cas de tirage identique, la géométrie change',()=>{
  for (const id of [0,101,102,103,9999]){
    const m=generate(id), next=nextMap(m,id);
    assert.notEqual(m.seed,next.seed);
    assert.ok(m.fork!==next.fork || m.blocked!==next.blocked || Math.abs(m.depth-next.depth)>=8);
  }
});
test('101 • la rafale prive EDF du premier point, puis le vent manque',()=>{
  const m=generate(101);
  const normal=example(m,false), fast=example(m,true);
  assert.equal(normal.arrival,64);
  assert.equal(fast.arrival,40);
  assert.deepEqual(normal.scores,[1,0,2]);
  assert.deepEqual(fast.scores,[0,0,2]);
  assert.deepEqual(fast.periods.map(p=>p.wind),[6,12,0]);
  assert.deepEqual(fast.periods.map(p=>p.winner),[2,null,2]);
});
test('102 • un détour neutralise l’avantage de vitesse',()=>{
  const m=generate(102);
  assert.ok(m.blocked);
  assert.equal(example(m,true).arrival,81);
  assert.deepEqual(example(m,true).scores,example(m,false).scores);
});
test('5 secondes chacun ne suffisent pas pour signer',()=>{
  const m=generate(101);
  m.exits[2]=[[{x:52,y:0},m.center]];
  const first=example(m,true).periods[0];
  assert.equal(first.edf,50);
  assert.equal(first.winner,null);
});
