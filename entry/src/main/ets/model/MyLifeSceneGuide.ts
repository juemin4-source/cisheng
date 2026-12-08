import { MY_LIFE_QUESTIONS } from './MyLifeCatalog.ts';
import { myLifeSample } from './MyLifeGuide.ts';
import type { MyLifeGuideState } from './MyLifeGuide.ts';
import { SCENES_471 } from './Scene471Catalog.ts';
import type { Scene471 } from './Scene471Catalog.ts';
import { scene471DiscoveryCard, scene471DiscoveryId, scene471Matches } from './Scene471Routing.ts';
import { myLifeSceneIsRecommendable } from './MyLifeSceneImportance.ts';

interface GuideRule { preferred: string[]; categories: string[] }
export interface MyLifeScenePick { scene: Scene471; reason: string; questionId: string }
export interface MyLifeSceneGroup { id: string; title: string; picks: MyLifeScenePick[] }
const rule=(numbers:string,categories:string=''):GuideRule=>({
  preferred:numbers?numbers.split(' ').map(n=>'LS-'+n):[],categories:categories?categories.split('|'):[]
});
// Readers choose the everyday situation. These rules resolve to actual installable catalog records,
// not reminder mechanics, matching by label substring, or automatically selected configurations.
const household='卧室寝具|衣物与洗护|客厅与公共空间|卫生间|家务安排';
const rules:Record<string,Record<string,GuideRule>>={
  home:{
    '独居':rule('392 157 166 225 214','卧室寝具|衣物与洗护'),
    '与伴侣同住':rule('461 460 055 157 228 398','卧室寝具|家务安排'),
    '与父母同住':rule('057 461 228 157','卧室寝具|家务安排'),
    '与朋友合住':rule('461 325 185 225','家务安排'),
    '与孩子同住':rule('052 443 157 227 409','卧室寝具|家务安排'),
    '其他':rule('157 166 230','家务安排'),
    '打扫、洗衣和收纳':rule('166 157 179 205 225 461 390',household),
    '做饭和打理厨房':rule('006 193 271 272 200','厨房'),
    '最近要搬家':rule('397 114 453 451 454 411 422','生活变化')
  },
  pet:{
    '猫':rule('239 441 250 241 442 394 240 243 244 245 246 247 248 265 414 391'),
    '狗':rule('242 239 240 442 243 244 245 246 247 248 265 414 391'),
    '其他宠物':rule('239 240 442 243 244 245 246 247 248 265 414 391'),
    '植物':rule('233 234 237 400','植物养护|物品与照护')
  },
  money:{
    '信用卡':rule('312 313 374 402'), '房贷':rule('314 334'), '车贷':rule('315 334'),
    '房租':rule('316 285 104 330'), '水电网费':rule('317 318 319 320 289'),
    '保险':rule('321 290'), '软件订阅':rule('327 347 342 352 345 346 350 353 401'),
    '分期费用':rule('322 323 334 339'),
    '想整理日常开销':rule('326 336 337 340 339 434 435 333 334 338 331 332 335'),
    '合同和会员到期':rule('343 341 342 344 350 351','合同与订阅|财务与承诺')
  },
  hobby:{
    '阅读':rule('136 063 120 154 151'), '游戏':rule('064 139 020'),
    '绘画':rule('059 019 263 379 150'), '写作':rule('131 140 152 155'),
    '独立创作':rule('128 129 130 132 399 150','工作与创作'), '运动':rule('061 038 032'),
    '音乐':rule('060 135 069 111'), '摄影':rule('362 264 296 378 372'),
    '学习语言':rule('062 133 149'), '记录心情和回忆':rule('039 065 066 067 068 070 463 413')
  },
  work:{
    '固定上班':rule('072 080 145 083 109 122 404 405 406'),
    '轮班':rule('079 081 420 080 083'), '自由职业':rule('085 096 116 328 329 395 396'),
    '经营事业':rule('395 396 324 446 110 144 148 328 329 445'),
    '学生':rule('086 119 115 141 137 149 127 403'), '退休':rule('407 046 058 050'),
    '项目交付和后续跟进':rule('085 096 121 126 142 412 418','项目与学习|事后处理|等待跟进'),
    '报名、预约和办手续':rule('087 090 077 100 146','期限与承诺|日程安排')
  },
  care:{
    '饮食饮水':rule('004 001 006','饮食饮水'), '作息休息':rule('009 010 016 419 423','作息休息'),
    '个人护理':rule('026 021 028','个人护理'), '既定健康计划':rule('030 031 041','健康照护'),
    '联系家人朋友':rule('048 049 050 051 052 056','人际关系'),
    '生日、纪念日和家庭活动':rule('053 054 055 057 113 117 408 421 462')
  },
  vehicle:{
    '汽车':rule('299 300 303 304 305 306 307 308 309 310 311 393 410 301 439'),
    '摩托车':rule('300 304 389'), '自行车':rule('295 302'), '电动车':rule('300 295 389'),
    '经常出差':rule('118 417 108 124 107 112 270 458'),
    '准备旅行':rule('415 108 112 456 416 123 459 458 270','临时生活')
  },
  stuff:{
    '电脑与手机':rule('363 364 369 370 371 373 297 385 386'),
    '证件与合同':rule('354 355 343 360','证件与文件'),
    '家用设备':rule('215 217 291 287 375 384 387 388','家电维护|房屋设备|设备维护'),
    '常备消耗品':rule('267 251 272 276','生活库存|有效期管理'),
    '收藏品':rule('376 377 382 383','收藏与物品'),
    '经常借还东西':rule('279 280 284','物品借还'),
    '整理文件和备份':rule('365 361 368 367','数字资产|信息整理')
  }
};
const recommendableScenes=SCENES_471.filter(s=>s.kind!=='system'&&myLifeSceneIsRecommendable(s.canonical));
function matches(rule:GuideRule):Scene471[] {
  const picks:Scene471[]=[];
  for(const id of rule.preferred){const s=recommendableScenes.find(s=>s.id===id);if(s)picks.push(s);}
  return picks.concat(recommendableScenes.filter(s=>rule.categories.includes(s.category)));
}
export function myLifeSceneRecommendations(state:MyLifeGuideState):MyLifeScenePick[] {
  const lanes:MyLifeScenePick[][]=[];
  for(const q of MY_LIFE_QUESTIONS)for(const option of q.options){
    const r=rules[q.id]?.[option.title];
    if(r&&state.profile[q.id]?.includes(option.title))lanes.push(matches(r).map(scene=>({scene:scene471DiscoveryCard(scene),reason:option.title,questionId:q.id})));
  }
  // Alternate selected answers so the first screen reflects more than the first answer.
  const out:MyLifeScenePick[]=[], seen=new Set<string>(), cursors=lanes.map(()=>0);
  let advanced=true;
  while(advanced){
    advanced=false;
    for(let i=0;i<lanes.length;i++){
      const lane=lanes[i];
      while(cursors[i]<lane.length){
        const item=lane[cursors[i]++];
        if(seen.has(item.scene.canonical))continue;
        seen.add(item.scene.canonical);out.push(item);advanced=true;break;
      }
    }
  }
  return out;
}
// Group the already deduplicated recommendations under the question that suggested them.
export function myLifeSceneGroups(picks:MyLifeScenePick[]):MyLifeSceneGroup[] {
  const groups:MyLifeSceneGroup[]=[];
  for(const q of MY_LIFE_QUESTIONS){
    const related=picks.filter(p=>p.questionId===q.id);
    if(related.length)groups.push({id:q.id,title:q.title,picks:related});
  }
  return groups;
}
export function myLifeSceneHiddenKeys(state:MyLifeGuideState,s:Scene471):string[] {
  return state.ignored.filter(id=>{
    if(scene471DiscoveryId(id)===s.canonical||id===s.id)return true;
    const old=myLifeSample(id)?.presetId;
    return !!old&&(old===s.canonical||scene471Matches(s,old));
  });
}
export function myLifeSceneExamples():MyLifeScenePick[] {
  return matches(rule('166 108 249 354 085 157')).map(scene=>({scene,reason:'',questionId:''}));
}
