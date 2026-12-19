// Fact subjects. Each question is built at duel time from a list of facts, with three
// wrong choices drawn from the same list, so the same fact gives many different questions.
import { pick, choiceQuestion } from "./util.js";

// name, city, country, kind of place
export const LANDMARKS = [
  ["Eiffel Tower", "Paris", "France", "iron tower"],
  ["Colosseum", "Rome", "Italy", "amphitheatre"],
  ["Leaning Tower of Pisa", "Pisa", "Italy", "bell tower"],
  ["Sagrada Família", "Barcelona", "Spain", "basilica"],
  ["Alhambra", "Granada", "Spain", "palace"],
  ["Big Ben", "London", "United Kingdom", "clock tower"],
  ["Stonehenge", "Amesbury", "United Kingdom", "stone circle"],
  ["Brandenburg Gate", "Berlin", "Germany", "city gate"],
  ["Neuschwanstein Castle", "Schwangau", "Germany", "castle"],
  ["Acropolis", "Athens", "Greece", "ancient citadel"],
  ["Hagia Sophia", "Istanbul", "Turkey", "mosque"],
  ["Red Square", "Moscow", "Russia", "square"],
  ["Charles Bridge", "Prague", "Czech Republic", "bridge"],
  ["Atomium", "Brussels", "Belgium", "monument"],
  ["Flame Towers", "Baku", "Azerbaijan", "skyscrapers"],
  ["Maiden Tower", "Baku", "Azerbaijan", "fortress tower"],
  ["Petra", "Ma'an", "Jordan", "rock-cut city"],
  ["Burj Khalifa", "Dubai", "United Arab Emirates", "skyscraper"],
  ["Taj Mahal", "Agra", "India", "mausoleum"],
  ["Great Wall at Badaling", "Beijing", "China", "wall"],
  ["Forbidden City", "Beijing", "China", "palace"],
  ["Terracotta Army", "Xi'an", "China", "burial site"],
  ["Potala Palace", "Lhasa", "China", "palace"],
  ["Mount Fuji", "Fujinomiya", "Japan", "volcano"],
  ["Fushimi Inari Shrine", "Kyoto", "Japan", "shrine"],
  ["Angkor Wat", "Siem Reap", "Cambodia", "temple"],
  ["Petronas Towers", "Kuala Lumpur", "Malaysia", "skyscrapers"],
  ["Marina Bay Sands", "Singapore", "Singapore", "hotel"],
  ["Gyeongbokgung Palace", "Seoul", "South Korea", "palace"],
  ["Pyramids of Giza", "Giza", "Egypt", "pyramids"],
  ["Abu Simbel", "Aswan", "Egypt", "rock temples"],
  ["Table Mountain", "Cape Town", "South Africa", "mountain"],
  ["Victoria Falls", "Livingstone", "Zambia", "waterfall"],
  ["Statue of Liberty", "New York", "United States", "statue"],
  ["Golden Gate Bridge", "San Francisco", "United States", "bridge"],
  ["Grand Canyon", "Arizona", "United States", "canyon"],
  ["CN Tower", "Toronto", "Canada", "tower"],
  ["Chichén Itzá", "Yucatán", "Mexico", "Maya city"],
  ["Christ the Redeemer", "Rio de Janeiro", "Brazil", "statue"],
  ["Machu Picchu", "Cusco Region", "Peru", "Inca citadel"],
  ["Iguazu Falls", "Misiones", "Argentina", "waterfall"],
  ["Sydney Opera House", "Sydney", "Australia", "opera house"],
  ["Uluru", "Northern Territory", "Australia", "sandstone monolith"],
  ["Moai statues", "Easter Island", "Chile", "stone statues"],
  ["Kremlin", "Moscow", "Russia", "fortress"],
  ["Louvre Pyramid", "Paris", "France", "glass pyramid"],
  ["Mont-Saint-Michel", "Normandy", "France", "island abbey"],
  ["Trevi Fountain", "Rome", "Italy", "fountain"],
  ["Sheikh Zayed Grand Mosque", "Abu Dhabi", "United Arab Emirates", "mosque"],
  ["Registan", "Samarkand", "Uzbekistan", "square"],
];

export const CAPITALS = [
  ["France", "Paris"], ["Germany", "Berlin"], ["Italy", "Rome"], ["Spain", "Madrid"], ["Portugal", "Lisbon"],
  ["Netherlands", "Amsterdam"], ["Belgium", "Brussels"], ["Switzerland", "Bern"], ["Austria", "Vienna"],
  ["Poland", "Warsaw"], ["Sweden", "Stockholm"], ["Norway", "Oslo"], ["Finland", "Helsinki"], ["Denmark", "Copenhagen"],
  ["Greece", "Athens"], ["Turkey", "Ankara"], ["Azerbaijan", "Baku"], ["Georgia", "Tbilisi"], ["Armenia", "Yerevan"],
  ["Kazakhstan", "Astana"], ["Uzbekistan", "Tashkent"], ["Iran", "Tehran"], ["Egypt", "Cairo"], ["Kenya", "Nairobi"],
  ["Nigeria", "Abuja"], ["Morocco", "Rabat"], ["South Africa", "Pretoria"], ["India", "New Delhi"], ["China", "Beijing"],
  ["Japan", "Tokyo"], ["South Korea", "Seoul"], ["Thailand", "Bangkok"], ["Vietnam", "Hanoi"], ["Indonesia", "Jakarta"],
  ["Australia", "Canberra"], ["New Zealand", "Wellington"], ["Canada", "Ottawa"], ["United States", "Washington, D.C."],
  ["Mexico", "Mexico City"], ["Brazil", "Brasília"], ["Argentina", "Buenos Aires"], ["Chile", "Santiago"], ["Peru", "Lima"],
  ["Colombia", "Bogotá"], ["Ukraine", "Kyiv"], ["Hungary", "Budapest"], ["Czech Republic", "Prague"], ["Ireland", "Dublin"],
];

// The largest of each kind: question, answer, the wrong choices to draw from.
export const GEO_FACTS = [
  ["Which is the longest river in Africa?", "Nile", ["Congo", "Niger", "Zambezi", "Limpopo"]],
  ["Which is the largest ocean?", "Pacific Ocean", ["Atlantic Ocean", "Indian Ocean", "Arctic Ocean", "Southern Ocean"]],
  ["Which is the largest lake by area?", "Caspian Sea", ["Lake Superior", "Lake Victoria", "Lake Baikal", "Aral Sea"]],
  ["Which is the highest mountain above sea level?", "Mount Everest", ["K2", "Kangchenjunga", "Mont Blanc", "Elbrus"]],
  ["Which is the largest desert that is not polar?", "Sahara", ["Gobi", "Kalahari", "Arabian Desert", "Atacama"]],
  ["Which continent has the most countries?", "Africa", ["Asia", "Europe", "South America", "Oceania"]],
  ["Which is the largest country by area?", "Russia", ["Canada", "China", "United States", "Brazil"]],
  ["Which is the deepest lake?", "Lake Baikal", ["Lake Tanganyika", "Caspian Sea", "Lake Superior", "Lake Malawi"]],
  ["Which river flows through Baghdad?", "Tigris", ["Euphrates", "Jordan", "Kura", "Indus"]],
  ["Which mountains separate Europe and Asia in Russia?", "Ural Mountains", ["Caucasus", "Alps", "Carpathians", "Altai"]],
  ["Which line divides Earth into the Northern and Southern Hemispheres?", "Equator", ["Prime Meridian", "Tropic of Cancer", "Arctic Circle", "Date Line"]],
  ["Which is the smallest country by area?", "Vatican City", ["Monaco", "San Marino", "Liechtenstein", "Malta"]],
];

export const BIO_FACTS = [
  ["Which part of the cell makes most of its energy (ATP)?", "Mitochondria", ["Nucleus", "Ribosome", "Golgi apparatus", "Vacuole"]],
  ["Which part of a plant cell does photosynthesis?", "Chloroplast", ["Mitochondria", "Cell wall", "Nucleus", "Vacuole"]],
  ["Where are proteins made in a cell?", "Ribosomes", ["Lysosomes", "Nucleus", "Cell membrane", "Vacuole"]],
  ["Which organ pumps blood around the body?", "Heart", ["Lungs", "Liver", "Kidney", "Stomach"]],
  ["Which organ filters blood to make urine?", "Kidney", ["Liver", "Heart", "Spleen", "Pancreas"]],
  ["Which gas do plants take in for photosynthesis?", "Carbon dioxide", ["Oxygen", "Nitrogen", "Hydrogen", "Methane"]],
  ["Which blood cells carry oxygen?", "Red blood cells", ["White blood cells", "Platelets", "Plasma", "Neurons"]],
  ["What is the largest organ of the human body?", "Skin", ["Liver", "Brain", "Lungs", "Heart"]],
  ["How many chromosomes does a typical human body cell have?", "46", ["23", "44", "48", "92"]],
  ["Which molecule carries genetic information?", "DNA", ["ATP", "Glucose", "Collagen", "Insulin"]],
  ["Which hormone lowers blood sugar?", "Insulin", ["Adrenaline", "Glucagon", "Thyroxine", "Oestrogen"]],
  ["What do herbivores eat?", "Plants", ["Meat", "Fungi only", "Insects only", "Everything"]],
  ["Which kingdom do mushrooms belong to?", "Fungi", ["Plants", "Animals", "Bacteria", "Protists"]],
  ["Which bone protects the brain?", "Skull", ["Ribs", "Pelvis", "Femur", "Sternum"]],
  ["Where does most digestion and absorption of food happen?", "Small intestine", ["Stomach", "Large intestine", "Oesophagus", "Mouth"]],
];

// event, year
export const HISTORY_EVENTS = [
  ["The fall of the Berlin Wall", 1989], ["The first Moon landing", 1969], ["The start of World War I", 1914],
  ["The end of World War II", 1945], ["Columbus's first voyage to the Americas", 1492], ["The French Revolution began", 1789],
  ["The US Declaration of Independence", 1776], ["The fall of Constantinople", 1453], ["The Magna Carta was sealed", 1215],
  ["The first powered flight by the Wright brothers", 1903], ["The Russian Revolution", 1917], ["The founding of the United Nations", 1945],
  ["The Azerbaijan Democratic Republic was founded", 1918], ["Gutenberg's printing press Bible", 1455], ["The dissolution of the Soviet Union", 1991],
  ["Sputnik 1, the first satellite, was launched", 1957], ["The Titanic sank", 1912], ["Nelson Mandela became president of South Africa", 1994],
];
// person, what they are known for
export const HISTORY_PEOPLE = [
  ["Julius Caesar", "Roman leader who crossed the Rubicon"], ["Cleopatra", "Last active ruler of Ptolemaic Egypt"],
  ["Genghis Khan", "Founder of the Mongol Empire"], ["Napoleon Bonaparte", "French emperor defeated at Waterloo"],
  ["Alexander the Great", "Macedonian king who conquered Persia"], ["Mahatma Gandhi", "Led India's non-violent independence movement"],
  ["Abraham Lincoln", "US president during the Civil War"], ["Marie Curie", "First person to win two Nobel Prizes"],
  ["Nizami Ganjavi", "12th-century poet who wrote the Khamsa"], ["Martin Luther King Jr.", "Gave the 'I Have a Dream' speech"],
  ["Yuri Gagarin", "First human in space"], ["Qin Shi Huang", "First emperor of a unified China"],
];

// work, creator, field
export const ART_WORKS = [
  ["Mona Lisa", "Leonardo da Vinci", "painting"], ["The Starry Night", "Vincent van Gogh", "painting"],
  ["The Persistence of Memory", "Salvador Dalí", "painting"], ["Guernica", "Pablo Picasso", "painting"],
  ["The Scream", "Edvard Munch", "painting"], ["Girl with a Pearl Earring", "Johannes Vermeer", "painting"],
  ["The Birth of Venus", "Sandro Botticelli", "painting"], ["Water Lilies", "Claude Monet", "painting"],
  ["The Night Watch", "Rembrandt", "painting"], ["The Thinker", "Auguste Rodin", "sculpture"],
  ["David", "Michelangelo", "sculpture"], ["Moonlight Sonata", "Ludwig van Beethoven", "music"],
  ["The Magic Flute", "Wolfgang Amadeus Mozart", "music"], ["The Four Seasons", "Antonio Vivaldi", "music"],
  ["Swan Lake", "Pyotr Ilyich Tchaikovsky", "music"], ["Leyli and Majnun (opera)", "Uzeyir Hajibeyov", "music"],
  ["Für Elise", "Ludwig van Beethoven", "music"], ["Clair de Lune", "Claude Debussy", "music"],
  ["The Nutcracker", "Pyotr Ilyich Tchaikovsky", "music"], ["Brandenburg Concertos", "Johann Sebastian Bach", "music"],
];
export const MUSIC_FACTS = [
  ["How many lines does a music staff have?", "5", ["4", "6", "7", "3"]],
  ["How many keys does a standard piano have?", "88", ["76", "61", "92", "100"]],
  ["Which family of instruments does the violin belong to?", "Strings", ["Brass", "Woodwind", "Percussion", "Keyboard"]],
  ["Which primary colours do painters traditionally mix (RYB)?", "Red, yellow, blue", ["Red, green, blue", "Cyan, magenta, yellow", "Orange, green, violet", "Black, white, grey"]],
  ["What do you get when you mix blue and yellow paint?", "Green", ["Purple", "Orange", "Brown", "Grey"]],
  ["Which art movement is Claude Monet linked with?", "Impressionism", ["Cubism", "Surrealism", "Baroque", "Pop Art"]],
];

// word, meaning, wrong meanings come from the other entries
export const ENGLISH_SYNONYMS = [
  ["enormous", "huge"], ["rapid", "fast"], ["ancient", "very old"], ["fragile", "easily broken"], ["generous", "willing to give"],
  ["reluctant", "unwilling"], ["brave", "courageous"], ["silent", "making no sound"], ["accurate", "correct"], ["curious", "eager to know"],
  ["exhausted", "very tired"], ["frequent", "happening often"], ["obvious", "easy to see"], ["scarce", "in short supply"], ["vivid", "bright and clear"],
  ["humble", "not proud"], ["vacant", "empty"], ["furious", "very angry"], ["ordinary", "normal"], ["precise", "exact"],
  ["tranquil", "calm"], ["sturdy", "strong and solid"], ["gloomy", "dark or sad"], ["eager", "keen"], ["wealthy", "rich"],
];
export const ENGLISH_GRAMMAR = [
  ["Choose the past tense of 'go'.", "went", ["goed", "gone", "going"]],
  ["Choose the past tense of 'teach'.", "taught", ["teached", "teaching", "tought"]],
  ["Choose the plural of 'child'.", "children", ["childs", "childes", "childrens"]],
  ["Choose the plural of 'mouse'.", "mice", ["mouses", "mices", "mousen"]],
  ["Which word is an adverb: 'She sang beautifully'?", "beautifully", ["she", "sang", "she sang"]],
  ["Complete: 'If I ___ you, I would study.'", "were", ["am", "be", "is"]],
  ["Choose the correct spelling.", "necessary", ["neccessary", "necesary", "neccesary"]],
  ["Choose the comparative of 'good'.", "better", ["gooder", "more good", "best"]],
  ["Complete: 'She has lived here ___ 2020.'", "since", ["for", "from", "during"]],
  ["Which is a conjunction?", "because", ["quickly", "table", "beautiful"]],
];

export const SPACE_FACTS = [
  ["Which planet is closest to the Sun?", "Mercury", ["Venus", "Mars", "Earth", "Neptune"]],
  ["Which is the largest planet in the Solar System?", "Jupiter", ["Saturn", "Neptune", "Uranus", "Earth"]],
  ["Which planet is known as the Red Planet?", "Mars", ["Venus", "Jupiter", "Mercury", "Saturn"]],
  ["Which planet has the most famous ring system?", "Saturn", ["Jupiter", "Uranus", "Neptune", "Mars"]],
  ["How many planets are in the Solar System?", "8", ["9", "7", "10", "12"]],
  ["What is the hottest planet in the Solar System?", "Venus", ["Mercury", "Mars", "Jupiter", "Earth"]],
  ["What is the name of our galaxy?", "Milky Way", ["Andromeda", "Triangulum", "Whirlpool", "Sombrero"]],
  ["About how long does light from the Sun take to reach Earth?", "8 minutes", ["8 seconds", "1 hour", "1 day", "8 hours"]],
  ["What is the Sun mainly made of?", "Hydrogen", ["Oxygen", "Iron", "Carbon", "Helium only"]],
  ["Which planet rotates on its side?", "Uranus", ["Neptune", "Saturn", "Venus", "Mars"]],
  ["How long does Earth take to orbit the Sun?", "About 365 days", ["About 30 days", "24 hours", "About 687 days", "About 12 years"]],
  ["What causes the phases of the Moon?", "How much of its sunlit side we see", ["Earth's shadow", "Clouds", "The Moon changing size", "Solar eclipses"]],
  ["Who was the first person to walk on the Moon?", "Neil Armstrong", ["Buzz Aldrin", "Yuri Gagarin", "Michael Collins", "John Glenn"]],
  ["What is a light-year a measure of?", "Distance", ["Time", "Speed", "Brightness", "Mass"]],
  ["Which planet has the largest volcano, Olympus Mons?", "Mars", ["Venus", "Earth", "Jupiter", "Mercury"]],
];

const fact = (subject, topic, list) => () => {
  const [q, a, wrong] = pick(list);
  return choiceQuestion(subject, topic, q, a, wrong, `The answer is ${a}.`);
};

export const Sightseeing = {
  city() {
    const [name, city, country] = pick(LANDMARKS);
    return choiceQuestion("sightseeing", "Landmarks by city", `In which city or area is the ${name}?`, city,
      LANDMARKS.filter((l) => l[2] !== country).map((l) => l[1]), `The ${name} is in ${city}, ${country}.`);
  },
  country() {
    const [name, city, country] = pick(LANDMARKS);
    return choiceQuestion("sightseeing", "Landmarks by country", `In which country is the ${name}?`, country,
      LANDMARKS.map((l) => l[2]), `The ${name} is in ${city}, ${country}.`);
  },
  which() {
    const [name, city, country, kind] = pick(LANDMARKS);
    return choiceQuestion("sightseeing", "Which landmark", `Which of these landmarks is in ${city}, ${country}? Hint: it is a ${kind}.`, name,
      LANDMARKS.filter((l) => l[1] !== city).map((l) => l[0]), `The ${name} is a ${kind} in ${city}.`);
  },
};

export const Geography = {
  capital() {
    const [country, capital] = pick(CAPITALS);
    return choiceQuestion("geography", "Capitals", `What is the capital of ${country}?`, capital,
      CAPITALS.map((c) => c[1]), `The capital of ${country} is ${capital}.`);
  },
  country() {
    const [country, capital] = pick(CAPITALS);
    return choiceQuestion("geography", "Capitals", `${capital} is the capital of which country?`, country,
      CAPITALS.map((c) => c[0]), `${capital} is the capital of ${country}.`);
  },
  facts: fact("geography", "World records", GEO_FACTS),
};

export const Biology = { facts: fact("biology", "Cells and the body", BIO_FACTS) };

export const History = {
  year() {
    const [event, year] = pick(HISTORY_EVENTS);
    const wrong = [year - 10, year + 10, year - 25, year + 25, year - 50, year + 3];
    return choiceQuestion("history", "Dates", `In which year: ${event}?`, String(year), wrong,
      `${event}: ${year}.`);
  },
  person() {
    const [person, deed] = pick(HISTORY_PEOPLE);
    return choiceQuestion("history", "People", `Who is this? ${deed}.`, person,
      HISTORY_PEOPLE.map((p) => p[0]), `${person}: ${deed}.`);
  },
  order() {
    const a = pick(HISTORY_EVENTS);
    let b = pick(HISTORY_EVENTS);
    while (b[1] === a[1]) b = pick(HISTORY_EVENTS);
    const first = a[1] < b[1] ? a : b;
    return choiceQuestion("history", "Timeline", `Which happened first?`, first[0], [a[0], b[0]],
      `${a[0]} was in ${a[1]}; ${b[0]} was in ${b[1]}.`);
  },
};

export const ArtMusic = {
  creator() {
    const [work, creator, field] = pick(ART_WORKS);
    return choiceQuestion("art_music", field === "music" ? "Composers" : "Artists", `Who created "${work}" (${field})?`, creator,
      ART_WORKS.filter((w) => w[1] !== creator && w[2] === field).map((w) => w[1]).concat(ART_WORKS.map((w) => w[1])),
      `"${work}" is by ${creator}.`);
  },
  facts: fact("art_music", "Music and colour", MUSIC_FACTS),
};

export const English = {
  synonym() {
    const [word, meaning] = pick(ENGLISH_SYNONYMS);
    return choiceQuestion("english", "Vocabulary", `What does "${word}" mean?`, meaning,
      ENGLISH_SYNONYMS.map((s) => s[1]), `"${word}" means ${meaning}.`);
  },
  grammar: fact("english", "Grammar", ENGLISH_GRAMMAR),
};

export const Astronomy = { facts: fact("astronomy", "Solar System and space", SPACE_FACTS) };
