/* Pure Planner projections. A filter is a view, never an access-control boundary. */
(function(root,factory){var api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.PlannerModel=api;})(typeof window!=='undefined'?window:globalThis,function(){
  var VIEWS=['board','grid','schedule','charts'], GROUPS=['bucket','progress','owner'];
  var PROGRESS=['not-started','in-progress','completed'];
  var STATUS={'not-started':'Nicht begonnen','in-progress':'In Bearbeitung',completed:'Abgeschlossen'};
  var PRIORITY={urgent:'Dringend',important:'Wichtig',medium:'Mittel',low:'Niedrig'};
  var obj=function(x){return !!x&&typeof x==='object'&&!Array.isArray(x);};
  function validDate(x){if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x))return false;var d=new Date(x+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===x;}
  function progress(t){return PROGRESS.indexOf(t.progress)>=0?t.progress:(t.done?'completed':'not-started');}
  function select(tasks,sc){return tasks.filter(function(t){return !sc.filterOwner||t.owner===sc.filterOwner;});}
  function groups(tasks,by){
    var keys=by==='progress'?PROGRESS.slice():[];
    tasks.forEach(function(t){var key=by==='progress'?progress(t):by==='owner'?(t.owner||'unassigned'):(t.bucket||'Aufgaben');if(keys.indexOf(key)<0)keys.push(key);});
    return keys.map(function(k){return {key:k,label:by==='progress'?STATUS[k]:k,tasks:tasks.filter(function(t){return (by==='progress'?progress(t):by==='owner'?(t.owner||'unassigned'):(t.bucket||'Aufgaben'))===k;})};});
  }
  function summary(tasks,asOf){
    var counts={'not-started':0,'in-progress':0,completed:0,late:0,total:tasks.length};
    tasks.forEach(function(t){counts[progress(t)]++;if(asOf&&t.dueDate&&t.dueDate<asOf&&progress(t)!=='completed')counts.late++;});return counts;
  }
  function month(tasks,ym){
    var first=new Date(ym+'-01T00:00:00Z'),start=new Date(first),weekday=(first.getUTCDay()+6)%7;start.setUTCDate(1-weekday);
    var last=new Date(first);last.setUTCMonth(first.getUTCMonth()+1);last.setUTCDate(0);
    var cells=Math.max(35,Math.ceil((weekday+last.getUTCDate())/7)*7);
    var days=[];for(var i=0;i<cells;i++){var d=new Date(start);d.setUTCDate(start.getUTCDate()+i);var iso=d.toISOString().slice(0,10);days.push({date:iso,day:d.getUTCDate(),inMonth:iso.slice(0,7)===ym,tasks:tasks.filter(function(t){return t.dueDate===iso;})});}
    return {days:days,undated:tasks.filter(function(t){return !t.dueDate;}).length,outside:tasks.filter(function(t){return t.dueDate&&t.dueDate.slice(0,7)!==ym;}).length};
  }
  function context(p,sc){
    if(!sc.plan)return null;
    var plan=p.plannerPlans.find(function(x){return x.id===sc.plan;}),nodes=p.workspace?p.workspace.nodes:[];
    var team=nodes.find(function(n){return n.id===plan.root;}),channel=nodes.find(function(n){return n.id===plan.channel;});
    return {plan:plan,team:team||null,channel:channel||null,channels:team?nodes.filter(function(n){return n.kind==='channel'&&n.parent===team.id;}):[],viewer:sc.viewer,members:plan.scope==='personal'?[plan.owner]:team.members,surface:sc.surface||'web'};
  }
  function tasks(p,stateId,planId){
    var st=p.states.find(function(s){return s.id===stateId;});
    return p.tasks.filter(function(t){return st.tasks[t.id]&&st.tasks[t.id].planId===planId;}).map(function(t){return Object.assign({},t,st.tasks[t.id]);});
  }
  function checkContexts(p,err){
    var people=Array.isArray(p.people)?p.people:[],nodes=obj(p.workspace)&&Array.isArray(p.workspace.nodes)?p.workspace.nodes:[],plans=Array.isArray(p.plannerPlans)?p.plannerPlans:[];
    function knownPerson(id){return people.some(function(x){return x&&x.id===id;});}
    if(p.plannerPlans!=null){
      if(p.capabilityVersion<8)err('planner-version','plannerPlans','Plan-Kontexte brauchen capabilityVersion 8.');
      if(!Array.isArray(p.plannerPlans)||!plans.length||plans.length>4)err('planner-plans','plannerPlans','Eine bis vier Plan-Definitionen angeben.');
      plans.forEach(function(plan,i){var path='plannerPlans['+i+']';if(!obj(plan)){err('planner-plan',path,'Plan muss ein Objekt sein.');return;}
        if(typeof plan.id!=='string'||!/^[a-z][a-z0-9-]{0,39}$/.test(plan.id)||plans.filter(function(x){return x&&x.id===plan.id;}).length!==1)err('planner-plan-id',path+'.id','Eindeutige Plan-ID angeben.');
        if(typeof plan.name!=='string'||!plan.name.trim()||plan.name.length>40)err('planner-plan-name',path+'.name','Planname braucht 1–40 Zeichen.');
        if(!['group','personal'].includes(plan.scope))err('planner-plan-scope',path+'.scope','Möglich: group oder personal.');
        if(plan.scope==='group'){
          var team=nodes.find(function(n){return n&&n.id===plan.root&&n.kind==='team';}),channel=nodes.find(function(n){return n&&n.id===plan.channel&&n.kind==='channel';});
          if(!team)err('planner-plan-root',path+'.root','Bestehendes Team / Haus wählen.');
          if(!channel||!team||channel.parent!==team.id)err('planner-plan-channel',path+'.channel','Zugang über einen Standardkanal dieses Teams wählen.');
          if(plan.owner!=null)err('planner-plan-scope',path+'.owner','Ein Gruppenplan hat hier keine persönliche Besitzer-ID.');
        }else if(plan.scope==='personal'){
          if(!knownPerson(plan.owner))err('planner-plan-owner',path+'.owner','Besitzende Person angeben.');
          if(plan.root!=null||plan.channel!=null)err('planner-plan-scope',path,'Ein persönlicher Plan hat kein Team-Haus und keine Kanal-Registerkarte.');
        }
      });
    }
    (Array.isArray(p.states)?p.states:[]).forEach(function(st,si){if(!obj(st)||!obj(st.tasks))return;Object.entries(st.tasks).forEach(function(entry){var id=entry[0],t=entry[1];if(!obj(t)||t.planId==null)return;var path='states['+si+'].tasks.'+id,plan=plans.find(function(x){return x&&x.id===t.planId;});
      if(!plan){err('planner-task-plan',path+'.planId','Unbekannte Plan-ID.');return;}
      if(plan.scope==='personal'&&(t.list!=='personal'||t.owner!==plan.owner))err('planner-personal-task',path,'Persönlicher Plan: Aufgaben gehören ausschliesslich dieser Person.');
      if(plan.scope==='group'){
        var team=nodes.find(function(n){return n&&n.id===plan.root;});
        if(t.list!=='plan'||(t.owner!=null&&team&&Array.isArray(team.members)&&!team.members.includes(t.owner)))err('planner-group-task',path,'Teamplan: Aufgabe und zuständige Person müssen zum Team gehören.');
      }
    });});
    (Array.isArray(p.scenes)?p.scenes:[]).forEach(function(sc,i){if(!obj(sc))return;var isPlan=['planner','planner-task','planner-placement'].includes(sc.profile),path='scenes['+i+']';if(!isPlan)return;
      if(sc.profile==='planner-placement'&&p.capabilityVersion<8)err('planner-version',path,'Die Plan-Verortung braucht capabilityVersion 8.');
      if(sc.surface!=null&&!['web','teams'].includes(sc.surface))err('planner-surface',path+'.surface','Möglich: web oder teams.');
      if(!sc.plan){if(plans.length||sc.profile==='planner-placement'||sc.surface!=null)err('planner-scene-plan',path+'.plan','Eine bestehende Plan-ID für diese Szene wählen.');return;}
      var plan=plans.find(function(x){return x&&x.id===sc.plan;});if(!plan){err('planner-scene-plan',path+'.plan','Unbekannte Plan-ID.');return;}
      if(!knownPerson(sc.viewer))err('planner-viewer',path+'.viewer','Ansicht einer vorhandenen Person wählen.');
      var team=nodes.find(function(n){return n&&n.id===plan.root;});
      if(plan.scope==='personal'&&sc.viewer!==plan.owner)err('planner-viewer-access',path+'.viewer','Persönlichen Plan nur aus Sicht seiner Besitzerperson zeigen.');
      if(plan.scope==='group'&&team&&Array.isArray(team.members)&&!team.members.includes(sc.viewer))err('planner-viewer-access',path+'.viewer','Die Person muss Mitglied dieses Teamplans sein.');
      if(sc.surface==='teams'&&plan.scope!=='group')err('planner-surface',path+'.surface','Persönliche Pläne erscheinen hier nicht als gemeinsame Kanal-Registerkarte.');
      if(sc.profile==='planner-placement'&&!(Array.isArray(p.states)&&p.states.some(function(st){return st&&st.id===sc.state;})))err('planner-state',path+'.state','Bestehenden Zustand wählen.');
    });
  }
  function check(p,err,warn){
    checkContexts(p,err);
    var people=Array.isArray(p.people)?p.people:[],states=Array.isArray(p.states)?p.states:[],scenes=Array.isArray(p.scenes)?p.scenes:[],docs=Array.isArray(p.documents)?p.documents:[];
    function error(code,path,msg){err(code,path,msg);}
    states.forEach(function(st,si){if(!obj(st)||!obj(st.tasks))return;Object.keys(st.tasks).forEach(function(id){var t=st.tasks[id],path='states['+si+'].tasks.'+id;if(!obj(t))return;
      ['dueDate','startDate','priority','labels','documentIds'].forEach(function(k){if(t[k]!=null&&p.capabilityVersion<8)error('planner-version',path+'.'+k,'Dieses Planner-Feld braucht capabilityVersion 8.');});
      ['dueDate','startDate'].forEach(function(k){if(t[k]!=null&&!validDate(t[k]))error('planner-date',path+'.'+k,'Ein gültiges Datum im Format YYYY-MM-DD angeben.');});
      if(validDate(t.startDate)&&validDate(t.dueDate)&&t.startDate>t.dueDate)error('planner-date-order',path+'.startDate','Startdatum muss vor oder am Fälligkeitsdatum liegen.');
      if(t.priority!=null&&(typeof t.priority!=='string'||!Object.prototype.hasOwnProperty.call(PRIORITY,t.priority)))error('planner-priority',path+'.priority','Möglich: urgent, important, medium, low.');
      if(t.labels!=null&&(!Array.isArray(t.labels)||t.labels.length>3||t.labels.some(function(x){return typeof x!=='string'||!x.trim()||x.length>24;})))error('planner-labels',path+'.labels','Höchstens drei Bezeichnungen mit jeweils 1–24 Zeichen.');
      if(t.documentIds!=null){if(!Array.isArray(t.documentIds)||t.documentIds.length>2)error('planner-documents',path+'.documentIds','Höchstens zwei Dokument-IDs.');else t.documentIds.forEach(function(id,j){if(!docs.some(function(d){return d&&d.id===id;}))error('planner-document',path+'.documentIds['+j+']','Dokument-ID ist unbekannt.');});}
    });});
    scenes.forEach(function(sc,i){if(!obj(sc)||!['planner','planner-placement'].includes(sc.profile))return;var path='scenes['+i+']';
      var keys=['view','groupBy','filterOwner','asOf','calendarMonth'];
      keys.forEach(function(k){if(sc[k]!=null&&p.capabilityVersion<8)error('planner-version',path+'.'+k,'Planner-Ansichten brauchen capabilityVersion 8.');});
      if(sc.view==null){if(keys.slice(1).some(function(k){return sc[k]!=null;}))error('planner-view',path+'.view','Für Planner-Ansichtsfelder auch view angeben.');return;}
      if(VIEWS.indexOf(sc.view)<0)error('planner-view',path+'.view','Möglich: board, grid, schedule, charts.');
      if(sc.groupBy!=null&&GROUPS.indexOf(sc.groupBy)<0)error('planner-group',path+'.groupBy','Möglich: bucket, progress, owner.');
      if(sc.view!=='board'&&sc.groupBy!=null)error('planner-group',path+'.groupBy','groupBy gilt nur für die Board-Ansicht.');
      if(sc.filterOwner!=null&&!people.some(function(x){return x&&x.id===sc.filterOwner;}))error('planner-filter-owner',path+'.filterOwner','Eine vorhandene Personen-ID für den Ansichtsfilter wählen.');
      if(sc.asOf!=null&&!validDate(sc.asOf))error('planner-asof',path+'.asOf','Stichtag als YYYY-MM-DD angeben.');
      if(sc.view==='schedule'&&(typeof sc.calendarMonth!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(sc.calendarMonth)))error('planner-month',path+'.calendarMonth','Kalendermonat als YYYY-MM angeben.');
      var state=states.find(function(s){return s&&s.id===sc.state;}),tasks=state&&obj(state.tasks)?Object.keys(state.tasks).filter(function(id){return obj(state.tasks[id])&&(sc.plan?state.tasks[id].planId===sc.plan:state.tasks[id].list==='plan');}).map(function(id){return state.tasks[id];}):[];tasks=select(tasks,sc);
      if(tasks.length>8)error('planner-fit',path+'.state','Höchstens acht sichtbare Aufgaben pro Ansicht.');
      if(sc.view==='board'){var gs=groups(tasks,sc.groupBy||'bucket');if(gs.length>4)error('planner-fit',path+'.groupBy','Höchstens vier Board-Spalten.');if(gs.some(function(g){return g.tasks.length>4;}))error('planner-fit',path+'.state','Höchstens vier Karten pro Spalte. Für längere Listen Raster verwenden.');}
      if(sc.view==='schedule'&&typeof sc.calendarMonth==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(sc.calendarMonth)){
        var counts={};tasks.forEach(function(t){if(validDate(t.dueDate))counts[t.dueDate]=(counts[t.dueDate]||0)+1;});if(Object.values(counts).some(function(n){return n>2;}))error('planner-fit',path+'.calendarMonth','Höchstens zwei Aufgaben pro Kalendertag.');
        if(tasks.some(function(t){return !t.dueDate;}))warn('planner-undated',path+'.state','Aufgaben ohne dueDate werden neben dem Kalender gezählt; es wird kein Datum erfunden.');
      }
    });
  }
  return {VIEWS:VIEWS,GROUPS:GROUPS,STATUS:STATUS,PRIORITY:PRIORITY,validDate:validDate,progress:progress,select:select,groups:groups,summary:summary,month:month,check:check,context:context,tasks:tasks};
});
