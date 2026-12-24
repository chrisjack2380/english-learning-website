import type { JourneyStage } from './journey-schema';
import type { KnowledgeEntry } from './knowledge';

// These extra facts make an otherwise ambiguous gap answerable. The optional
// clue points at a distinction, never at the complete example or an audio clip.
const prompts: Record<string, [context: string, hint: string]> = {
  'wake up': ['闹钟刚响，眼睛睁开了，还没开始洗漱。', '想一想睡眠结束的那一刻。'],
  'leave home': ['鞋已经穿好，下一步是关门去车站。', '描述从屋里走出去的动作。'],
  commute: ['同事问你每天住处和公司之间的路上要花多久。', '这里说的是每天往返的路程。'],
  'subway station': ['街对面有个入口，进去就能乘坐地铁。', '这是一个有售票机和站台的地方。'],
  platform: ['票已买好，你要去二号区域等列车。', '列车停在乘客上车的地方。'],
  exit: ['你已到目的地，要从左侧回到街上。', '看一下通往站外的标志。'],
  'rush hour': ['早晨上班的人集中赶车，这个时段车厢特别挤。', '要选一段时间，而非车厢的状态。'],
  transfer: ['这趟车不到终点，你得在中央站改乘另一条线。', '重点在两条线路之间的衔接。'],
  announcement: ['列车晚点，扬声器正在说明原因。', '耳朵听到的是车站发布的信息。'],
  office: ['公司租了三楼的一间房，团队平时在那里办公。', '要找的是工作地点。'],
  'clock in': ['早上八点半到了公司，考勤机要记录上班时间。', '强调考勤时间，访客登记不适用。'],
  reception: ['访客要先到有人值班的柜台报到。', '找迎接访客、办理登记的地方。'],
  traffic: ['今早路上车排成长龙，大家都开不快。', '说的是道路上车辆通行的情况。'],
  'miss the train': [
    '我跑到车门边时车门就要合上了，差一点没能上车。',
    '差一点错过交通工具，注意句中的过去时。',
  ],
  packed: ['车上人挨着人，连转身都很难。', '要描述车厢拥挤的程度。'],
  'shopping list': ['出门前，我在要买的东西里添了一项牛奶。', '记下待购品，方便逐项核对。'],
  cart: ['东西太重提不动，我打算推着走。', '这种购物工具底下有轮子。'],
  aisle: ['去第四排货架之间找大米。', '货架之间可让顾客通行的空间。'],
  produce: ['入口旁的区域摆着苹果、西红柿和生菜。', '这里指一类生鲜商品。'],
  weigh: ['把苹果放到秤上，看看有多重。', '这里需要一个动作词。'],
  'per pound': ['标价按英制重量算，买两磅付两份单价。', '留意单价对应的重量单位。'],
  ingredients: ['我想知道这包饼干是用哪些原料做的。', '包装背面通常会逐项列出原料。'],
  'expiration date': ['我想查纸盒上哪一天之后就过期。', '找一个时间点。'],
  'dairy-free': ['我在找完全不含奶制原料的酸奶替代品。', '重点是排除牛奶及其制品。'],
  'out of stock': ['店员查过仓库，这款麦片现在一盒也没有。', '关注库存状态，无关价格。'],
  brand: ['都买麦片，但我常买的是另一个牌子。', '说的是包装上区分厂家的名称。'],
  'on sale': ['这周买这款咖啡比原价便宜两成。', '关注限时降价。'],
  checkout: ['东西买齐了，要去排队付款。', '需要一个收银地点。'],
  bag: ['我从家里带了可反复使用的布袋来装商品。', '重点是装东西带走的容器。'],
  contactless: ['刷卡时只需把卡靠近感应区。', '卡片不用插入机器。'],
  reservation: ['昨天我已经提前订好了今晚两个人的座位。', '到店之前就已确认安排。'],
  waitlist: ['现在没有空桌，店员可以先记下我们的名字，稍后叫号。', '客满后依次排队等候。'],
  available: ['想问现在是否有桌子可以坐。', '这里需要描述餐桌能否使用。'],
  menu: ['想先看看有哪些菜和对应价格，再决定吃什么。', '通常是店里列出菜品的册子。'],
  'main course': ['前菜吃完了，接下来要选这一餐的中心菜品。', '区分正餐的核心和配菜。'],
  special: ['服务员说有一道只在今天供应的推荐菜。', '关注当天特别推出的菜。'],
  allergy: ['我想说明花生会让我产生过敏反应。', '这里需要描述身体反应的名词。'],
  'gluten-free': ['我在确认这道菜是否完全不含小麦等谷物中的麸质。', '要排除特定谷物蛋白。'],
  'on the side': ['沙拉酱不要浇上去，麻烦单独装在小碟里。', '说清酱汁摆放的位置。'],
  order: ['端来的菜和刚才请服务员记下的不一样。', '关注客人先前点了什么。'],
  undercooked: ['这块鸡肉里面看起来还是生的。', '关注烹饪的熟度。'],
  'mix-up': ['我们的餐和邻桌的餐好像送反了。', '两份点单被混在一起了。'],
  check: ['在美国餐厅用完餐，想请服务员拿来付款明细。', '上面列出了各项消费和合计。'],
  tip: ['想知道给服务员的额外酬谢是否已经算进去了。', '区分顾客给的酬金和餐厅固定收取的费用。'],
  separately: ['我付自己的那一份，朋友也付自己的。', '描述各自付款的方式。'],
  passport: ['国际航班柜台请我出示带国籍和照片的旅行证件。', '出入境时常用的身份证件。'],
  'booking reference': ['我需要找到购票确认邮件里的那串预订代码。', '它用来查询订座记录。'],
  'checked bag': ['这件大箱子会交给柜台，到达后去转盘取。', '它不跟乘客一起进客舱。'],
  'security checkpoint': ['上楼后才能到检查随身物品的关口。', '这里要说接受安检的地点。'],
  liquid: ['想问水、饮料和洗发水这类物品的携带规定。', '看物品的形态，注意例句用了复数。'],
  screening: ['让物品过机器检查的过程可能需要几分钟。', '重点是检查流程。'],
  gate: ['我已过安检，要找航班从哪个登机口上飞机。', '看登机牌上临上飞机前集合的编号。'],
  'departure board': [
    '大屏幕滚动显示即将起飞的航班和对应登机口。',
    '在机场查看最新航班信息的设施。',
  ],
  'boarding time': ['我想知道几点开始让乘客上飞机。', '注意上飞机与飞机起飞是两个时间。'],
  'boarding group': ['工作人员叫到第三组了，还没轮到我所在的组。', '按组别依次登机。'],
  'window seat': ['我想一路看云，坐在最靠近舷窗的位置。', '这个位置离过道较远。'],
  'seat belt': ['乘务员请大家扣好座位上的安全带。', '它用来把乘客固定在座位上。'],
  'baggage claim': ['刚下飞机，想问去哪里取托运行李。', '行李转盘所在的整个区域。'],
  'baggage tag': ['柜台需要看托运时给我的行李编号凭条。', '这张小票用于追踪具体的箱子。'],
  'file a report': ['行李一直没来，我需要正式登记丢失情况。', '把情况写下来，交给工作人员处理。'],
  'check in': ['刚到酒店，想办理手续领取房卡。', '这是住宿开始时的动作。'],
  confirmation: ['手机里有酒店发来的预订成功通知。', '这条消息证明预订已被接受。'],
  ID: ['前台问我能出示哪种证明本人身份的证件。', '这里常用两个大写字母。'],
  elevator: ['我想从大堂坐升降设备上楼。', '按下楼层按钮后就能上楼。'],
  hallway: ['出了电梯，走到客房门前那条长廊的尽头。', '连接各间客房的通道。'],
  luggage: ['我刚到酒店，想把带来的箱包暂时放在这儿。', '旅行携带的箱包总称。'],
  'breakfast included': ['我想确认房费是否已经包括第二天的早饭。', '早餐是否还要单独付费？'],
  housekeeping: ['我想请负责清扫客房的部门送来干净毛巾。', '要找提供客房清洁服务的人。'],
  amenities: ['想知道房费包括哪些便利服务和设施。', '例如泳池、健身房或房内用品。'],
  'air conditioning': ['房间越来越热，负责制冷的设备不运转了。', '能调节室内温度的设备。'],
  noise: ['房间外一直有很大的说话声，打扰休息。', '这里要描述听见的干扰。'],
  'room change': ['隔壁太吵了，我想问能否搬到另一间住。', '希望前台重新安排房间。'],
  'check out': ['住宿结束，准备结账归还房卡。', '这是离开酒店前的手续。'],
  charge: ['账单上多了一笔金额，想知道收的是什么钱。', '问清楚具体的一项费用。'],
  'store luggage': ['结完账还要去逛街，想暂时把箱子寄放在酒店。', '找表示暂存箱包的动作短语。'],
  appointment: ['想和诊所约好一个看诊的时间。', '需要双方约定的时间安排。'],
  patient: ['我第一次来这里就诊，正登记个人资料。', '要说接受诊疗的人的身份。'],
  'intake form': ['初次就诊填好了登记表，想问交到哪里。', '用来收集新就诊者资料的表格。'],
  symptom: ['医生问这种不舒服是什么时候开始的。', '描述身体不适的一般名称。'],
  'sore throat': ['吞咽时嗓子痛，还想告诉医生这个情况。', '注意疼痛发生的位置。'],
  since: ['不适从星期一开始，一直持续到现在。', '后面接具体起点。'],
  'medical history': ['想问是否需要带来过去就诊和患病的记录。', '重点是过往的健康情况。'],
  dose: ['想请人解释标签上每次要用的量。', '关注每次使用多少。'],
  'allergic to': ['要向医生说明青霉素会引起我的过敏反应。', '需要一个后面接具体物质的短语。'],
  instructions: ['想请对方写下具体要怎么做。', '需要的是操作步骤。'],
  pharmacist: ['我会向药房里负责配药的专业人员询问标签含义。', '要找能解释药品标签的人。'],
  repeat: ['刚才没听清，想请对方慢一点再说一遍。', '重点是把说过的内容再讲一次。'],
  'follow-up appointment': ['第一次看诊后，想确认下次回来复诊的时间。', '已经就诊过一次了。'],
  'contact details': ['想核对登记的电话号码和电子邮箱是否准确。', '这些信息让别人能联系到你。'],
  urgent: ['想问情况变得很急，不能再等时该联系谁。', '描述事情需要多快处理。'],
  agenda: ['我把预算审查加进了会议要讨论的事项清单。', '看看会议按什么顺序讨论各项内容。'],
  deadline: ['我想确认最迟必须在哪天交付。', '留意最后允许完成的时间。'],
  blocker: ['缺失的数据让工作完全无法继续。', '这个问题挡住了下一步。'],
  scope: ['要确认这项工作包括哪些内容、哪些不包括。', '关注工作的边界。'],
  requirement: ['客户提出了一条必须满足的条件，我想请他解释一下。', '必须满足的条件。'],
  clarification: ['时间安排不够明确，还需要对方讲清楚。', '目标是消除可能的误解。'],
  attend: ['昨天我去参加了一场会议。', '重点是人在场，注意句中的过去时。'],
  'trade-off': ['响应速度提高了，代价是即时完成的任务减少。', '同时考虑得到的好处和付出的代价。'],
  'reach consensus': ['大家讨论后，希望能对下一步形成一致意见。', '从不同意见走到共同决定。'],
  progress: ['报告已经比昨天多完成了两节。', '描述工作向前推进的情况。'],
  'behind schedule': ['按原计划现在应当完成，但我们仍在等数据。', '实际进度比计划慢。'],
  support: ['我需要其他人帮忙一起审查数据。', '希望获得别人的协助。'],
  'action item': ['我们要记下会后具体需要做的事。', '关注接下来要执行的任务。'],
  handoff: ['我要整理笔记，让接手的同事能继续工作。', '工作从一个人转给另一个人。'],
  recap: ['会快结束了，能否简短回顾一下刚才的重点？', '把讨论过的要点再说一遍。'],
  desk: ['我要找那张平时坐下来办公的桌子。', '适合摆放电脑、文件的家具。'],
  notebook: ['想借一本能用笔在纸上做记录的本子。', '用纸写字，无需电源。'],
  calendar: ['我把团队简报的日期记在了日程工具上。', '按年月日查看安排。'],
};

// Only mask attested forms. The learner selects a dictionary entry and the
// feedback shows how it fits into the original sentence.
const exampleForms: Record<string, string> = {
  'miss the train': 'missed the train',
  'give someone a ride': 'gave me a ride',
  order: 'ordered',
  apologize: 'apologized',
  liquid: 'liquids',
  'keep clear': 'keep the aisle clear',
  'store luggage': 'store my luggage',
  'side effect': 'side effects',
  attend: 'attended',
  'allocate resources': 'allocate more resources',
  'action item': 'action items',
  dollar: 'dollars',
  'get into': 'getting into',
  'find my feet': 'finding my feet',
};

export function contextRecall(
  e: Pick<KnowledgeEntry, 'term' | 'example' | 'collocations' | 'usage'> &
    Partial<Pick<KnowledgeEntry, 'zh' | 'translation'>>,
  alternatives: string[],
) {
  const form = exampleForms[e.term] || e.term;
  const escaped = form.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`(?<![a-z])${escaped}(?![a-z])`, 'i');
  const whole = e.example.trim().toLowerCase() === e.term.trim().toLowerCase();
  const gap = pattern.test(e.example) && !whole;
  const notes = prompts[e.term];
  const peers = [...new Set(alternatives)];
  const index = peers.indexOf(e.term);
  const choices = index < 0 ? peers : [...peers.slice(index + 1), ...peers.slice(0, index)];
  return {
    line: gap ? e.example.replace(pattern, '________') : whole ? e.usage : e.example,
    prompt: !gap
      ? '根据语境，选择符合句意的表达。'
      : form === e.term
        ? '读懂这句话的情境，选择最合适的词语补完整。'
        : '选择空白处对应的词条。原句中会有词形或搭配变化。',
    answer: e.term,
    options: [e.term, ...choices.slice(0, 2)],
    clue: notes?.[0] ?? (whole ? '' : e.translation || ''),
    hint:
      notes?.[1] ??
      (whole ? '留意说话人想完成的事情、对象和时间。' : e.zh || '先看动作的对象和发生时间。'),
    explanation: e.translation || e.usage,
  };
}
export function stageRecallTerms(stage: JourneyStage) {
  return [
    ...new Set([stage.words[0]?.[0], stage.words[2]?.[0], stage.words[4]?.[0]].filter(Boolean)),
  ];
}
