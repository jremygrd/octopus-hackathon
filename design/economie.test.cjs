const test = require('node:test');
const assert = require('node:assert/strict');
const {start, tick, buy, status, mining} = require('./economie.js');

function advance(game, seconds) {
  for (let i=0;i<seconds;i++) tick(game);
}

test('mêmes coûts et cadence pour les trois factions dès la première mine',()=>{
  const game=start();
  advance(game,4);
  for(const p of game.players){
    assert.equal(p.metal,80);
    assert.equal(buy(game,p,'plant'),false);
    assert.equal(p.metal,80);
  }
  tick(game);
  for(const p of game.players){
    assert.equal(buy(game,p,'plant'),true);
    assert.equal(p.metal,0);
    assert.equal(buy(game,p,'drone'),false);
  }
  advance(game,2);
  for(const p of game.players){
    assert.equal(p.energy,20);
    assert.equal(buy(game,p,'drone'),true);
    assert.equal(p.energy,0);
    assert.equal(mining(p),30);
  }
});
test('le dernier lot est partagé au prorata, puis la mine ne paie plus',()=>{
  const game=start(),[a,b]=game.players;
  b.site=a.site;
  b.drone=1;
  game.mines[a.site]=15;
  advance(game,3);
  assert.equal(a.metal,6);
  assert.equal(b.metal,9);
  assert.equal(game.mines[0],0);
});
test('plafonds et achats uniques sont respectés sans double débit',()=>{
  const g=start(),p=g.players[2];
  p.metal=20000;p.energy=2000;
  for (const [action,max] of Object.entries({plant:3,drone:5,wall:1,vehicle:1,arm:1})){
    for(let i=0;i<max;i++)assert.ok(buy(g,p,action));
    assert.equal(buy(g,p,action),false);
  }
  assert.equal(p.metal,5700);
  assert.equal(p.energy,1900);
});
test('départ à zéro, trois installations, cinq drones puis trois tirs de 100',()=>{
  const game=start(), p=game.players[2];
  advance(game,5);
  assert.ok(buy(game,p,'plant'));
  advance(game,10);
  for(let i=0;i<5;i++)assert.ok(buy(game,p,'drone'));
  for(let i=0;i<2;i++)assert.ok(buy(game,p,'plant'));
  advance(game,142);
  assert.equal(buy(game,p,'arm'),false);
  tick(game);
  assert.equal(p.metal,10010);
  assert.equal(status(game,p,'fire'),'Réserve requise');
  assert.ok(buy(game,p,'arm'));
  const energy=p.energy;
  for(const hp of [200,100,0]){
    assert.ok(buy(game,p,'fire'));
    assert.equal(game.hp,hp);
  }
  assert.equal(buy(game,p,'fire'),false);
  assert.equal(p.energy,energy-3000);
});
