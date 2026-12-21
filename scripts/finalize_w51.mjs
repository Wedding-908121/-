// Finalize Week 51
import { readFileSync, writeFileSync } from 'fs';

const PERIOD = '2026.12.17-2026.12.20 第51周';
const CAT_ORDER = ['风电动态', '结构AI', '金属材料', '风机噪声', '风电试验', '风电螺栓'];

const current = JSON.parse(readFileSync('public/data/articles.json', 'utf8'));
const bjx = JSON.parse(readFileSync('temp_bjx.json', 'utf8'));

const sumMap = new Map();
current.articles.forEach(a => { if (a.summary && a.summary.length > 50) sumMap.set((a.title||'').trim(), a); });

const BJX_KEYS = [
  '新疆新华布尔津650MW风电项目通过竣工验收',
  '不加长叶片也能增大风轮直径！明阳智能获风轮结构新专利',
  '1.5GW！沃旭能源斩获英国大型海上风电项目开发权',
  '国家电投东明187.5MW风电全容量并网',
  '维斯塔斯15MW风机叶片断裂原因公布',
  '斯里兰卡普塔拉姆县突发风机倒塌事故',
  '超10亿元海上风电大单！明阳、远景斩获',
  '华能塔城500MW风电项目并网',
  '远景签署越南84MW风机订单',
  '单价破2000元/千瓦！风机价格彻底',
  '内蒙古赤峰高新区300MW风机招标中标候选人公示',
  '中船科技建成海上风电全链条创新体系',
  '丹麦161MW海上风电场运营寿命延长10年',
  '华电山东省内17个风场、645台风机叶片维修',
  '国家电投绿能潍坊超百万千瓦风光储基地全面建成'
];

const windNews = [];
for (const k of BJX_KEYS) {
  const found = bjx.find(x => (x.title||'').includes(k));
  if (!found) { console.log('MISSING:', k); continue; }
  const copy = sumMap.get((found.title||'').trim());
  if (copy) { windNews.push(copy); console.log('REUSE:', found.title.substring(0, 32)); }
  else { windNews.push(found); console.log('RAW  :', found.title.substring(0, 32)); }
}
console.log('风电动态 selected:', windNews.length);

const REMOVE_PATTERNS = {
  '结构AI': ['创意之墙','循环经济与物联网','组织中的生成式人工智能采纳文化','电潜泵','多模式资源受限项目调度','面向可信人工智能的机器人数据管理'],
  '金属材料': ['机械合金化与搅拌摩擦加工','智能制造中的软计算技术','激光超声无损检测'],
  '风机噪声': ['基于深度学习时间降尺度技术','微型无人机旋翼气动声学','叶尖涡-叶片相互作用','表面滑移对零攻角水翼噪声','融合声学参考事件与秒脉冲信号','仿生改型环形螺旋桨叶片','Wiener–Hopf'],
  '风电试验': ['玻璃纤维与碳纤维增强聚合物','热喷涂涂层技术','厚截面复合材料','机器学习驱动的复合材料夹'],
  '风电螺栓': ['机械工程系统基础','船用薄壁钢结构粘接加固','基于拓扑优化的风力发电机主机架','直径M56大尺寸螺栓连接件']
};

let kept = current.articles.filter(a => {
  const t = (a.titleZh || a.title || '');
  const pats = REMOVE_PATTERNS[a.category] || [];
  return !pats.some(p => t.includes(p));
});
console.log('Removed off-topic/dup:', current.articles.length - kept.length);

// fix source label for xueqiu link
kept.forEach(a => {
  if ((a.url||'').includes('xueqiu.com')) { a.source = '雪球'; a.sourceChannel = '雪球/手动提供'; a.region = '国内'; }
});

kept = kept.filter(a => a.category !== '风电动态');
const all = [...kept, ...windNews];

const needSummary = all.filter(a => !a.summary || a.summary.length < 50);
console.log('Need summary:', needSummary.length);

const apiConfig = JSON.parse(readFileSync('config/api.json', 'utf8'));
const DS_URL = apiConfig.deepseek.baseUrl + '/chat/completions';
for (let i = 0; i < needSummary.length; i++) {
  const a = needSummary[i];
  try {
    const prompt = '你是工程情报分析专家。请对以下风电新闻进行摘要。\n\n新闻标题：' + a.title +
      '\n\n聚焦方向：风电项目进展、技术突破、产业链动态、工程价值\n\n' +
      '请返回纯JSON：{"titleZh":"中文标题","summary":"中文摘要100-200字，提取关键工程信息","keyPoints":["要点1","要点2","要点3"],"engineeringImpact":"工程参考价值"}';
    const resp = await fetch(DS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiConfig.deepseek.apiKey },
      body: JSON.stringify({ model: apiConfig.deepseek.model, messages: [
        { role: 'system', content: '你是工程情报分析专家。返回有效JSON，不要markdown代码块。' },
        { role: 'user', content: prompt }], temperature: 0.3, max_tokens: 1500 }),
      signal: AbortSignal.timeout(60000)
    });
    const json = await resp.json();
    if (json.error) { process.stdout.write('API_ERR '); continue; }
    const text = json.choices?.[0]?.message?.content || '';
    let parsed;
    try { parsed = JSON.parse(text.replace(/`json\n?/g, '').replace(/`\n?/g, '').trim()); }
    catch { parsed = { summary: text.substring(0, 300) }; }
    if (parsed.summary) a.summary = parsed.summary;
    if (parsed.keyPoints?.length) a.keyPoints = parsed.keyPoints;
    if (parsed.engineeringImpact) a.engineeringImpact = parsed.engineeringImpact;
    process.stdout.write('[' + (i+1) + '/' + needSummary.length + '] OK ');
  } catch(e) { process.stdout.write('FAIL '); }
  await new Promise(r => setTimeout(r, 900));
}
process.stdout.write('\n');

const grouped = {};
for (const a of all) {
  const cat = a.category || '风电动态';
  if (!grouped[cat]) grouped[cat] = [];
  grouped[cat].push(a);
}
const final = [];
for (const cat of CAT_ORDER) {
  const arts = grouped[cat] || [];
  const seen = new Set();
  const deduped = arts.filter(a => {
    const t = (a.title || '').trim().toLowerCase();
    if (seen.has(t)) return false;
    seen.add(t);
    return true;
  });
  deduped.sort((a, b) => (b.relevanceScore||0) - (a.relevanceScore||0));
  const capped = deduped.slice(0, 15);
  console.log(cat + ': ' + capped.length);
  final.push(...capped);
}

const output = {
  app: '机械共性部情报中心',
  generatedAt: new Date().toISOString(),
  collectionStatus: { dataMode: 'live', demo: false,
    manualCount: final.filter(a => a.sourceChannel && a.sourceChannel.includes('手动')).length,
    autoCount: final.filter(a => !a.sourceChannel || !a.sourceChannel.includes('手动')).length },
  weeklyBrief: { total: final.length,
    domestic: final.filter(a => a.region === '国内').length,
    papers: final.filter(a => a.sourceType === '学术论文').length,
    categories: CAT_ORDER.filter(c => grouped[c]).map(c => ({ name: c, count: grouped[c].length })),
    period: PERIOD },
  articles: final
};
writeFileSync('public/data/articles.json', JSON.stringify(output, null, 2), 'utf8');
console.log('\n=== FINAL ===');
console.log('Total:', final.length, '| Papers:', final.filter(a => a.sourceType === '学术论文').length);
console.log('With summary:', final.filter(a => a.summary && a.summary.length > 50).length);
