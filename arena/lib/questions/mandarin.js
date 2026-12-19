// Beginner Mandarin words (HSK 1–2 level): characters, pinyin, meaning.
import { pick, choiceQuestion } from "./util.js";

const RAW = `
我|wǒ|I, me
你|nǐ|you
他|tā|he, him
她|tā|she, her
我们|wǒmen|we, us
好|hǎo|good
是|shì|to be
不|bù|not
有|yǒu|to have
没有|méiyǒu|not have
人|rén|person
大|dà|big
小|xiǎo|small
多|duō|many, much
少|shǎo|few, little
一|yī|one
二|èr|two
三|sān|three
四|sì|four
五|wǔ|five
六|liù|six
七|qī|seven
八|bā|eight
九|jiǔ|nine
十|shí|ten
百|bǎi|hundred
千|qiān|thousand
学校|xuéxiào|school
学生|xuésheng|student
老师|lǎoshī|teacher
同学|tóngxué|classmate
朋友|péngyou|friend
家|jiā|home, family
爸爸|bàba|dad
妈妈|māma|mum
哥哥|gēge|older brother
姐姐|jiějie|older sister
弟弟|dìdi|younger brother
妹妹|mèimei|younger sister
儿子|érzi|son
女儿|nǚ'ér|daughter
中国|Zhōngguó|China
中文|Zhōngwén|Chinese language
汉字|Hànzì|Chinese character
书|shū|book
本子|běnzi|notebook
笔|bǐ|pen
桌子|zhuōzi|table, desk
椅子|yǐzi|chair
电脑|diànnǎo|computer
手机|shǒujī|mobile phone
电视|diànshì|television
电影|diànyǐng|film, movie
水|shuǐ|water
茶|chá|tea
咖啡|kāfēi|coffee
米饭|mǐfàn|cooked rice
面条|miàntiáo|noodles
苹果|píngguǒ|apple
水果|shuǐguǒ|fruit
菜|cài|dish, vegetable
鱼|yú|fish
肉|ròu|meat
鸡蛋|jīdàn|egg
牛奶|niúnǎi|milk
吃|chī|to eat
喝|hē|to drink
看|kàn|to look, to watch
听|tīng|to listen
说|shuō|to speak
读|dú|to read aloud
写|xiě|to write
学习|xuéxí|to study
工作|gōngzuò|to work, job
睡觉|shuìjiào|to sleep
起床|qǐchuáng|to get up
去|qù|to go
来|lái|to come
回|huí|to return
走|zǒu|to walk
跑步|pǎobù|to run, jog
开|kāi|to open, to drive
坐|zuò|to sit
买|mǎi|to buy
卖|mài|to sell
做|zuò|to do, to make
想|xiǎng|to want, to think
喜欢|xǐhuan|to like
爱|ài|to love
认识|rènshi|to know (a person)
知道|zhīdào|to know (a fact)
会|huì|can, know how to
能|néng|be able to
叫|jiào|to be called
住|zhù|to live (somewhere)
打电话|dǎ diànhuà|to make a phone call
今天|jīntiān|today
明天|míngtiān|tomorrow
昨天|zuótiān|yesterday
现在|xiànzài|now
早上|zǎoshang|morning
中午|zhōngwǔ|noon
晚上|wǎnshang|evening
年|nián|year
月|yuè|month, moon
日|rì|day, sun
星期|xīngqī|week
时候|shíhou|time, moment
点|diǎn|o'clock
分钟|fēnzhōng|minute
天气|tiānqì|weather
热|rè|hot
冷|lěng|cold
下雨|xiàyǔ|to rain
雪|xuě|snow
太阳|tàiyáng|sun
月亮|yuèliang|moon
山|shān|mountain
河|hé|river
海|hǎi|sea
天|tiān|sky, day
猫|māo|cat
狗|gǒu|dog
马|mǎ|horse
鸟|niǎo|bird
花|huā|flower
树|shù|tree
红|hóng|red
白|bái|white
黑|hēi|black
蓝|lán|blue
绿|lǜ|green
黄|huáng|yellow
医生|yīshēng|doctor
医院|yīyuàn|hospital
商店|shāngdiàn|shop
饭店|fàndiàn|restaurant
火车站|huǒchēzhàn|railway station
机场|jīchǎng|airport
飞机|fēijī|aeroplane
出租车|chūzūchē|taxi
公共汽车|gōnggòng qìchē|bus
路|lù|road
左|zuǒ|left
右|yòu|right
前面|qiánmiàn|in front
后面|hòumiàn|behind
里|lǐ|inside
上|shàng|up, on
下|xià|down, under
钱|qián|money
块|kuài|yuan (spoken)
贵|guì|expensive
便宜|piányi|cheap
漂亮|piàoliang|pretty
高兴|gāoxìng|happy
快乐|kuàilè|joyful
累|lèi|tired
忙|máng|busy
快|kuài|fast
慢|màn|slow
新|xīn|new
旧|jiù|old (things)
谢谢|xièxie|thank you
对不起|duìbuqǐ|sorry
没关系|méi guānxi|it doesn't matter
再见|zàijiàn|goodbye
请|qǐng|please
什么|shénme|what
谁|shéi|who
哪儿|nǎr|where
几|jǐ|how many (small number)
为什么|wèishénme|why
怎么|zěnme|how
考试|kǎoshì|exam
问题|wèntí|question, problem
意思|yìsi|meaning
运动|yùndòng|sport, exercise
足球|zúqiú|football
游泳|yóuyǒng|to swim
唱歌|chànggē|to sing
跳舞|tiàowǔ|to dance
旅游|lǚyóu|to travel
`;

export const WORDS = RAW.trim().split("\n").map((line) => {
  const [hanzi, pinyin, meaning] = line.split("|");
  return { hanzi, pinyin, meaning };
});

export const Mandarin = {
  meaning() {
    const w = pick(WORDS);
    return choiceQuestion("mandarin", "Vocabulary", `What does ${w.hanzi} mean?`, w.meaning,
      WORDS.map((x) => x.meaning), `${w.hanzi} (${w.pinyin}) means "${w.meaning}".`);
  },
  reverse() {
    const w = pick(WORDS);
    return choiceQuestion("mandarin", "Vocabulary", `Which word means "${w.meaning}"?`, w.hanzi,
      WORDS.map((x) => x.hanzi), `"${w.meaning}" is ${w.hanzi} (${w.pinyin}).`);
  },
  pinyin() {
    const w = pick(WORDS);
    return choiceQuestion("mandarin", "Pinyin", `How do you read ${w.hanzi}?`, w.pinyin,
      WORDS.filter((x) => x.pinyin !== w.pinyin).map((x) => x.pinyin), `${w.hanzi} is read ${w.pinyin} and means "${w.meaning}".`);
  },
};
