import type { DiaryExtra, DiarySlot, DiaryTemplate, MailPreferences } from './MailTypes';

// Static content transcribed from the v0.3 mail design. No demonstration records.
export const diaryTemplates: DiaryTemplate[] = [
  {"id":"free","name":"没格式","description":"自由书写","kind":"free","slots":[],"version":1},
  {"id":"chron","name":"流水账","description":"按时段回顾一天","kind":"fields","slots":[{"id":"chron_0","question":"早上","mode":"fixed","theme":"free"},{"id":"chron_1","question":"中午","mode":"fixed","theme":"free"},{"id":"chron_2","question":"下午","mode":"fixed","theme":"free"},{"id":"chron_3","question":"晚上","mode":"fixed","theme":"free"}],"version":1},
  {"id":"classic","name":"经典日记","description":"经历、人物、感受、思考、明日","kind":"fields","slots":[{"id":"classic_0","question":"今天发生了什么？","mode":"fixed","theme":"event"},{"id":"classic_1","question":"今天见了谁，聊了些什么？","mode":"fixed","theme":"people"},{"id":"classic_2","question":"今天感觉怎么样？","mode":"fixed","theme":"mood"},{"id":"classic_3","question":"今天有什么想法？","mode":"fixed","theme":"thought"},{"id":"classic_4","question":"明天有什么安排？","mode":"fixed","theme":"future"}],"version":1},
  {"id":"three","name":"三行日记","description":"事情、感受、想法","kind":"fields","slots":[{"id":"three_0","question":"今天做了什么？","mode":"fixed","theme":"event"},{"id":"three_1","question":"今天感觉怎么样？","mode":"fixed","theme":"mood"},{"id":"three_2","question":"还有什么想记下来的？","mode":"fixed","theme":"thought"}],"version":1},
  {"id":"fragment","name":"碎片日记","description":"短句、图片、独立片段","kind":"fragment","slots":[],"version":1},
  {"id":"review","name":"复盘日记","description":"进展、问题、经验、下一步","kind":"fields","slots":[{"id":"review_0","question":"今天有哪些进展？","mode":"fixed","theme":"free"},{"id":"review_1","question":"遇到了什么问题？","mode":"fixed","theme":"free"},{"id":"review_2","question":"学到了什么？","mode":"fixed","theme":"free"},{"id":"review_3","question":"接下来打算怎么做？","mode":"fixed","theme":"free"}],"version":1},
  {"id":"mood","name":"心情日记","description":"情绪、原因、当下的想法","kind":"mood","slots":[{"id":"mood_0","question":"今天心情怎么样？","mode":"fixed","theme":"mood"},{"id":"mood_1","question":"发生了什么事？","mode":"fixed","theme":"event"},{"id":"mood_2","question":"现在有什么想说的？","mode":"fixed","theme":"thought"}],"version":1},
  {"id":"thanks","name":"感恩日记","description":"开心的事、想感谢的人","kind":"fields","slots":[{"id":"thanks_0","question":"今天有什么开心的事？","mode":"fixed","theme":"free"},{"id":"thanks_1","question":"有什么人或事想感谢？","mode":"fixed","theme":"free"},{"id":"thanks_2","question":"还有什么值得记下来？","mode":"fixed","theme":"free"}],"version":1},
  {"id":"observe","name":"见闻日记","description":"所见所闻、知识、看法","kind":"fields","slots":[{"id":"observe_0","question":"今天见到了什么？","mode":"fixed","theme":"free"},{"id":"observe_1","question":"听到了什么？","mode":"fixed","theme":"free"},{"id":"observe_2","question":"知道了什么新东西？","mode":"fixed","theme":"free"},{"id":"observe_3","question":"有什么自己的看法？","mode":"fixed","theme":"free"}],"version":1},
  {"id":"photo","name":"照片日记","description":"影像为主，文字为辅","kind":"photo","slots":[],"version":1},
  {"id":"letter","name":"书信日记","description":"写给某个人，不实际发送","kind":"letter","slots":[],"version":1},
  {"id":"scrap","name":"剪贴簿","description":"素材、照片、批注自由排列","kind":"scrap","slots":[],"version":1},
  {"id":"custom","name":"自定义","description":"自由组合栏目","kind":"fields","slots":[{"id":"custom_0","question":"今天做了什么？","mode":"fixed","theme":"free"},{"id":"custom_1","question":"今天有什么灵感？","mode":"fixed","theme":"free"},{"id":"custom_2","question":"明天想做什么？","mode":"fixed","theme":"free"}],"version":1}
];
export const specialTemplates: DiaryTemplate[] = [
  {"id":"dream","name":"梦境日记","description":"专项日记","kind":"fields","slots":[{"id":"dream_0","question":"梦见了什么？","mode":"fixed","theme":"free"},{"id":"dream_1","question":"记得哪些细节？","mode":"fixed","theme":"free"},{"id":"dream_2","question":"醒来后的感受？","mode":"fixed","theme":"free"}],"version":1},
  {"id":"travel","name":"旅行日记","description":"专项日记","kind":"fields","slots":[{"id":"travel_0","question":"去了哪里？","mode":"fixed","theme":"free"},{"id":"travel_1","question":"看到了什么？","mode":"fixed","theme":"free"},{"id":"travel_2","question":"发生了什么？","mode":"fixed","theme":"free"},{"id":"travel_3","question":"有什么感受？","mode":"fixed","theme":"free"}],"version":1},
  {"id":"create","name":"创作日记","description":"专项日记","kind":"fields","slots":[{"id":"create_0","question":"今天做了什么？","mode":"fixed","theme":"free"},{"id":"create_1","question":"有什么灵感？","mode":"fixed","theme":"free"},{"id":"create_2","question":"哪里卡住了？","mode":"fixed","theme":"free"}],"version":1},
  {"id":"study","name":"学习日记","description":"专项日记","kind":"fields","slots":[{"id":"study_0","question":"学了什么？","mode":"fixed","theme":"free"},{"id":"study_1","question":"理解了什么？","mode":"fixed","theme":"free"},{"id":"study_2","question":"还有什么不明白？","mode":"fixed","theme":"free"}],"version":1},
  {"id":"child","name":"育儿日记","description":"专项日记","kind":"fields","slots":[{"id":"child_0","question":"今天做了什么？","mode":"fixed","theme":"free"},{"id":"child_1","question":"说了什么？","mode":"fixed","theme":"free"},{"id":"child_2","question":"有什么新变化？","mode":"fixed","theme":"free"}],"version":1}
];
export const diaryTopics: Record<string, string[]> = {event:['今天发生了什么？','今天主要在忙些什么？','今天过得怎么样？'],people:['今天见了谁，聊了些什么？','今天和谁说过话？'],mood:['今天感觉怎么样？','这会儿感觉如何？'],thought:['今天有什么想法？','今天想了些什么？'],future:['明天有什么安排？','明天想做什么？'],sensory:['今天有什么印象很深的画面？','今天听到了什么有意思的声音？'],free:['']};
const extras: string[][] = [['童年','你还记得小时候家里用的第一台电脑吗？'],['日常','最近在玩什么游戏？好玩吗？'],['时代','最近网上都在流行些什么？'],['喜好','有什么大家都喜欢，但你就是喜欢不起来的东西？'],['无厘头','如果家里的东西都会说话，你觉得哪个最吵？']];

export const extraTopics: DiaryExtra[] = extras.map((row: string[], i: number): DiaryExtra => ({theme:row[0],question:row[1],index:i}));

export function getTemplate(id: string, custom: DiaryTemplate): DiaryTemplate | undefined {
  return id === 'custom' ? custom : diaryTemplates.find(t => t.id === id);
}
export function copyTemplate(input: DiaryTemplate): DiaryTemplate { return JSON.parse(JSON.stringify(input)) as DiaryTemplate; }
function dayHash(day: string): number {
  let h = 7;
  for (let i = 0; i < day.length; i++) h = (h * 31 + day.charCodeAt(i)) >>> 0;
  return h;
}
export function templateOn(template: DiaryTemplate, day: string, vary: boolean): DiaryTemplate {
  const result = copyTemplate(template);
  const h = dayHash(day);
  result.slots = result.slots.map((slot: DiarySlot, i: number): DiarySlot => {
    const pool = diaryTopics[slot.theme];
    if (slot.mode === 'blank') slot.question = '';
    else if (pool && (slot.mode === 'theme' || (vary && slot.theme !== 'free' && template.id !== 'custom'))) slot.question = pool[(h + i) % pool.length];
    return slot;
  });
  return result;
}
export function extraOn(prefs: MailPreferences, day: string, index: number = -1): DiaryExtra | undefined {
  const h = dayHash(day);
  if (index < 0 && (!prefs.bonus || (prefs.bonusFrequency !== '每天' && h % 10 >= 3))) return undefined;
  const which = index < 0 ? h % extras.length : index % extras.length;
  const row = extras[which];
  return { theme: row[0], question: row[1], index: which };
}
