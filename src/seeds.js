import { N, E, S, WST } from './game.js';

const traceA = [['fork',0,3,2],['corner',2,1,3],['fan',0,1,1],['tee',2,3,0],['line',1,3,5],['elbow',0,4,4],['cross',3,4,6]];
const alternativeA = [['line',1,3,5],['corner',3,3,2],['fork',3,1,3],['fan',0,1,1],['zig',1,0,5],['elbow',0,4,4],['cross',3,4,6]];
const traceB = [['fork',2,3,3],['corner',0,1,3],['fan',0,3,1],['tee',3,2,5],['zig',0,0,1],['line',3,1,5]];
const alternativeB = [['fan',0,1,2],['stub',1,3,3],['fork',0,3,1],['line',0,0,1],['corner',0,0,4],['zig',3,1,5]];
const traceC = [['fork',1,2,5],['corner',1,1,7],['fan',1,3,7],['tee',3,1,3],['zig',1,3,1],['stub',3,4,5]];
const alternativeC = [['fan',3,3,5],['corner',1,2,7],['fork',2,4,3],['zig',1,3,1],['elbow',3,1,4],['stub',1,1,6]];
const deck = order => Array.from({ length: 4 }, () => order).flat();
const supplyA = deck(['fork','line','elbow','corner','fan','tee','zig','stub','cross']);
const supplyB = deck(['fan','stub','line','corner','fork','zig','elbow','tee','cross']);
const baseCells = (sub, rubble) => [{ x:sub[0], y:sub[1], kind:'substation' }, ...rubble.map(([x,y]) => ({x,y,kind:'rubble'}))];

export const SEEDS = [
  { id:'neighborhood-a', name:'해솔동', episode:'1', theme:'sunny', mood:'햇살 주택가 · 골목 화재', callout:'화재를 지우면 다음 전선이 지나갈 칸이 열립니다.', title:'첫 불빛', story:'소방서를 깨워 두 칸의 화재를 지우고 골목을 잇습니다.', challenge:{kind:'turns',value:8,label:'8턴 안에 복구'}, turnLimit:10,
    cells:[...baseCells([3,4], [[0,0],[5,2],[2,6]]), {x:3,y:0,kind:'fire',hazardGroupId:'a-fire'}, {x:3,y:1,kind:'fire',hazardGroupId:'a-fire'}],
    facilities:[{id:'a-fire',type:'fire_station',x:5,y:3,entryMask:WST,hazardGroupId:'a-fire',crisis:7,priority:0},{id:'a-hospital',type:'hospital',x:0,y:1,entryMask:E,crisis:9,priority:1},{id:'a-house',type:'house',x:4,y:8,entryMask:N,crisis:11,priority:2}],
    hazardGroups:[{id:'a-fire',type:'fire',cells:[{x:3,y:0},{x:3,y:1}]}], supplyDecks:[supplyA,supplyB], winningTrace:traceA, alternativeTrace:alternativeA },
  { id:'neighborhood-b', name:'푸른시장', episode:'2', theme:'market', mood:'비 내리는 시장 · 병원 골든타임', callout:'병원을 먼저 살리면 다른 시설의 위기 시간이 늘어납니다.', title:'골든타임', story:'병원의 마지막 전력을 되살려 다른 시설에 시간을 보탭니다.', challenge:{kind:'reroute',label:'리라우트 없이 복구'}, turnLimit:10, failureMode:'any_deadline',
    cells:[...baseCells([2,4], [[1,0],[5,2],[0,6],[3,8]]), {x:0,y:0,kind:'fire',hazardGroupId:'b-fire'}],
    facilities:[{id:'b-hospital',type:'hospital',x:0,y:3,entryMask:E,crisis:8,priority:0},{id:'b-house',type:'house',x:5,y:1,entryMask:WST,crisis:2,priority:1},{id:'b-fire',type:'fire_station',x:1,y:8,entryMask:N,hazardGroupId:'b-fire',crisis:8,priority:2}],
    hazardGroups:[{id:'b-fire',type:'fire',cells:[{x:0,y:0}]}], supplyDecks:[supplyA,supplyB], winningTrace:traceB, alternativeTrace:alternativeB },
  { id:'neighborhood-c', name:'별빛골목', episode:'3', theme:'night', mood:'밤 골목 · 주민 대피', callout:'주택 두 칸이 비면 새로운 우회로가 열립니다.', title:'집으로 가는 길', story:'두 칸을 차지한 주택을 구조해 막힌 골목을 동시에 엽니다.', challenge:{kind:'first_rescue',value:'house',label:'주택을 가장 먼저 구조'}, turnLimit:10,
    cells:[...baseCells([3,4], [[1,8],[5,6],[0,4]]), {x:0,y:8,kind:'fire',hazardGroupId:'c-fire'}],
    facilities:[{id:'c-house',type:'house',x:5,y:5,entryMask:WST,crisis:7,priority:0,cells:[{x:5,y:5,entryMask:WST},{x:5,y:4,entryMask:WST}]},{id:'c-fire',type:'fire_station',x:0,y:7,entryMask:E,hazardGroupId:'c-fire',crisis:9,priority:1},{id:'c-hospital',type:'hospital',x:4,y:0,entryMask:S,crisis:11,priority:2}],
    hazardGroups:[{id:'c-fire',type:'fire',cells:[{x:0,y:8}]}], supplyDecks:[supplyA,supplyB], winningTrace:traceC, alternativeTrace:alternativeC }
];
