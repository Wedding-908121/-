// Finalize Week 49
import { readFileSync, writeFileSync } from 'fs';
import { createHash } from 'crypto';

const PERIOD = '2026.11.30-2026.12.06 第49周';
const CAT_ORDER = ['风电动态', '结构AI', '金属材料', '风机噪声', '风电试验', '风电螺栓'];

const current = JSON.parse(readFileSync('public/data/articles.json', 'utf8'));
const bjx = JSON.parse(readFileSync('temp_bjx.json', 'utf8'));
const doiData = JSON.parse(readFileSync('temp_doi_w49.json', 'utf8'));

const sumMap = new Map();
current.articles.forEach(a => { if (a.summary && a.summary.length > 50) sumMap.set((a.title||'').trim(), a); });

const BJX_KEYS = [
  '全球首个风电退役及回收准备国际标准正式发布',
  '全国首个规模化应用钢管混凝土格构塔的风电项目完成首台吊装',
  '三一重能助力中广核西藏阿里首个风电项目全容量并网',
  '官方通报丨兔狲活动、觅食未受到风机影响',
  '华能乐亭350MW陆上风电项目首台风机吊装仪式',
  '华电启动内蒙古4GW风机集采',
  '运达、金风预中标三峡新疆基地3.96GW风机集采',
  '中国电建埃及苏伊士湾1.1GW风电项目138台风机全部吊装完成',
  '大唐云南滇西高海拔风电',
  '三峡青洲五、七海上风电项目全容量并网',
  '天津港航工程中标全国首个20MW级海上风机批量化项目',
  '长柔风电叶片设计阶段风险与保险协同研究',
  '明阳重磅发布新一代海上半直驱先进技术',
  '切入风速2.5m/s！中船科技超低风速机组',
  '金风科技4个项目入选国家能源局'
];

const windNews = [];
for (const k of BJX_KEYS) {
  const found = bjx.find(x => (x.title||'').includes(k));
  if (!found) { console.log('MISSING:', k); continue; }
  const copy = sumMap.get((found.title||'').trim());
  if (copy) { windNews.push(copy); console.log('REUSE:', found.title.substring(0, 34)); }
  else { windNews.push(found); console.log('RAW  :', found.title.substring(0, 34)); }
}
console.log('风电动态 selected:', windNews.length);

// new DOI paper (only the fused blade-tip one; BVI review already in W48)
const fused = doiData.find(x => /Fused blade-tip/i.test(x.title));
const doiArticles = [];
if (fused) {
  doiArticles.push({
    id: 'w49-' + createHash('md5').update(fused.doi).digest('hex').substring(0,12),
    title: fused.title,
    titleZh: fused.title,
    url: fused.doi,
    sourceUrl: fused.doi,
    snippet: (fused.abstract||'').substring(0,500),
    fullContent: (fused.abstract||'').substring(0,2500),
    source: fused.journal || 'Energy Conversion and Management X',
    publishedAt: fused.date,
    collectedAt: new Date().toISOString(),
    sourceChannel: 'DOI/手动提供',
    sourceType: '学术论文',
    linkType: 'research',
    region: '海外',
    language: 'en',
    queryTopic: '风机噪声',
    contextTags: ['风机噪声','学术论文'],
    category: '风机噪声',
    tags: [],
    relevanceScore: 9,
    reliability: { grade: 'A', label: '学术期刊', score: 88 }
  });
  console.log('Added DOI paper:', fused.title.substring(0,60));
}

const REMOVE_PATTERNS = {
  '结构AI': ['创意之墙','循环经济与物联网','组织中的生成式人工智能采纳文化','电潜泵','多模式资源受限项目调度','伊朗负责任的人工智能治理'],
  '金属材料': ['机械合金化与搅拌摩擦加工','智能制造中的软计算技术'],
  '风机噪声': ['叶尖涡干涉','水翼噪声','可扩展声学记录平台','微型无人机旋翼气动声学'],
  '风电试验': ['玻璃纤维与碳纤维增强聚合物','TGV 微裂纹','从 PEEQ 到 PEAK'],
  '风电螺栓': ['船舶建造中薄壁钢结构加筋的胶接']
};

let kept = current.articles.filter(a => {
  const t = (a.titleZh || a.title || '');
  const pats = REMOVE_PATTERNS[a.category] || [];
  return !pats.some(p => t.includes(p));
});
console.log('Removed off-topic:', current.articles.length - kept.length);

kept = kept.filter(a => a.category !== '风电动态');
const all = [...kept, ...doiArticles, ...windNews];

const needSummary = all.filter(a => !a.summary || a.summary.length < 50);
console.log('Need summary:', needSummary.length);

const apiConfig = JSON.parse(readFileSync('config/api.json', 'utf8'));
const DS_URL = apiConfig.deepseek.baseUrl + '/chat/completions';
const FOCUS = {
  '结构AI': '自动化建模方法、AI辅助设计工具、自动化出图与审图、工程应用案例',
  '金属材料': '风电用钢、铸造锻造材料、材料性能与热处理工艺',
  '风机噪声': '叶片降噪技术、气动噪声控制、降噪材料与结构、噪声测试方法',
  '风电试验': '材料试验方法、疲劳试验技术、无损检测、试验标准与设备',
  '风电螺栓': '螺栓强度校核方法、预紧力控制、疲劳寿命评估、防松技术',
  '风电动态': '风电项目进展、技术突破、产业链动态、工程价值'
};
for (let i = 0; i < needSummary.length; i++) {
  const a = needSummary[i];
  const isPaper = a.sourceType === '学术论文';
  const prompt = isPaper
    ? '你是工程情报分析专家。请将以下英文学术论文翻译并总结。\n\n论文标题：' + a.title +
      '\n摘要：' + (a.fullContent || a.snippet || '').substring(0,2500) +
      '\n\n聚焦方向：' + (FOCUS[a.category]||'') + '\n\n请返回纯JSON：{"titleZh":"论文中文标题","summary":"中文摘要200-300字","keyPoints":["要点1","要点2","要点3"],"engineeringImpact":"工程参考价值"}'
    : '你是工程情报分析专家。请对以下风电新闻进行摘要。\n\n新闻标题：' + a.title +
      '\n\n聚焦方向：' + (FOCUS[a.category]||'') + '\n\n请返回纯JSON：{"titleZh":"中文标题","summary":"中文摘要100-200字，提取关键工程信息","keyPoints":["要点1","要点2","要点3"],"engineeringImpact":"工程参考价值"}';
  try {
    const resp = await fetch(DS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiConfig.deepseek.apiKey },
      body: JSON.stringify({ model: apiConfig.deepseek.model, messages: [
        { role: 'system', content: '你是工程情报分析专家。返回有效JSON，不要markdown代码块。' },
        { role: 'user', content: prompt }], temperature: 0.3, max_tokens: 1800 }),
      signal: AbortSignal.timeout(60000)
    });
    const json = await resp.json();
    if (json.error) { process.stdout.write('API_ERR '); continue; }
    const text = json.choices?.[0]?.message?.content || '';
    let parsed;
    try { parsed = JSON.parse(text.replace(/`json\n?/g, '').replace(/`\n?/g, '').trim()); }
    catch { parsed = { summary: text.substring(0, 300) }; }
    if (parsed.summary) a.summary = parsed.summary;
    if (parsed.titleZh) a.titleZh = parsed.titleZh;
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
console.log('Total:', final.length);
console.log('Papers:', final.filter(a => a.sourceType === '学术论文').length);
console.log('With summary:', final.filter(a => a.summary && a.summary.length > 50).length);
