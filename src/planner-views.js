/* Fictional Planner web, German/light. Each view projects the same task objects. */
(function(root){
  var A=root.M365,M=root.PlannerModel,V=root.Views,esc=V.esc,fi=A.fi;
  var VIEW_NAMES={board:'Board',grid:'Raster',schedule:'Kalender',charts:'Diagramme'};
  var GROUP_NAMES={bucket:'Bucket',progress:'Fortschritt',owner:'Zugewiesen an'};
  function person(vm,id){return id?vm.person(id):{name:'Nicht zugewiesen',id:'unassigned'};}
  function date(t){return t.dueDate?t.dueDate.slice(8,10)+'.'+t.dueDate.slice(5,7)+'.':(t.due||'Kein Datum');}
  function late(t,view){return !!(view.asOf&&t.dueDate&&t.dueDate<view.asOf&&M.progress(t)!=='completed');}
  function status(t){return '<span class="pv-status pv-status-'+M.progress(t)+'">'+esc(M.STATUS[M.progress(t)])+'</span>';}
  function attrs(t){return ' data-task-id="'+esc(t.id)+'"'+A.ent(t.id);}
  function card(vm,t,view){
    var done=M.progress(t)==='completed';
    return '<article class="p-card pv-card'+(done?' pv-complete':'')+'"'+attrs(t)+'>'+
      ((t.labels||[]).length?'<div class="pv-labels">'+t.labels.map(function(x){return '<span>'+esc(x)+'</span>';}).join('')+'</div>':'')+
      '<p class="p-ct pv-title"><span class="pv-progress-icon '+M.progress(t)+'">'+(done?fi('check'): '')+'</span>'+esc(t.title)+'</p>'+
      '<p class="pv-card-meta"><span class="'+(late(t,view)?'pv-late':'')+'">'+fi('calendar')+esc(date(t))+'</span><span class="pv-assignee">'+A.avatar(person(vm,t.owner),24)+'</span></p>'+
      '<p class="pv-card-sub">'+esc(t.bucket)+(t.priority&&t.priority!=='medium'?' <b>'+esc(M.PRIORITY[t.priority])+'</b>':'')+'</p></article>';
  }
  function board(vm,view){
    return '<div class="p-board pv-board">'+M.groups(vm.scene.tasks,view.groupBy).map(function(g){
      var name=view.groupBy==='owner'?person(vm,g.key==='unassigned'?null:g.key).name:g.label;
      return '<section class="p-bucket pv-bucket"'+(view.groupBy==='bucket'?' data-bucket="'+esc(g.key)+'"':'')+'><header class="p-bh"><strong>'+esc(name)+' <small>'+g.tasks.length+'</small></strong>'+fi('more')+'</header><p class="p-add">'+fi('plus')+'Aufgabe hinzufügen</p>'+g.tasks.map(function(t){return card(vm,t,view);}).join('')+'</section>';
    }).join('')+'</div>';
  }
  function grid(vm,view){
    return '<table class="pv-grid"><thead><tr><th>Aufgabenname</th><th>Bucket</th><th>Zugewiesen an</th><th>Fällig</th><th>Fortschritt</th><th>Priorität</th></tr></thead><tbody>'+vm.scene.tasks.map(function(t){return '<tr'+attrs(t)+'><td><span class="pv-title">'+esc(t.title)+'</span></td><td>'+esc(t.bucket)+'</td><td><span class="pv-person">'+A.avatar(person(vm,t.owner),24)+esc(person(vm,t.owner).name)+'</span></td><td class="'+(late(t,view)?'pv-late':'')+'">'+esc(date(t))+'</td><td>'+status(t)+'</td><td>'+esc(M.PRIORITY[t.priority]||'Mittel')+'</td></tr>';}).join('')+'</tbody></table>';
  }
  function schedule(vm,view){
    var ym=view.calendarMonth,model=M.month(vm.scene.tasks,ym),months=['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
    return '<div class="pv-calendar"><header><strong>'+months[Number(ym.slice(5))-1]+' '+ym.slice(0,4)+'</strong><span>Monat '+fi('chevd')+'</span></header><div class="pv-weekdays">'+['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag'].map(function(d){return '<b>'+d+'</b>';}).join('')+'</div><div class="pv-month" style="--pv-weeks:'+(model.days.length/7)+'">'+model.days.map(function(d){return '<section class="pv-day'+(!d.inMonth?' pv-muted':'')+'"><time datetime="'+d.date+'">'+d.day+'</time>'+d.tasks.map(function(t){return '<div class="pv-calendar-task'+(M.progress(t)==='completed'?' pv-complete':'')+'"'+attrs(t)+'><span class="pv-title">'+esc(t.title)+'</span></div>';}).join('')+'</section>';}).join('')+'</div><p class="pv-calendar-note">'+model.undated+' ohne Fälligkeitsdatum · '+model.outside+' Aufgaben ausserhalb dieses Monats</p></div>';
  }
  function bars(rows,total){return rows.map(function(r){return '<div class="pv-chart-row"><span>'+esc(r.label)+'</span><div class="pv-track"><i style="width:'+(total?r.n/total*100:0)+'%;background:'+r.color+'"></i></div><b>'+r.n+'</b></div>';}).join('');}
  function charts(vm,view){
    var sum=M.summary(vm.scene.tasks,view.asOf),gs=M.groups(vm.scene.tasks,'bucket');
    return '<div class="pv-charts"><section class="pv-chart"><h3>Fortschritt</h3><p class="pv-chart-total">'+sum.total+' <span>Aufgaben</span></p>'+bars([{label:'Nicht begonnen',n:sum['not-started'],color:'#B8B8C5'},{label:'In Bearbeitung',n:sum['in-progress'],color:'#6264A7'},{label:'Abgeschlossen',n:sum.completed,color:'#107C41'}],sum.total)+'<p class="pv-chart-late">Davon überfällig: <b>'+sum.late+'</b></p></section><section class="pv-chart"><h3>Buckets</h3>'+bars(gs.map(function(g){return {label:g.label,n:g.tasks.length,color:'#6264A7'};}),sum.total)+'<p class="pv-chart-caption">Aufgaben je Bucket</p></section></div>';
  }
  function body(vm,view){return view.view==='grid'?grid(vm,view):view.view==='schedule'?schedule(vm,view):view.view==='charts'?charts(vm,view):board(vm,view);}
  function toolbar(vm,view){return '<div class="pv-toolbar"><span>'+vm.scene.tasks.length+' Aufgaben</span><span class="pv-toolbar-right">'+(view.filterOwner?'<span class="pv-filter-active">Zugewiesen an: '+esc(person(vm,view.filterOwner).name)+'</span>':'')+'<span>'+fi('filter')+'Filter</span>'+(view.view==='board'?'<span>Gruppieren nach: <b>'+GROUP_NAMES[view.groupBy]+'</b>'+fi('chevd')+'</span>':'')+'</span></div>';}
  function tabs(view){return '<div class="p-views">'+['grid','board','schedule','charts'].map(function(v){return '<span class="'+(v===view.view?'on':'')+'">'+fi(({grid:'view',board:'board',schedule:'calendar',charts:'listcheck'})[v])+esc(VIEW_NAMES[v])+'</span>';}).join('')+'</div>';}
  function embedded(vm){var view=vm.plannerView;return '<div class="pv-embedded pv-app"><header class="pv-embedded-head"><strong>'+esc(vm.plannerContext.plan.name)+'</strong>'+tabs(view)+'</header>'+toolbar(vm,view)+'<div class="pv-content">'+body(vm,view)+'</div></div>';}
  function teams(vm){var c=vm.plannerContext,copy=Object.assign({},vm,{team:c.team.name,world:{id:c.team.id},scene:Object.assign({},vm.scene,{workspace:true})});return A.teams(copy,{tab:'tasks',annot:false});}
  function render(vm,o){
    var view=vm.plannerView,c=vm.plannerContext,privatePlan=c&&c.plan.scope==='personal',me=person(vm,c?c.viewer:vm.scene.members[0]);
    if(view.surface==='teams'&&c)return teams(vm);
    var body=view.view==='grid'?grid(vm,view):view.view==='schedule'?schedule(vm,view):view.view==='charts'?charts(vm,view):board(vm,view);
    return A.frame('m3-planner pv-app','Planner, nachgebildet: '+vm.team+' – '+VIEW_NAMES[view.view],
      '<div class="p-top">'+fi('waffle','p-waf')+'<span class="pv-app-logo">'+fi('board')+'</span><strong>Planner</strong><span class="p-tr">'+fi('gear')+A.avatar(me,30)+'</span></div>'+
      '<nav class="p-nav"><p class="pv-create">'+fi('plus')+'Neuen Plan erstellen</p><ul><li>'+fi('sun')+'Mein Tag</li><li>'+fi('listcheck')+'Meine Aufgaben</li><li>'+fi('board')+'Meine Pläne</li></ul><p class="p-k">Angeheftet</p><ul><li class="on"><span class="p-ic p-ic-0">'+esc(V.initials(vm.team))+'</span><span>'+esc(vm.team)+(c?'<small>'+(privatePlan?'Nur für mich':esc(c.team.name))+'</small>':'')+'</span></li></ul></nav>'+
      '<section class="p-main"><header class="p-head"><div><p class="pv-plan-crumb">Meine Pläne <span>›</span> '+(privatePlan?'Persönlich':c?esc(c.team.name):'')+'</p><p class="p-name">'+esc(vm.team)+' '+fi('star')+'</p>'+tabs(view)+'</div><span class="p-ha">'+(privatePlan?'<span class="pv-private-badge">'+fi('lock')+'Nur für mich</span>':'<span class="p-mem">'+vm.scene.members.slice(0,4).map(function(id){return A.avatar(person(vm,id),26);}).join('')+'</span><span>'+fi('people')+'Mitglieder</span>')+'</span></header>'+
      toolbar(vm,view)+'<div class="pv-content">'+body+'</div></section>');
  }
  function placement(vm){
    var c=vm.plannerContext,privatePlan=c.plan.scope==='personal',copy=Object.assign({},vm,{plannerView:Object.assign({},vm.plannerView,{surface:privatePlan?'web':'teams'})});
    var left=privatePlan?'<section class="pv-personal-place">'+A.avatar(person(vm,c.plan.owner),64)+'<p>Mein persönlicher Bereich</p><h3>'+esc(c.plan.name)+'</h3><div class="pv-personal-board">'+fi('board')+'<span>Mein eigener Plan</span></div><p class="pv-personal-caption">Nur für mich.<br>Ohne Zuordnung zu einem Team.</p></section>':root.WorkspaceView.house(c.team,c.channels,c.team.id==='onboarding'?1:0,'planner-'+c.plan.id,c.channel,false,false,{plannerPlan:c.plan});
    return '<div class="slide wp-slide wp-house-slide wp-house-scene pv-placement" style="width:1920px;height:1080px"><header class="wp-house-head"><p class="wp-eyebrow">'+(privatePlan?'Meine Arbeit · Persönlicher Plan':'Unsere Arbeit · Plan im Teams-Haus')+'</p><h2>'+esc(vm.title)+'</h2></header><div class="wp-house-compare"><div>'+left+'</div><div class="wp-house-app">'+render(copy,{})+'</div></div><footer class="wp-house-foot"><span class="pv-placement-path">'+(privatePlan?'Mara · Planner · Meine Pläne · Persönlich':esc(c.team.name)+' <b>›</b> '+esc(c.channel.name)+' <b>›</b> Registerkarte «'+esc(c.plan.name)+'»')+'</span><span>'+(privatePlan?'Ein privates Team kann dagegen mehrere Mitglieder haben.':'Registerkarte = Zugang zum Plan. Der Plan bleibt derselbe.')+'</span></footer></div>';
  }
  root.PlannerViews={render:render,embedded:embedded,placement:placement};
})(window);
