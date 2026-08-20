const anchor=(id,name,x,y,shape,character,description)=>({id,name,x,y,shape,character,description});
const outcome=(id,name,pair,description,leadVariants)=>({id,name,pair,description,leadVariants});
const deepFreeze=value=>{
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    Object.freeze(value);
    for(const child of Object.values(value))deepFreeze(child);
  }
  return value;
};

export const SCENES=deepFreeze([
  {
    id:'lantern-market',name:'등불 시장',subtitle:'안개에 멈춘 축제 행렬',background:'lantern-market-v3.png',knot:{x:.5,y:.86},
    anchors:[
      anchor('pinwheel','바람개비',.22,.62,'spiral','pio','안개를 밀어 하늘길을 드러내요.'),
      anchor('signal','신호등',.78,.62,'lantern','moa','멈춘 행렬의 순서를 다시 밝혀요.'),
      anchor('fruit-cart','과일 수레',.5,.28,'cart','nuri','흩어진 과일로 광장 다리를 만들어요.')
    ],
    firstEffects:{
      'pinwheel':{flags:{fogShifted:true,paradeMoved:true},restoreZone:'sky',reaction:'안개가 오른쪽으로 밀리고 행렬이 지붕 위로 올라가요.',positions:{signal:{x:.7,y:.45},'fruit-cart':{x:.42,y:.2}}},
      signal:{flags:{signalsLit:true,paradeGathered:true},restoreZone:'street',reaction:'신호 불빛을 따라 행렬이 광장 중앙에 모여요.',positions:{pinwheel:{x:.3,y:.43},'fruit-cart':{x:.59,y:.21}}},
      'fruit-cart':{flags:{fruitBridgeBuilt:true,vendorsArrived:true},restoreZone:'bridge',reaction:'과일 상자가 다리가 되고 상인들이 건너와요.',positions:{pinwheel:{x:.3,y:.54},signal:{x:.69,y:.39}}}
    },
    outcomes:[
      outcome('lantern-sky-parade','하늘 행렬',['fruit-cart','pinwheel'],'과일 다리를 건넌 행렬이 바람을 타고 하늘로 올라가요.',{
        'pinwheel':{id:'lantern-sky-parade-pio',leadCharacter:'pio',line:'피오가 바람의 선두에서 행렬을 이끌어요.'},
        'fruit-cart':{id:'lantern-sky-parade-nuri',leadCharacter:'nuri',line:'누리가 과일 깃발을 펼쳐 행렬을 이끌어요.'}
      }),
      outcome('lantern-fruit-festival','과일 축제',['fruit-cart','signal'],'신호에 맞춰 수레가 열리고 광장에 과일 축제가 시작돼요.',{
        signal:{id:'lantern-fruit-festival-moa',leadCharacter:'moa',line:'모아의 신호에 맞춰 가판이 차례로 열려요.'},
        'fruit-cart':{id:'lantern-fruit-festival-nuri',leadCharacter:'nuri',line:'누리가 첫 과일 바구니를 주민에게 건네요.'}
      }),
      outcome('lantern-light-market','빛의 장터',['pinwheel','signal'],'바람개비가 신호의 빛을 골목마다 실어 나르며 장터를 밝혀요.',{
        'pinwheel':{id:'lantern-light-market-pio',leadCharacter:'pio',line:'피오가 빛바람을 만들어 어두운 골목까지 밝혀요.'},
        signal:{id:'lantern-light-market-moa',leadCharacter:'moa',line:'모아가 빛의 박자를 맞춰 장터를 깨워요.'}
      })
    ]
  },
  {
    id:'moon-fountain',name:'달빛 분수길',subtitle:'물이 멈춘 시계 광장',background:'frozen-fountain-square.png',knot:{x:.5,y:.86},
    anchors:[
      anchor('water-gate','물문',.2,.61,'gate','nuri','잠긴 수로를 열어 달빛 물길을 만들어요.'),
      anchor('bell','종',.8,.61,'bell','pio','잠든 주민을 맑은 울림으로 불러요.'),
      anchor('stone-bridge','돌다리',.5,.27,'bridge','moa','흩어진 돌을 모아 건널목을 만들어요.')
    ],
    firstEffects:{
      'water-gate':{flags:{canalOpened:true,ducksMoved:true},restoreZone:'canal',reaction:'수로가 열리고 오리들이 달빛 물길로 들어와요.',positions:{bell:{x:.7,y:.43},'stone-bridge':{x:.4,y:.19}}},
      bell:{flags:{bellRang:true,residentsGathered:true},restoreZone:'plaza',reaction:'종소리를 듣고 주민들이 분수 둘레에 모여요.',positions:{'water-gate':{x:.3,y:.42},'stone-bridge':{x:.6,y:.2}}},
      'stone-bridge':{flags:{crossingBuilt:true,dancersCrossed:true},restoreZone:'crossing',reaction:'돌다리가 이어지고 무용수들이 반대편으로 건너가요.',positions:{'water-gate':{x:.29,y:.52},bell:{x:.7,y:.38}}}
    },
    outcomes:[
      outcome('fountain-duck-parade','오리 행진',['stone-bridge','water-gate'],'열린 물길과 돌다리를 따라 오리 행진이 광장을 한 바퀴 돌아요.',{
        'water-gate':{id:'fountain-duck-parade-nuri',leadCharacter:'nuri',line:'누리가 물살을 조절해 오리 행진의 길을 만들어요.'},
        'stone-bridge':{id:'fountain-duck-parade-moa',leadCharacter:'moa',line:'모아가 돌다리 위에서 오리들을 맞이해요.'}
      }),
      outcome('fountain-mirror-dance','거울 무도회',['bell','stone-bridge'],'종이 울리자 물거울 위 돌다리가 달빛 무대로 변해요.',{
        bell:{id:'fountain-mirror-dance-pio',leadCharacter:'pio',line:'피오의 종소리가 무도회의 첫 박자가 돼요.'},
        'stone-bridge':{id:'fountain-mirror-dance-moa',leadCharacter:'moa',line:'모아가 달빛 무대의 첫 춤을 시작해요.'}
      }),
      outcome('fountain-clock-ensemble','시계 합주',['bell','water-gate'],'물방울과 종소리가 시계의 박자에 맞춰 합주를 시작해요.',{
        'water-gate':{id:'fountain-clock-ensemble-nuri',leadCharacter:'nuri',line:'누리가 물방울의 높낮이를 지휘해요.'},
        bell:{id:'fountain-clock-ensemble-pio',leadCharacter:'pio',line:'피오가 종으로 시계의 박자를 깨워요.'}
      })
    ]
  },
  {
    id:'wind-alley',name:'바람 골목',subtitle:'바람이 멈춘 빵집 거리',background:'windless-bakery-alley.png',knot:{x:.5,y:.86},
    anchors:[
      anchor('kite','연',.2,.6,'kite','moa','보이지 않던 바람길을 별빛 꼬리로 그려요.'),
      anchor('oven','화덕',.8,.61,'oven','nuri','식은 화덕과 닫힌 빵집을 따뜻하게 깨워요.'),
      anchor('lantern','등불',.5,.27,'lantern','pio','어두운 골목의 방향을 하나씩 밝혀요.')
    ],
    firstEffects:{
      kite:{flags:{windPathVisible:true,birdsReturned:true},restoreZone:'wind',reaction:'연 꼬리가 바람길을 그리고 새들이 골목으로 돌아와요.',positions:{oven:{x:.69,y:.44},lantern:{x:.41,y:.19}}},
      oven:{flags:{bakeryOpened:true,breadReady:true},restoreZone:'bakery',reaction:'화덕이 달아오르고 빵집 문이 활짝 열려요.',positions:{kite:{x:.3,y:.43},lantern:{x:.61,y:.2}}},
      lantern:{flags:{darknessCleared:true,nightStallsOpened:true},restoreZone:'night',reaction:'등불이 이어지며 어둠 속 야시장 가판이 나타나요.',positions:{kite:{x:.29,y:.51},oven:{x:.7,y:.39}}}
    },
    outcomes:[
      outcome('alley-star-kite-delivery','별연 배달',['kite','oven'],'따뜻한 빵 바구니가 별연을 타고 지붕 너머로 배달돼요.',{
        kite:{id:'alley-star-kite-delivery-moa',leadCharacter:'moa',line:'모아가 별연을 조종해 첫 빵을 띄워요.'},
        oven:{id:'alley-star-kite-delivery-nuri',leadCharacter:'nuri',line:'누리가 갓 구운 빵을 연 바구니에 실어요.'}
      }),
      outcome('alley-warm-night-market','따뜻한 야시장',['lantern','oven'],'화덕의 온기와 등불이 만나 골목 전체가 포근한 야시장이 돼요.',{
        oven:{id:'alley-warm-night-market-nuri',leadCharacter:'nuri',line:'누리가 따뜻한 빵 냄새로 주민을 불러요.'},
        lantern:{id:'alley-warm-night-market-pio',leadCharacter:'pio',line:'피오가 등불을 차례로 밝혀 가판을 열어요.'}
      }),
      outcome('alley-lantern-flight','등불 비행',['kite','lantern'],'바람길을 찾은 등불들이 별처럼 골목 위를 날아요.',{
        kite:{id:'alley-lantern-flight-moa',leadCharacter:'moa',line:'모아의 연이 등불 무리의 길잡이가 돼요.'},
        lantern:{id:'alley-lantern-flight-pio',leadCharacter:'pio',line:'피오가 첫 등불을 날려 밤하늘을 열어요.'}
      })
    ]
  }
]);

export const ALL_OUTCOMES=deepFreeze(SCENES.flatMap(scene=>scene.outcomes.map(item=>({...item,sceneId:scene.id}))));
