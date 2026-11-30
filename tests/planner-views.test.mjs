import test from 'node:test';
import assert from 'node:assert/strict';
import PC from '../src/project-core.js';
import M from '../src/planner-model.js';
import E from '../src/planner-examples.js';
import {getCapabilities,getExample} from '../tools/ops.mjs';

test('all four use cases are discoverable, valid, and preserve task identity between views',()=>{
  for(const kind of E.kinds){
    assert.ok(getCapabilities().examples.includes(kind));
    const p=getExample(kind);assert.deepEqual(PC.validate(p).errors,[]);
    const board=PC.compileScene(p,'sc-main'), grid=PC.compileScene(p,'sc-grid');
    assert.deepEqual(board.scene.tasks.map(t=>t.id),grid.scene.tasks.map(t=>t.id));
    assert.equal(PC.compileScene(p,'sc-detail').taskDetail.task.attachments[0].id,'d-arbeitsstand');
  }
});
test('new views and task fields require capability 8; legacy projects still work',()=>{
  const legacy=PC.template();legacy.capabilityVersion=6;assert.equal(PC.validate(legacy).ok,true);
  assert.equal(PC.compileScene(legacy,legacy.scenes[0].id).plannerView,null);
  const p=E.example(E.kinds[0]);p.capabilityVersion=6;
  assert.ok(PC.validate(p).errors.some(e=>e.code==='planner-version'));
});
test('buckets and progress are independent projections, owner filter changes no source data',()=>{
  const p=E.example('planner-one-to-one'),snapshot=JSON.stringify(p);
  const tasks=PC.compileScene(p,'sc-schedule').scene.tasks;
  assert.equal(tasks.length,4);assert.equal(M.select(tasks,{filterOwner:'mara'}).length,3);
  assert.equal(M.groups(tasks,'bucket').length,2);
  assert.deepEqual(M.groups(tasks,'progress').map(g=>g.key),['not-started','in-progress','completed']);
  assert.equal(PC.compileScene(p,'sc-grid').scene.tasks.every(t=>t.owner==='mara'),true);
  assert.equal(JSON.stringify(p),snapshot);
});
test('chart totals and overdue status use explicit dates, not the host clock or display labels',()=>{
  const tasks=[{progress:'completed',dueDate:'2026-11-01'},{progress:'in-progress',dueDate:'2026-11-29'},{progress:'not-started',dueDate:'2026-11-30'},{done:false,due:'gestern'}];
  assert.deepEqual(M.summary(tasks,'2026-11-30'),{'not-started':2,'in-progress':1,completed:1,late:1,total:4});
  assert.equal(M.summary(tasks).late,0);
});
test('calendar is Monday-first and leap-year safe, counting tasks without invented dates',()=>{
  const m=M.month([{id:'leap',dueDate:'2028-02-29'},{dueDate:'2028-03-12'},{due:'Dienstag'}],'2028-02');
  assert.equal(m.days.length,35);assert.equal(m.days[0].date,'2028-01-31');
  assert.equal(M.month([],'2026-03').days.length,42);
  assert.equal(m.days.find(d=>d.date==='2028-02-29').tasks[0].id,'leap');
  assert.equal(m.undated,1);assert.equal(m.outside,1);
  assert.equal(M.validDate('2027-02-29'),false);assert.equal(M.validDate('2028-02-29'),true);
});
test('malformed new fields produce diagnostics rather than throwing',()=>{
  for(const [field,value] of [['dueDate',{}],['startDate',[]],['priority',{}],['labels',[{}]],['documentIds',['unknown']]]){
    const p=E.example(E.kinds[0]);p.states[0].tasks['t-merkblatt'][field]=value;
    assert.doesNotThrow(()=>PC.validate(p));assert.equal(PC.validate(p).ok,false,field);
  }
  for(const [field,value] of [['view',{}],['groupBy',{}],['filterOwner',{}],['asOf',{}],['calendarMonth',{}]]){
    const p=E.example(E.kinds[0]);p.scenes[2][field]=value;
    assert.doesNotThrow(()=>PC.validate(p));assert.equal(PC.validate(p).ok,false,field);
  }
  const p=E.example(E.kinds[0]);p.states[0].tasks['t-merkblatt'].startDate='2027-01-01';
  assert.ok(PC.validate(p).errors.some(e=>e.code==='planner-date-order'));
});
test('oversized boards and invalid calendar dates fail before export',()=>{
  const p=E.example('planner-year');p.scenes[5].filterOwner=null;
  assert.ok(PC.validate(p).errors.some(e=>e.code==='planner-fit'));
  p.scenes[5].filterOwner='mara';p.scenes[2].calendarMonth='2027-13';
  assert.ok(PC.validate(p).errors.some(e=>e.code==='planner-month'));
});
test('the ISO date is canonical in boards, task details and all task projections',()=>{
  const p=E.example(E.kinds[0]);p.states[0].tasks['t-merkblatt'].dueDate='2026-12-09';
  assert.equal(PC.compileScene(p,'sc-main').scene.tasks[0].due,'09.12.');
  assert.equal(PC.compileScene(p,'sc-detail').taskDetail.task.due,'09.12.');
  p.scenes[0].view='';assert.ok(PC.validate(p).errors.some(e=>e.code==='planner-view'));
});
test('one team plan has the same task IDs in its house, Teams tab and Planner app',()=>{
  const p=E.placement();assert.deepEqual(PC.validate(p).errors,[]);
  assert.ok(getCapabilities().examples.includes('planner-placement'));
  assert.equal(getExample('planner-placement').plannerPlans.length,3);
  const models=['sc-house','sc-teams','sc-web'].map(id=>PC.compileScene(p,id));
  assert.ok(models.every(m=>m.plannerContext.plan.id==='team-pendenzen'));
  assert.deepEqual(models[0].scene.tasks.map(t=>t.id),models[1].scene.tasks.map(t=>t.id));
  assert.deepEqual(models[1].scene.tasks.map(t=>t.id),models[2].scene.tasks.map(t=>t.id));
  assert.equal(models[0].plannerContext.team.id,'campus');assert.equal(models[0].plannerContext.channel.id,'organisation');
});
test('personal plans contain only the owner’s personal tasks and no team/channel context',()=>{
  const m=PC.compileScene(E.placement(),'sc-private');
  assert.equal(m.plannerContext.plan.scope,'personal');assert.equal(m.plannerContext.team,null);
  assert.equal(m.plannerContext.channel,null);assert.deepEqual(m.scene.members,['mara']);
  assert.equal(m.scene.tasks.length,2);assert.ok(m.scene.tasks.every(t=>t.owner==='mara'&&t.list==='personal'));
});
test('context validation rejects wrong viewer, cross-house tabs and cross-plan assignments',()=>{
  const cases=[p=>p.scenes[4].viewer='sophie',p=>p.scenes[4].surface='teams',p=>p.plannerPlans[0].channel='pilot',p=>p.states[0].tasks['t-lesen'].owner='sophie',p=>p.states[0].tasks['t-merkblatt'].planId='mara-private',p=>p.scenes[1].plan='unknown'];
  for(const change of cases){const p=E.placement();change(p);assert.doesNotThrow(()=>PC.validate(p));assert.equal(PC.validate(p).ok,false);}
});
test('plan definitions tolerate malformed JSON without throwing or silently making a private plan shared',()=>{
  for(const v of [null,5,[],{},[null],[{}],['x']]){const p=E.placement();p.plannerPlans=v;assert.doesNotThrow(()=>PC.validate(p));assert.equal(PC.validate(p).ok,false);}
  const p=E.placement();p.plannerPlans[2].root='campus';assert.ok(PC.validate(p).errors.some(e=>e.code==='planner-plan-scope'));
});
test('a person filter does not alter the plan’s team, membership or scope',()=>{
  const p=E.placement();p.scenes[2].filterOwner='mara';const m=PC.compileScene(p,'sc-web');
  assert.equal(m.scene.tasks.length,1);assert.equal(m.plannerContext.plan.scope,'group');assert.equal(m.scene.members.length,5);
});
test('person-reference repair follows personal plan ownership, viewer and filters together',()=>{
  const p=E.placement();p.scenes[2].filterOwner='mara';const q=PC.replacePersonRef(p,'mara','sophie');
  assert.equal(q.plannerPlans[2].owner,'sophie');assert.equal(q.scenes[2].filterOwner,'sophie');
  assert.equal(PC.compileScene(q,'sc-private').scene.tasks.every(t=>t.owner==='sophie'),true);
  assert.equal(PC.validate(q).ok,true);assert.equal(p.plannerPlans[2].owner,'mara');
});
