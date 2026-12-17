// Banc d’essai local de Surge. Un seul opérateur par concession au départ.
const Surge = (() => {
  const factions=[
    {name:'EDF',operator:'Chernobyl',resource:'Uranium',plant:'Centrale',color:'#69c6ff'},
    {name:'Total',operator:'Tadmor',resource:'Pétrole',plant:'Raffinerie',color:'#ff916a'},
    {name:'Octopus',operator:'Octopus',resource:'Vent',plant:'Éolienne',color:'#fe79be'}
  ];
  const costs={
    plant:['metal',100],drone:['energy',20],wall:['metal',1000],
    vehicle:['metal',3000],arm:['metal',10000],fire:['energy',1000]
  };
  function start(){
    return {
      mines:[100000,100000,100000],hp:300,
      players:factions.map((_,i)=>({
        metal:0,energy:0,site:i,plant:0,drone:0,wall:0,vehicle:0,arm:0,fire:0
      }))
    };
  }
  const mining=p=>20+p.drone*10;
  function tick(game){
    // Partage proportionnel du dernier lot entre exploitants concurrents.
    game.mines.forEach((remaining,site)=>{
      const workers=game.players.filter(p=>p.site===site);
      const demand=workers.reduce((n,p)=>n+mining(p),0);
      if(!demand || !remaining)return;
      const take=Math.min(remaining,demand);
      for(const p of workers)p.metal+=take*mining(p)/demand;
      game.mines[site]-=take;
    });
    for(const p of game.players)p.energy+=p.plant*10;
  }
  function status(game,p,action){
    const [stock,price]=costs[action];
    if(action==='plant' && p.plant>=3)return 'Maximum';
    if(action==='drone' && p.drone>=5)return 'Maximum';
    if(['wall','vehicle','arm'].includes(action) && p[action])return 'Terminé';
    if(action==='fire' && !p.arm)return 'Réserve requise';
    if(action==='fire' && !game.hp)return 'Cible détruite';
    return p[stock]<price?'Insuffisant':'Prêt';
  }
  function buy(game,p,action){
    if(status(game,p,action)!=='Prêt')return false;
    const [stock,price]=costs[action];
    p[stock]-=price;
    p[action]++;
    if(action==='fire')game.hp=Math.max(0,game.hp-100);
    return true;
  }
  return {start,factions,costs,tick,buy,status,mining};
})();
if(typeof module!=='undefined')module.exports=Surge;
