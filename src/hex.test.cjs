'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');
const fs = require('node:fs');
const Hex = require('./hex.js');
const key = p => p.c + ',' + p.r;
const unit = (c, r, team = 'a', id = key({ c, r }), range = 1) =>
  ({ c, r, team, id, range, hp: 1 });
const grid = Array.from({ length: 56 }, (_, i) => unit(i % 7, Math.floor(i / 7)));

function checkPath(from, path, target, occupied) {
  const taken = new Set(occupied.filter(p => p.hp > 0).map(key));
  let here = from;
  for (const p of path) {
    assert.ok(p.c >= 0 && p.c < 7 && p.r >= 0 && p.r < 8);
    assert.equal(Hex.distance(here, p), 1);
    assert.ok(!taken.has(key(p)));
    taken.add(key(p));
    here = p;
  }
  assert.ok(Hex.distance(here, target) <= from.range);
}

test('browser global and both row parities', () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('./hex.js'), 'utf8'), context);
  assert.equal(context.Hex.distance(unit(3, 3), unit(4, 4)), 1);
  assert.equal(Hex.distance(unit(3, 4), unit(4, 5)), 2);
  assert.deepEqual(Hex.neighbors(unit(0,0)).map(key), ['1,0','0,1']);
  assert.deepEqual(Hex.neighbors(unit(2,1)).map(key), ['2,0','3,0','1,1','3,1','2,2','3,2']);
  assert.deepEqual(Hex.neighbors(unit(2,2)).map(key), ['1,1','2,1','1,2','3,2','1,3','2,3']);
  assert.deepEqual(Hex.neighbors(unit(6,7)).map(key), ['6,6','5,7']);
});

test('shortest legal path for every unobstructed start/goal pair and both ranges', () => {
  for (const a of grid) for (const b of grid) {
    if (a === b) continue;
    for (const range of [1, 4]) {
      const from = { ...a, range };
      const path = Hex.route(from, b, [from, b]);
      assert.equal(path.length, Math.max(0, Hex.distance(a, b) - range));
      checkPath(from, path, b, [from, b]);
    }
  }
});

test('sealed wall, one-cell opening, dead blockers and ranged attacks', () => {
  const a = unit(1, 2), b = unit(4, 2, 'b');
  const wall = Array.from({length: 8}, (_, r) => unit(2, r));
  const all = [a, b, ...wall];
  assert.equal(Hex.route(a, b, all), null);
  assert.deepEqual(Hex.find(a, all), {target:null, path:null});
  assert.deepEqual(Hex.route({...a,range:3},b,all), []);
  wall[5].hp = 0;
  const path = Hex.route(a, b, all);
  checkPath(a, path, b, all);
  assert.ok(path.some(p => p.c === 2 && p.r === 5));
  wall[5].team = 'b';
  wall[5].hp = 1;
  assert.equal(Hex.route(a, b, all), null);
  assert.equal(Hex.find(a, all).target, wall[5]);
});

test('target selection bypasses unreachable enemies and is independent of input order', () => {
  const a = unit(1, 3), trapped = unit(3, 3, 'b'), open = unit(1, 7, 'b');
  const wall = Array.from({length: 8}, (_, r) => unit(2, r));
  const all = [a, trapped, ...wall, open];
  assert.equal(Hex.find(a, all).target, open);
  assert.deepEqual(Hex.find(a, all), Hex.find(a, all.slice().reverse()));
  const x = unit(0, 3, 'b', 'x'), y = unit(2, 3, 'b', 'y');
  assert.deepEqual(Hex.find(a, [a,y,x]), {target:x,path:[]});
  assert.deepEqual(Hex.find(a, [a,x,y]), {target:x,path:[]});
  x.hp = 0;
  assert.equal(Hex.find(a, [a,x,y]).target, y);
  assert.equal(Hex.route(a, x, [a,x,y]), null);
  assert.equal(Hex.route(a, unit(7, 5), [a]), null);
  assert.deepEqual(Hex.find(x, [a,x,y]), {target:null,path:null});
});

test('17 units can close in without overlaps when each step checks current occupancy', () => {
  const crowd = [[0,0],[2,0],[6,0],[5,1],[1,2],[2,2],[4,2],[5,2],[3,3],
      [0,4],[1,4],[4,4],[5,4],[6,4],[0,5],[5,7],[6,7]]
    .map(([c,r],i) => unit(c,r,i<9?'a':'b', 'p'+i));
  let steps = 0;
  for (let turn = 0; turn < 12; turn++) {
    for (const a of crowd) {
      const {target, path} = Hex.find(a,crowd);
      if (!path?.length) continue;
      checkPath(a,path,target,crowd);
      Object.assign(a, path[0]);
      steps++;
      assert.equal(new Set(crowd.map(key)).size, crowd.length);
    }
  }
  assert.ok(steps > 10);
});

test('active target stays locked within range, unless no longer valid', () => {
  const a = unit(3, 2, 'a', 'p', 2), close = unit(2, 2, 'b', 'a'), locked = unit(5, 2, 'b', 'z');
  const all = [a, close, locked];
  assert.equal(Hex.find(a, all).target, close);
  assert.deepEqual(Hex.choose(a, all, locked, false), {target:locked, path:[]});
  assert.equal(Hex.choose(a, all, locked.id, true).target, locked);
  assert.equal(Hex.choose(a, [a, close], locked, true).target, close);
  for (const override of [{untargetable:true}, {team:'a'}, {hp:0}]) {
    assert.equal(Hex.choose(a, [a, close, {...locked, ...override}], locked, true).target, close);
  }
});

test('a target that just left range can be chased one step or replaced with an in-range enemy', () => {
  const a = unit(3,2), locked = unit(5,2,'b','z'), tie = unit(1,2,'b','a');
  const all = [a,locked,tie];
  assert.equal(Hex.find(a, all).target, tie);
  assert.deepEqual(Hex.choose(a, all, locked, true), {target:locked,path:[{c:4,r:2}]});
  assert.equal(Hex.choose(a, all, locked, false).target, tie);
  const close = unit(2,2,'b','near');
  assert.deepEqual(Hex.choose(a, [...all,close], locked, true), {target:close,path:[]});
  assert.equal(Hex.choose(a, [...all,unit(4,2)], locked, true).target, tie);
  locked.c = 6;
  assert.equal(Hex.choose(a, all, locked, true).target, tie);
});

test('untargetable blockers occupy space but cannot be selected or chased', () => {
  const a = unit(0,0), gate = unit(1,0,'b'), other = unit(2,0,'b');
  const all = [a,gate,other,unit(0,1)];
  gate.untargetable = true;
  assert.deepEqual(Hex.find(a,all), {target:null,path:null});
  assert.deepEqual(Hex.choose(a,all,gate,true), {target:null,path:null});
  assert.equal(Hex.route(a,gate,all), null);
  assert.equal(Hex.route(a,other,all), null);
  gate.untargetable = false;
  assert.equal(Hex.choose(a,all,other,true).target, gate);
});
