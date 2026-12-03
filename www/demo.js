// JIM demo data – loaded only for ?demo=1 (screenshots / previews).
// Everything here is fictional sample data for a made-up user. No real person's stats, foods, or tokens.
// Dates are generated relative to today so the dashboard always looks current.
(function(){
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const day=n=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()-n);return iso(d)};
const F=(item,brand,cal,p,c,f,servings)=>({item,brand,cal,p,c,f,servings:servings||1});
const M={
  Breakfast:[
    [F('Overnight oats','Rolled oats, almond milk',340,14,52,8),F('Banana','',105,1,27,0)],
    [F('Egg white omelet','Spinach, peppers',210,30,6,6),F('Sourdough toast','',150,5,28,1,1),F('Black coffee','',5,0,1,0)],
    [F('Greek yogurt bowl','Nonfat, mixed berries',260,24,34,3),F('Granola','',140,3,22,5,0.5)],
    [F('Protein pancakes','',380,32,44,8),F('Blueberries','',60,1,15,0)]
  ],
  Lunch:[
    [F('Chicken rice bowl','Grilled chicken, jasmine rice',610,48,72,12),F('Side salad','Light vinaigrette',90,2,8,6)],
    [F('Turkey wrap','Whole wheat',480,36,44,16),F('Apple','',95,0,25,0)],
    [F('Steak burrito bowl','Brown rice, black beans, salsa',690,46,78,18)],
    [F('Tuna salad sandwich','',520,38,46,18),F('Baby carrots','',35,1,8,0)]
  ],
  Dinner:[
    [F('Baked salmon','',360,38,0,22),F('Roasted potatoes','',220,4,38,6),F('Green beans','',45,2,9,0)],
    [F('Lean beef pasta','Marinara',640,42,78,14)],
    [F('Chicken stir-fry','Broccoli, snap peas',480,44,36,16),F('White rice','',200,4,44,0)],
    [F('Shrimp tacos','Corn tortillas, slaw',520,34,54,16)]
  ],
  Snack:[
    [F('Protein shake','Whey, water',130,25,3,2)],
    [F('Rice cakes + peanut butter','',250,8,24,14)],
    [F('String cheese','',80,7,1,6,1),F('Almonds','',160,6,6,14)],
    [F('Cottage cheese','Low fat',90,12,4,2),F('Pineapple','',80,1,21,0)]
  ]
};
const food=[];
for(let n=0;n<14;n++){
  const date=day(n);
  // Today (n=0) is mid-day: breakfast, lunch, snack logged – dinner still to come.
  const meals=n===0?['Breakfast','Lunch','Snack']:n===5?['Breakfast','Lunch','Dinner','Snack','Snack']:['Breakfast','Lunch','Dinner','Snack'];
  meals.forEach((m,j)=>{const opts=M[m],pick=opts[(n*3+j*2)%opts.length];pick.forEach(x=>food.push(Object.assign({date,meal:m},x)))});
}
// Fictional weight trend: gentle cut over ~3 weeks with normal day-to-day noise.
const wts=[186.4,186.0,186.2,185.6,185.1,185.4,184.8,184.6,184.9,184.1,183.8,184.0,183.5,183.2,183.4,182.9,182.6,182.8,182.3,182.0,181.8];
const daily=[];
wts.forEach((w,i)=>{const n=(wts.length-1-i);if(n%7===3)return;daily.push({date:day(n),weight:w,water:+(2.2+((i*7)%9)/10).toFixed(1)})});
// Fictional weekly split. Continuation rows leave Day and Focus blank, the way a merged sheet cell comes back.
const SHEET={semester:'Semester Split',break:'Break Split'};
function R(plan,row,day,focus,n,name,sets,rest,notes,done){
  return {sheet:SHEET[plan],row:row,col:'Done',day:day,focus:focus,n:n?String(n):'',name:name,sets:sets,rest:rest,notes:notes||'',done:!!done};
}
function wk(plan,spec){const rows=[];let row=3;spec.forEach(d=>{d.items.forEach((it,i)=>{rows.push(R(plan,row,i?'':d.day,i?'':d.focus,it.n,it.name,it.sets,it.rest,it.notes,it.done));row++})});return rows}
const X=(n,name,sets,rest,notes,done)=>({n:n,name:name,sets:sets,rest:rest,notes:notes,done:done});
const semester=wk('semester',[
  {day:'Mon',focus:'Push',items:[
    X(1,'Incline dumbbell press','4x8-10','2 min','',true),
    X(2,'Flat bench press','4x6-8','2-3 min','Touch the chest, then drive up',true),
    X(3,'Cable fly','3x12-15','60-90s','',false),
    X(4,'Seated dumbbell press','3x8-10','90s','',false),
    X(5,'Lateral raise','4x12-15','60s','',false),
    X(6,'Rope pushdown','3x12-15','60s','',false),
    X(7,'Overhead extension','3x10-12','60-90s','',false),
    X(8,'Easy incline walk','12 min','—','Conversational pace',false)
  ]},
  {day:'Tue',focus:'Pull',items:[
    X(1,'Pull-up or lat pulldown','4x6-10','2 min','',false),
    X(2,'Chest-supported row','4x8-10','90s','',false),
    X(3,'Face pull','3x15','60s','',false),
    X(4,'Curl & hammer','3x10-12','60s','Alternate each set',false)
  ]},
  {day:'Wed',focus:'Legs',items:[
    X(1,'Back squat','4x6-8','2-3 min','',false),
    X(2,'Romanian deadlift','3x8','2 min','',false),
    X(3,'Walking lunge','3x10/leg','90s','',false),
    X(4,'Calf raise','4x12-15','60s','',false)
  ]},
  {day:'Thu',focus:'Upper',items:[
    X(1,'Dumbbell bench press','3x8-10','2 min','',false),
    X(2,'One-arm row','3x10/side','90s','',false),
    X(3,'Shoulder press','3x8-10','90s','',false),
    X(4,'Pushup','3 sets','60-90s','Stop two reps shy of failure',false)
  ]},
  {day:'Fri',focus:'Lower',items:[
    X(1,'Front squat','4x6-8','2-3 min','',false),
    X(2,'Hip thrust','3x8-10','2 min','',false),
    X(3,'Leg curl','3x12','60s','',false),
    X(4,'Farmer carry','4x40 steps','60s','',false)
  ]},
  {day:'Sat',focus:'Conditioning',items:[
    X(1,'Bike or brisk walk','20 min','—','Easy, nasal breathing if you can',false),
    X(2,'Plank','3x40s','30s','',false),
    X(3,'Dead bug','3x8/side','30s','',false)
  ]},
  {day:'Sun',focus:'Rest',items:[
    X('','Rest day','—','—','No lifting. Walk if you want, then sleep.',false)
  ]}
]);
const brk=wk('break',[
  {day:'Mon',focus:'Break push',items:[
    X(1,'Dumbbell bench press','4x8-10','2 min','Last set is the hard one',false),
    X(2,'Incline fly','3x12','60-90s','',false),
    X(3,'Lateral raise','3x15','60s','',false),
    X(4,'Overhead extension','3x12','60s','',false)
  ]},
  {day:'Tue',focus:'Conditioning',items:[
    X('','Easy conditioning','25 min','—','Bike, row, or a brisk walk. Leave the gym feeling fresh.',false)
  ]},
  {day:'Wed',focus:'Break lower',items:[
    X(1,'Goblet squat','4x8','2 min','',false),
    X(2,'Romanian deadlift','3x8','90s','',false),
    X(3,'Split squat','3x8/leg','90s','',false),
    X(4,'Calf raise','3x15','45s','',false)
  ]},
  {day:'Thu',focus:'Conditioning',items:[
    X('','Easy conditioning','20 min','—','Same idea as Tuesday. Keep it easy.',false)
  ]},
  {day:'Fri',focus:'Break pull',items:[
    X(1,'Lat pulldown','4x8-10','90s','',false),
    X(2,'Seated row','3x10','90s','',false),
    X(3,'Rear delt raise','3x15','45s','',false),
    X(4,'Hammer curl','3x12','60s','',false)
  ]},
  {day:'Sat',focus:'Arms & abs',items:[
    X(1,'EZ-bar curl','3x10','60s','',false),
    X(2,'Rope pushdown','3x12','60s','',false),
    X(3,'Hanging knee raise','3x10','45s','',false)
  ]},
  {day:'Sun',focus:'Rest',items:[
    X('','Rest day','—','—','Full day off. Eat, walk, sleep.',false)
  ]}
]);
function checks(days,on){return days.map(d=>({col:d,done:!!(on&&on[d])}))}
const split={
  plans:{
    semester:{banner:'Sample semester split. Push, pull, legs, and a full rest day.',rows:semester},
    break:{banner:'Sample break split. Four lift days and easier conditioning around them.',rows:brk}
  },
  extras:{
    banner:'Sample extras. Abs on lift days, cardio on Tue Thu Sat, pushups twice a week.',
    blocks:[
      {title:'Abs circuit',kind:'checks',columns:['Mon','Wed','Thu'],sheet:'Abs & Extras',items:[
        {sheet:'Abs & Extras',row:10,name:'Hanging leg raise',meta:'Round 1 · 40s on · 20s off',note:'',checks:checks(['Mon','Wed','Thu'],{Mon:true})},
        {sheet:'Abs & Extras',row:11,name:'Cable crunch',meta:'Round 1 · 40s on · 20s off',note:'',checks:checks(['Mon','Wed','Thu'])},
        {sheet:'Abs & Extras',row:12,name:'Side plank',meta:'Round 2 · 30s each side',note:'',checks:checks(['Mon','Wed','Thu'])},
        {sheet:'Abs & Extras',row:13,name:'Plank',meta:'Finisher · 45 seconds',note:'Add five seconds when it feels easy',checks:checks(['Mon','Wed','Thu'])}
      ]},
      {title:'Cardio',kind:'checks',columns:['Tue','Thu','Sat'],sheet:'Abs & Extras',items:[
        {sheet:'Abs & Extras',row:30,name:'Easy bike',meta:'20 min · easy pace',note:'Leave the gym feeling fresh',checks:checks(['Tue','Thu','Sat'])},
        {sheet:'Abs & Extras',row:31,name:'Incline walk',meta:'8 min · cool down',note:'',checks:checks(['Tue','Thu','Sat'])}
      ]},
      {title:'Pushup finisher',kind:'checks',columns:['Tue','Fri'],sheet:'Abs & Extras',items:[
        {sheet:'Abs & Extras',row:20,name:'Half-rep pushup',meta:'20 reps · 1 min rest',note:'',checks:checks(['Tue','Fri'])},
        {sheet:'Abs & Extras',row:21,name:'Diamond pushup',meta:'12 reps · 1 min rest',note:'',checks:checks(['Tue','Fri'])},
        {sheet:'Abs & Extras',row:22,name:'Slow negative',meta:'8 reps · 3 seconds down',note:'',checks:checks(['Tue','Fri'])}
      ]},
      {title:'Targets',kind:'info',columns:[],sheet:'Abs & Extras',items:[
        {name:'Protein',meta:'180g',note:'Sample target. Hit it on rest days too.'},
        {name:'Water',meta:'3 L',note:'Spread it through the day.'}
      ]}
    ]
  }
};
window.JIM_DEMO={demo:true,today:day(0),goals:{calories:2400,protein:180,carbs:240,fat:75},food,daily,split};
})();
