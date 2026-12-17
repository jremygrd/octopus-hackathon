// Géométrie au sol en mètres, nord en haut. Aucun objet de rendu.
const SurgeTerrain = (() => {
  function randomStream(seed) {
    let n = seed >>> 0;
    return () => {
      n = (n + 0x6d2b79f5) >>> 0;
      let v = Math.imul(n ^ (n >>> 15), 1 | n);
      v ^= v + Math.imul(v ^ (v >>> 7), 61 | v);
      return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
    };
  }
  const point = (angle, distance, offset = 0) => {
    const a = angle * Math.PI / 180;
    return { x: distance * Math.cos(a) - offset * Math.sin(a),
             y: distance * Math.sin(a) + offset * Math.cos(a) };
  };
  const dist = (a,b) => Math.hypot(a.x - b.x, a.y - b.y);
  function segmentDistance(p,a,b) {
    const dx = b.x-a.x, dy = b.y-a.y;
    const t = Math.min(1, Math.max(0, ((p.x-a.x)*dx + (p.y-a.y)*dy)/(dx*dx + dy*dy)));
    return dist(p,{x: a.x+t*dx, y: a.y+t*dy});
  }

  function generate(seed) {
    const rng = randomStream(seed);
    const angles = [-30, 90, 210];
    const radius = 110, center = { x:0, y:0, r:12 };
    const bases = angles.map(a => ({...point(a-60,88), r:14}));
    const depth = 40 + Math.floor(rng()*33);
    const mines = angles.map(a => ({...point(a,depth), r:7}));
    const blocked = depth >= 52 && rng() < .6;
    const size = blocked ? Math.min(14, depth/2-16, 9 + Math.floor(rng()*6)) : 0;
    const rocks = [], routes = [], exits = [];
    angles.forEach((angle,i) => {
      routes.push([bases[i],mines[i]], [bases[(i+1)%3],mines[i]]);
      const paths = blocked
        ? [-1,1].map(side => [mines[i],point(angle,depth/2,side*(size+9)),center])
        : [[mines[i],center]];
      exits.push(paths);
      routes.push(...paths);
      if (blocked) rocks.push({...point(angle,depth/2),r:size});
    });
    const edges = paths => paths.flatMap(path => path.slice(1).map((b,i) => [path[i],b]));
    const segments = edges(routes);
    // On garde 8 m de passage sur chaque route. Les escarpements secondaires
    // sont posés par groupes symétriques, ou écartés ensemble.
    function fits(p,others) {
      return Math.hypot(p.x,p.y)+p.r <= radius &&
        [center,...bases,...mines,...others].every(q => dist(p,q) >= p.r+q.r+3) &&
        segments.every(([a,b]) => segmentDistance(p,a,b) >= p.r+4);
    }
    // Une seconde série indépendante peut diviser la sortie de chaque base.
    const forkRng = randomStream(seed ^ 0x7be6d741);
    let fork = false;
    if (forkRng()<.5) {
      for (let attempt=0;attempt<8;attempt++) {
        const d=38+forkRng()*16, r=8+forkRng()*6;
        const ridges=angles.map(a=>({...point(a-60,d),r}));
        const flanks=angles.flatMap((a,i)=>[-1,1].map(side=>
          [bases[i],point(a-60,d,side*(r+9)),center]));
        if (!ridges.every(p=>fits(p,rocks))) continue;
        if (!edges(flanks).every(([a,b])=>
          [...rocks,...ridges].every(p=>segmentDistance(p,a,b)>=p.r+4))) continue;
        fork=true;
        rocks.push(...ridges);
        routes.push(...flanks);
        break;
      }
    }
    if (!fork) routes.push(...bases.map(b=>[b,center]));
    segments.push(...edges(routes.filter(path=>bases.includes(path[0]) && path.at(-1)===center)));
    const density = 15 + Math.floor(rng()*7);
    for (let n=0; n<150 && rocks.length<density; n++) {
      const d = 22+rng()*81, da = rng()<.35 ? 0 : 7+rng()*45;
      const r = 5+rng()*10;
      const group = angles.flatMap(a => (da ? [a-da,a+da] : [a]).map(t => ({...point(t,d),r})));
      if (group.every((p,i) => fits(p,[...rocks,...group.slice(0,i)]))) rocks.push(...group);
    }
    return {seed:seed>>>0,radius,center,bases,mines,rocks,routes,exits,depth,blocked,fork};
  }

  function nextMap(previous, candidate) {
    // Au plus un tour des 10 000 numéros proposés dans l'atlas.
    for (let i=0; i<10000; i++) {
      const m = generate((candidate+i)%10000);
      if (m.fork!==previous.fork || m.blocked!==previous.blocked ||
          Math.abs(m.depth-previous.depth)>=8) return m;
    }
    throw new Error('Aucun terrain différent disponible');
  }

  // Scénario pédagogique. Seuls les deux renforts se déplacent.
  function example(map, boost) {
    const path = map.exits[2][0];
    const distance = path.slice(1).reduce((sum,p,i) => sum+dist(path[i],p),0) - map.center.r;
    const travel = boost ? Math.min(distance/8,8) + Math.max(0,distance-64)/5 : distance/5;
    const arrival = Math.ceil(travel*10 - 1e-8);
    let wind = 40 - (boost ? 20 : 0);
    const scores = [0,0,0], periods = [];
    for (let i=0; i<3; i++) {
      // Présence échantillonnée au début de chaque dixième de seconde.
      const edf = Math.max(0,Math.min(100,arrival-i*100));
      const leader = edf>50 ? 0 : edf<50 ? 2 : null;
      wind += [6,6,8][i];
      const winner = leader===2 && wind<20 ? null : leader;
      if (winner===2) wind-=20;
      if (winner!==null) scores[winner]++;
      periods.push({edf,leader,winner,wind});
    }
    return {distance,arrival,periods,scores};
  }
  return {generate,nextMap,example,randomStream};
})();
if (typeof module !== 'undefined') module.exports = SurgeTerrain;
