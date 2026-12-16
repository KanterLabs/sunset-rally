import { COURTS, RULES, BOSSES } from '../../shared/arcade.js'
import { GEAR, quests } from '../profile.js'
import { $, icon, panel, series } from './ui.js'

const venueIcons=['Sunset','Building2','Ship','Mountain','Orbit','CloudRain']
const accents=['#ffca53','#ff63bd','#64edf0','#ff8951','#bc9aff','#84e09a']

function row(action,symbol,title,detail='',end='ChevronRight',color='#ffe253',attributes='') {
  return '<button class="list-item" style="--accent:'+color+'" data-act="'+action+'" '+attributes+'>'+
    '<span class="badge">'+icon(symbol)+'</span><span>'+title+(detail?'<small>'+detail+'</small>':'')+
    '</span>'+icon(end)+'</button>'
}
export function updateHome(p) {
  $('#selected-rule').textContent=RULES[p.rule][0]
  $('#venue span').textContent=COURTS[p.arena]
  $('#club small').textContent=quests(p).filter(q=>q.done).length+'/3'
}
export function chooseCourt(p) {
  panel('Choose court','<div class="list">'+COURTS.map((title,i)=>row('court'+i,venueIcons[i],title,
    i===4?'Zero-G drift':'',p.arena===i?'Check':'ChevronRight',accents[i])).join('')+'</div>')
}
export function chooseRules(p) {
  panel('Match rules','<p class="caption">For CPU, same-device and hosted games</p><div class="list">'+
    RULES.map(([title,detail],i)=>row('rule'+i,['Play','Orbit','Target','Zap'][i],title,detail,
      p.rule===i?'Check':'ChevronRight',accents[i])).join('')+'</div>')
}
export function bosses(p) {
  panel('Boss tour','<p class="caption">'+p.beat.length+' / 5 defeated · Choose a rival</p><div class="list">'+
    BOSSES.map((b,i)=>row('boss'+i,b.icon,b.name+' <em>· '+COURTS[b.court]+'</em>',b.style,
      p.beat.includes(i)?'Check':'ChevronRight',b.color)).join('')+'</div>')
}
function records(p) {
  const r=p.rivalries[p.lastDuel]
  const values=[['Longest rally',p.best],['Fastest shot',p.fastest+' km/h'],['Best comeback',p.comeback+' pts'],
    ['Perfect hits',p.perfect],['Matches won',p.wins+' / '+p.games],['Bosses beaten',p.beat.length+' / 5']]
  return '<div class="numbers">'+values.map(([label,n])=>'<div>'+label+'<strong>'+n+'</strong></div>').join('')+'</div>'+
    (r?'<p class="rivalry">'+(p.lastDuel==='local'?'Same device · P1':'Last online rival')+'<strong>'+series(r)+'</strong></p>':'')+
    '<small>Saved in this browser. Shared device records count for P1.</small>'
}
function daily(p) {
  return quests(p).map(q=>'<div class="task"><span>'+q.name+'</span><b>'+(q.done?'Done':q.count+' / '+q.goal)+
    '</b><progress value="'+q.count+'" max="'+q.goal+'"></progress></div>').join('')+
    '<small>New goals at midnight UTC. Finish one to unlock the rainbow trail.</small>'
}
function gear(p) {
  return '<div class="list">'+GEAR.map(g=>{
    const owned=!!(p.unlocked&g.bit), equipped=!!(p.gear&g.bit)
    return row('gear'+g.bit,g.icon,g.name,owned?(equipped?'Equipped':'Tap to equip'):g.goal,
      !owned?'Lock':equipped?'Check':'Plus',g.bit===4?'#a3ebff':g.bit===2?'#ff896d':'#ffdb54',
      owned?'aria-pressed="'+equipped+'"':'disabled')
  }).join('')+'</div><small>Equipped gear is visible to online opponents.</small>'
}
export function club(p,tab='daily') {
  const tabs=['daily','records','gear'].map(id=>
    '<button data-act="'+id+'" aria-pressed="'+(tab===id)+'">'+id+'</button>').join('')
  const body={daily,records,gear}[tab](p)
  panel('My progress','<div class="club"><div class="tabs">'+tabs+'</div>'+body+'</div>')
}
