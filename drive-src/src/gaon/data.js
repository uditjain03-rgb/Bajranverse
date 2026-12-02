// APNA GAON – game data: items, crops, animals, buildings, villagers, quests and the 50-level chapter roadmap.
// Pure data (no 3D): the logic (logic.js) and the tests use it directly.

// ---------------- items (everything that can be in the bag) ----------------
export const ITEMS = {
  wood: { name: 'Wood', ico: '🪵', kind: 'material', sell: 4, buy: 8, info: 'For building and repairs. Chop it at the wood pile by the forest.' },
  stone: { name: 'Stone', ico: '🪨', kind: 'material', sell: 4, buy: 9, info: 'For building and repairs. Break it at the quarry by the hills.' },
  water: { name: 'Water', ico: '💧', kind: 'material', sell: 0, buy: 2, info: 'Waters your crops. Fill it at the pond or the well.' },
  fodder: { name: 'Fodder', ico: '🌾', kind: 'material', sell: 2, buy: 5, info: 'Feeds your cows, buffaloes and chickens. Comes with every harvest, or buy it.' },
  wheat: { name: 'Wheat', ico: '🌾', kind: 'crop', sell: 14, info: 'A harvest of golden wheat. Sell it or fill orders.' },
  rice: { name: 'Rice', ico: '🍚', kind: 'crop', sell: 18, info: 'Fresh paddy rice.' },
  mustard: { name: 'Mustard', ico: '🌼', kind: 'crop', sell: 24, info: 'Mustard seeds from bright yellow fields.' },
  veg: { name: 'Vegetables', ico: '🥕', kind: 'crop', sell: 30, info: 'Tomatoes, carrots and gourds.' },
  gobar: { name: 'Gobar', ico: '💩', kind: 'material', sell: 1, info: 'Cow dung from your cattle. Slap it into uple, or spread it on a field as khaad (it grows faster).' },
  uple: { name: 'Uple', ico: '🟤', kind: 'product', sell: 6, info: 'Dried cow-dung cakes: fuel for the chulha. Sells well at the mandi.' },
  milk: { name: 'Milk', ico: '🥛', kind: 'product', sell: 20, info: 'Fresh milk from your cows and buffaloes.' },
  eggs: { name: 'Eggs', ico: '🥚', kind: 'product', sell: 9, info: 'Eggs from your chickens.' },
  paneer: { name: 'Paneer', ico: '🧀', kind: 'product', sell: 60, info: 'Made at the dairy from 2 milk.' },
  fish: { name: 'Fish', ico: '🐟', kind: 'product', sell: 22, info: 'Fresh from the village pond. Go fishing at the jetty!' },
  mango: { name: 'Mango', ico: '🥭', kind: 'crop', sell: 12, info: 'Sweet mangoes. Shake the big mango tree to get them.' },
};
// ---------------- crops ----------------
// grow: seconds from watering to harvest (it keeps growing while the game is closed); stages: seedling, young, grown, ready
export const CROPS = {
  wheat: { name: 'Wheat', ico: '🌾', seed: 10, grow: 60, water: 1, yield: 3, item: 'wheat', season: 'Rabi (winter)', level: 1 },
  rice: { name: 'Rice', ico: '🍚', seed: 14, grow: 90, water: 2, yield: 3, item: 'rice', season: 'Kharif (monsoon)', level: 2 },
  mustard: { name: 'Mustard', ico: '🌼', seed: 18, grow: 120, water: 1, yield: 3, item: 'mustard', season: 'Rabi (winter)', level: 3 },
  veg: { name: 'Vegetables', ico: '🥕', seed: 24, grow: 150, water: 2, yield: 3, item: 'veg', season: 'All year', level: 4 },
};
// ---------------- animals ----------------
export const ANIMALS = {
  cow: { name: 'Cow', ico: '🐄', cost: 300, food: 1, product: 'milk', qty: 1, cooldown: 90, level: 3 },
  buffalo: { name: 'Buffalo', ico: '🐃', cost: 450, food: 2, product: 'milk', qty: 2, cooldown: 120, level: 5 },
  chicken: { name: 'Chicken', ico: '🐔', cost: 60, food: 1, product: 'eggs', qty: 2, cooldown: 60, level: 2 },
};
export const PEN_SIZE = 14;   // animals that fit on your farm (dairy shed + poultry farm)
// ---------------- buildings ----------------
// w×d: footprint in grid cells (2 m each); cost: coins and materials; level: player level needed; fn: what it does
export const CELL = 2;
export const BUILDINGS = {   // plot: where it can stand (home 12x12, shop 9x9, big 16x14; decor anywhere)
  mud_house: { name: 'Kutcha House', cat: 'Homes', ico: '🛖', plot: 'home', w: 5, d: 5, cost: { coins: 120, wood: 12 }, level: 1, pop: 4, happy: 2, fn: 'A mud house with a thatched roof (+4 people).' },
  brick_house: { name: 'Pakka House', cat: 'Homes', ico: '🏠', plot: 'home', w: 5, d: 5, cost: { coins: 300, wood: 10, stone: 20 }, level: 3, pop: 6, happy: 4, fn: 'A strong brick house (+6 people).' },
  kothi: { name: 'Kothi (2 floors)', cat: 'Homes', ico: '🏡', plot: 'home', w: 5, d: 5, cost: { coins: 700, wood: 20, stone: 40 }, level: 5, pop: 10, happy: 6, fn: 'A two-storey house with a roof terrace (+10 people).' },
  haveli: { name: 'Haveli', cat: 'Homes', ico: '🏰', plot: 'home', w: 5, d: 5, cost: { coins: 1500, wood: 40, stone: 80 }, level: 8, pop: 14, happy: 10, fn: 'A grand haveli with jharokhas (+14 people).' },
  kirana: { name: 'Kirana Shop', cat: 'Shops', ico: '🏪', plot: 'shop', w: 4, d: 4, cost: { coins: 150, wood: 10, stone: 5 }, level: 1, happy: 5, fn: 'Mohan sells seeds and buys your produce for 10% more. Villagers order goods here.' },
  dhaba: { name: 'Chai Dhaba', cat: 'Shops', ico: '☕', plot: 'shop', w: 4, d: 4, cost: { coins: 250, wood: 15, stone: 5 }, level: 2, happy: 6, income: 4, fn: 'Hot chai and paratha. Earns coins every few minutes.' },
  mithai: { name: 'Mithai Shop', cat: 'Shops', ico: '🍬', plot: 'shop', w: 4, d: 4, cost: { coins: 400, wood: 15, stone: 15 }, level: 4, happy: 8, income: 6, fn: 'Laddoo, jalebi, barfi! Earns coins every few minutes.' },
  chakki: { name: 'Atta Chakki', cat: 'Production', ico: '⚙️', plot: 'shop', w: 4, d: 4, cost: { coins: 450, wood: 20, stone: 20 }, level: 4, happy: 4, income: 5, fn: 'Grinds wheat into atta for the village. Earns coins.' },
  dairy: { name: 'Dairy (Paneer)', cat: 'Production', ico: '🥛', plot: 'shop', w: 4, d: 4, cost: { coins: 400, wood: 20, stone: 10 }, level: 3, happy: 4, fn: 'Makes paneer from milk (2 milk → 1 paneer).' },
  school: { name: 'Primary School', cat: 'Public', ico: '🏫', plot: 'big', w: 7, d: 6, cost: { coins: 600, wood: 30, stone: 30 }, level: 4, happy: 10, fn: 'Masterji teaches the village children. Big happiness boost.' },
  panchayat: { name: 'Panchayat Bhawan', cat: 'Public', ico: '🏛️', plot: 'big', w: 7, d: 6, cost: { coins: 800, wood: 25, stone: 40 }, level: 5, happy: 10, fn: 'The Sarpanch holds the village meetings here.' },
  tree: { name: 'Neem Tree', cat: 'Decor', ico: '🌳', w: 1, d: 1, cost: { coins: 15 }, level: 1, happy: 1, fn: 'Shade and fresh air.' },
  flowers: { name: 'Flower Bed', cat: 'Decor', ico: '🌺', w: 1, d: 1, cost: { coins: 20 }, level: 1, happy: 1, fn: 'Marigolds and roses.' },
  lamp: { name: 'Street Light', cat: 'Decor', ico: '💡', w: 1, d: 1, cost: { coins: 40, stone: 2 }, level: 2, happy: 1, fn: 'Lights up the lane at night.' },
  haystack: { name: 'Haystack', cat: 'Decor', ico: '🌾', w: 1, d: 1, cost: { coins: 10, fodder: 2 }, level: 1, happy: 1, fn: 'A golden haystack.' },
};
export const BUILD_CATS = ['Homes', 'Shops', 'Production', 'Public', 'Decor'];
// the fixed places that need repairing (their own models in the village)
export const REPAIRS = {
  house: { name: 'Ancestral House', cost: { wood: 10, stone: 5, coins: 50 }, xp: 40 },
  well: { name: 'Village Well', cost: { stone: 8, coins: 40 }, xp: 30 },
};
// ---------------- villagers ----------------
export const NPCS = {
  sarpanch: { name: 'Sarpanch Ji', role: 'Village Leader', ico: '👳', person: 'groom', tint: 0xf4f0e8, skin: 0xa86b3c, hair: 0x2a2a2a },
  ramu: { name: 'Ramu Kaka', role: 'Farmer', ico: '👨‍🌾', person: 'uncle', tint: 0x2a8a4a, skin: 0x8d5524, hair: 0x1a1210 },
  shanti: { name: 'Shanti Didi', role: 'Dairy Owner', ico: '👩', person: 'pedF', tint: 0xe84a8a, skin: 0xc68642, hair: 0x1a1210 },
  mohan: { name: 'Mohan Bhaiya', role: 'Shopkeeper', ico: '🧑', person: 'fan', tint: 0xffb21a, skin: 0xa86b3c, hair: 0x1a1210 },
  masterji: { name: 'Masterji', role: 'Teacher', ico: '👓', person: 'granny', tint: 0x2a6ad8, skin: 0xc68642, hair: 0x9a9a9a },
};
// what villagers ask for (orders): item, how many, coins reward on top of the market price
export const ORDER_POOL = [
  { npc: 'ramu', item: 'wheat', min: 2, max: 4, text: 'Beta, my flour tin is empty. Can you bring me some wheat?' },
  { npc: 'shanti', item: 'fodder', min: 3, max: 6, text: 'My cows are hungry! I need fodder.' },
  { npc: 'mohan', item: 'rice', min: 2, max: 4, text: 'Customers keep asking for rice. Can you supply some?' },
  { npc: 'masterji', item: 'veg', min: 1, max: 3, text: 'The school mid-day meal needs fresh vegetables.' },
  { npc: 'sarpanch', item: 'wood', min: 5, max: 9, text: 'The chaupal bench is broken. We need wood to fix it.' },
  { npc: 'mohan', item: 'milk', min: 1, max: 3, text: 'Milk sells fast in my shop. Bring me some?' },
  { npc: 'shanti', item: 'mustard', min: 1, max: 3, text: 'I want to press mustard oil for the kitchen.' },
  { npc: 'ramu', item: 'eggs', min: 2, max: 4, text: 'My grandchildren love anda bhurji!' },
  { npc: 'masterji', item: 'wheat', min: 3, max: 5, text: 'For the school kitchen: wheat for rotis.' },
  { npc: 'sarpanch', item: 'stone', min: 5, max: 8, text: 'The village lane has potholes. We need stone.' },
  { npc: 'masterji', item: 'mango', min: 3, max: 6, text: 'The children want mangoes after school!' },
  { npc: 'shanti', item: 'fish', min: 1, max: 3, text: 'Fish curry tonight! Can you catch some for me?' },
  { npc: 'mohan', item: 'mango', min: 4, max: 8, text: 'Mango season! My customers want the sweetest ones.' },
];
// ---------------- quests ----------------
// each objective listens for one game event: { ev, id?, n } (n times). giver: who gives the quest; hint: where to go
export const QUESTS = [
  { id: 'q1', title: 'Welcome Home', giver: 'sarpanch', text: 'Welcome to Apna Gaon! Your grandfather\'s old house is waiting. Go and see it.', goal: { ev: 'reach', id: 'house', n: 1 }, hint: 'Walk with the joystick 🕹️ or tap your Ancestral House. Follow the yellow hand!', target: 'house', reward: { coins: 50, xp: 20 } },
  { id: 'q2', title: 'Repair the House', giver: 'sarpanch', text: 'The roof has fallen in. Collect 10 wood and 5 stone, then repair your house.', goal: { ev: 'repair', id: 'house', n: 1 }, hint: 'Chop wood 🪓 at the wood yard and break stone ⛏️ at the quarry, then walk to your house → 🔨 REPAIR.', target: 'house', reward: { coins: 100, xp: 40 } },
  { id: 'd1', title: 'Design Your Home', giver: 'shanti', text: 'Your house is fixed! Now make it beautiful: pick a wall colour, windows, a door, flower pots, anything you like.', goal: { ev: 'decorate', n: 1 }, hint: 'At your house press 🎨 DESIGN, choose, then SAVE.', target: 'design', reward: { coins: 120, xp: 40 } },
  { id: 'q3', title: 'Clear a Field', giver: 'ramu', text: 'Your family field is full of weeds and rocks. Clear one plot so we can farm.', goal: { ev: 'clear', n: 1 }, hint: 'Walk to a weedy field → 🚜 TRACTOR to plough it (or 🌿 BY HAND, slower).', target: 'plot', reward: { coins: 40, xp: 20, fodder: 2 } },
  { id: 'q4', title: 'Sow Some Wheat', giver: 'ramu', text: 'Wheat is the easiest crop. Plant it and give it water.', goal: { ev: 'plant', id: 'wheat', n: 1 }, hint: 'At a ploughed field → 🌾 sow by hand, or 🌱 SEED DRILL with the tractor. Then 💧 WATER it.', target: 'plot', reward: { coins: 30, xp: 20, water: 3 } },
  { id: 'q5', title: 'The First Harvest', giver: 'ramu', text: 'Water the wheat and wait for it to turn golden. Then harvest it!', goal: { ev: 'harvest', id: 'wheat', n: 1 }, hint: 'Water the wheat, wait till it is golden, then 🧺 harvest by hand or with the 🌾 COMBINE.', target: 'plot', reward: { coins: 60, xp: 30 } },
  { id: 's1', title: 'Drive the Tractor', giver: 'ramu', text: 'My red tractor is in the shed by the bazaar. Plough (or sow) a whole field with it. So much faster than by hand!', goal: { ev: 'tractor', n: 1 }, hint: 'Get on the tractor and press 🧭 AUTO: it drives to the field and ploughs it.', target: 'tractor', reward: { coins: 80, xp: 40 } },
  { id: 'b1', title: 'Ride the Bullet', giver: 'mohan', text: 'My cousin left his Bullet motorbike near your house. Take it for a spin round the village! Dug-dug-dug!', goal: { ev: 'bike', n: 1 }, hint: 'Get on the motorbike and ride around the village.', target: 'bike', reward: { coins: 100, xp: 40 } },
  { id: 'q6', title: 'Fix the Village Well', giver: 'sarpanch', text: 'The village well is broken. Fix it with stone so everyone has clean water.', goal: { ev: 'repair', id: 'well', n: 1 }, hint: 'Get 8 stone 🪨 and 40 coins, then tap the well → REPAIR.', target: 'well', reward: { coins: 80, xp: 30, water: 5 } },
  { id: 'q7', title: 'Sell at the Market', giver: 'mohan', text: 'Bring your harvest to my stall in the village square. I pay fair prices!', goal: { ev: 'sell', n: 1 }, hint: 'Walk to Mohan\'s stall in the bazaar and sell.', target: 'stall', reward: { coins: 40, xp: 20 } },
  { id: 's2', title: 'To the Mandi!', giver: 'mohan', text: 'The Krishi Mandi pays more than my stall. Load your harvest on the bullock cart and sell it there!', goal: { ev: 'mandi', n: 1 }, hint: 'Drive the 🐂 bullock cart (or the tractor with the 🛒 trolley) to the mandi → SELL. +25% price!', target: 'mandi', reward: { coins: 100, xp: 50 } },
  { id: 'q8', title: 'Open a Kirana Shop', giver: 'mohan', text: 'A real shop would help the whole village. Build a Kirana Shop!', goal: { ev: 'build', id: 'kirana', n: 1 }, hint: 'Tap BUILD and place a Kirana Shop.', target: null, reward: { coins: 80, xp: 40 } },
  { id: 'q9', title: 'Help a Neighbour', giver: 'shanti', text: 'Villagers need things. Complete one villager order.', goal: { ev: 'order', n: 1 }, hint: 'Tap a villager with a 📦 above their head and GIVE what they ask for.', target: 'order', reward: { coins: 100, xp: 40 } },
  { id: 'm1', title: 'Bhangra at the Chowk', giver: 'sarpanch', text: 'The dhol is playing at the chowk! Everyone is dancing. Show the village your bhangra!', goal: { ev: 'bhangra', n: 1 }, hint: 'Go to the chowk and press 💃 BHANGRA. Tap the dhols in time!', target: 'mela', reward: { coins: 150, xp: 60 } },
  { id: 'q10', title: 'A New Family', giver: 'sarpanch', text: 'A family wants to move to our village. Build them a house!', goal: { ev: 'build', id: 'house', n: 1 }, hint: 'Tap BUILD and place a Mud House or a Brick House.', target: null, reward: { coins: 150, xp: 60 } },
  // chapter 2 – Growing Village (playable after the tutorial), with the fun of village life
  { id: 'f1', title: 'Meet Moti', giver: 'ramu', text: 'A friendly dog has been following you around! Give him a pat. His name is Moti.', goal: { ev: 'pet', n: 1 }, hint: 'Tap Moti the dog → ❤️ PET.', target: 'dog', reward: { coins: 40, xp: 20 } },
  { id: 'f2', title: 'Gone Fishing', giver: 'ramu', text: 'The pond is full of fish. Take a rod from the jetty and catch two!', goal: { ev: 'fish', n: 2 }, hint: 'Tap the jetty on the pond, then PULL when the float dips!', target: 'jetty', reward: { coins: 80, xp: 40 } },
  { id: 'f3', title: 'Mango Season', giver: 'masterji', text: 'The big mango tree by your house is full of ripe mangoes. Shake it and collect 5!', goal: { ev: 'mango', n: 5 }, hint: 'Walk to the big mango tree behind your house → SHAKE.', target: 'mango', reward: { coins: 60, xp: 30 } },
  { id: 'q11', title: 'Chickens in the Yard', giver: 'shanti', text: 'Buy a chicken at the animal pen and feed it.', goal: { ev: 'buyAnimal', id: 'chicken', n: 1 }, hint: 'Go to the poultry farm 🐔 → BUY a hen.', target: 'pen', reward: { coins: 60, xp: 30 } },
  { id: 'q12', title: 'Grow More Crops', giver: 'ramu', text: 'Harvest 3 crops of any kind.', goal: { ev: 'harvest', n: 3 }, hint: 'Plant, water and harvest in your fields.', target: 'plot', reward: { coins: 120, xp: 50 } },
  { id: 'f4', title: 'The Runaway Chicken', giver: 'shanti', text: 'Oh no, one of my chickens escaped! Please catch it before it reaches the fields!', goal: { ev: 'chicken', n: 1 }, hint: 'Tap the runaway chicken to chase and catch it!', target: 'chicken', reward: { coins: 90, xp: 40 } },
  { id: 'r1', title: 'Bail Gaadi Race', giver: 'ramu', text: 'The bullock cart race on the main road! Beat Sukha and Bittu and the prize is yours.', goal: { ev: 'cartrace', n: 1 }, hint: 'Go to the race start on the main road and press 🐂 RACE. Tap in the green to make your bulls run!', target: 'race', reward: { coins: 200, xp: 80 } },
  { id: 'q13', title: 'Our First Cow', giver: 'shanti', text: 'A cow gives fresh milk every day. Buy one!', goal: { ev: 'buyAnimal', id: 'cow', n: 1 }, hint: 'Go to the dairy shed 🐄 → BUY a cow (level 3).', target: 'pen', reward: { coins: 100, xp: 50 } },
  { id: 'q14', title: 'Fresh Milk', giver: 'shanti', text: 'Feed your animals and collect 3 milk.', goal: { ev: 'collect', id: 'milk', n: 3 }, hint: 'At the dairy shed → 🌾 FEED your cows, wait, then 🥛 MILK them.', target: 'pen', reward: { coins: 120, xp: 50 } },
  { id: 'g1', title: 'Gobar ke Uple', giver: 'shanti', text: 'Your cattle make lots of gobar! Collect it and slap 5 uple (dung cakes) on the wall to dry. Dadi says nothing burns better in the chulha!', goal: { ev: 'uple', n: 5 }, hint: 'At the dairy press 💩 GOBAR, then at the uple wall press 🟤 UPLE.', target: 'uple', reward: { coins: 150, xp: 60 } },
  { id: 's3', title: 'Milk for the Dairy', giver: 'shanti', text: 'The milk collection centre buys fresh milk at a good price. Take your milk there!', goal: { ev: 'mandi', n: 1 }, hint: 'Walk to the 🥛 Milk Collection Centre → SELL MILK.', target: 'dairyShop', reward: { coins: 120, xp: 50 } },
  { id: 's4', title: 'Combine Harvest', giver: 'ramu', text: 'Big farmers use the combine harvester. Harvest a whole field with it!', goal: { ev: 'combine', n: 1 }, hint: 'When a field is golden, tap the 🌾 COMBINE → DRIVE and drive over the crop.', target: 'combine', reward: { coins: 150, xp: 60 } },
  { id: 't1', title: 'Tractor Tochan', giver: 'ramu', text: 'Sukha says his blue tractor is stronger than yours. Prove him wrong in a tractor tug-of-war!', goal: { ev: 'tochan', n: 1 }, hint: 'Go to the dangal ground and press 🚜 TOCHAN. Tap GAS as fast as you can!', target: 'tochan', reward: { coins: 250, xp: 100 } },
  { id: 'f5', title: 'Treasure Hunt', giver: 'sarpanch', text: 'Moti has a great nose! When he barks at a sparkling spot, dig there for treasure.', goal: { ev: 'treasure', n: 2 }, hint: 'When Moti barks at a sparkle, tap it → DIG.', target: 'treasure', reward: { coins: 150, xp: 60 } },
  { id: 'f6', title: 'Gully Cricket', giver: 'masterji', text: 'The children are playing cricket by the pond. Bat for them and score 12 runs!', goal: { ev: 'cricket', n: 12 }, hint: 'Go to the cricket ground by the pond → BAT, then HIT when the ball reaches you.', target: 'cricket', reward: { coins: 120, xp: 60 } },
  { id: 'k1', title: 'Open a Chai Dhaba', giver: 'mohan', text: 'Everyone wants chai! Build a Chai Dhaba in the bazaar. It earns coins all day.', goal: { ev: 'build', id: 'dhaba', n: 1 }, hint: 'Go to an empty shop plot and build a Chai Dhaba.', target: null, reward: { coins: 200, xp: 80 } },
  { id: 'q15', title: 'Five Happy Customers', giver: 'mohan', text: 'Complete 5 villager orders.', goal: { ev: 'order', n: 5 }, hint: 'Tap villagers with a 📦 above their head.', target: 'order', reward: { coins: 250, xp: 80 } },
  { id: 'q16', title: 'Build the Dairy', giver: 'shanti', text: 'With a dairy we can make paneer from milk!', goal: { ev: 'build', id: 'dairy', n: 1 }, hint: 'Tap BUILD → Production → Dairy.', target: null, reward: { coins: 200, xp: 80 } },
  { id: 'q17', title: 'A School for Our Children', giver: 'masterji', text: 'The children study under a tree. Build them a school!', goal: { ev: 'build', id: 'school', n: 1 }, hint: 'Tap BUILD → Public → Primary School.', target: null, reward: { coins: 300, xp: 120 } },
  { id: 'q18', title: 'The Panchayat Bhawan', giver: 'sarpanch', text: 'Our village deserves a proper Panchayat Bhawan.', goal: { ev: 'build', id: 'panchayat', n: 1 }, hint: 'Tap BUILD → Public → Panchayat Bhawan.', target: null, reward: { coins: 400, xp: 150 } },
  { id: 'q19', title: 'A Growing Village', giver: 'sarpanch', text: 'Grow the village to 30 people.', goal: { ev: 'population', n: 30 }, hint: 'Build more houses.', target: null, reward: { coins: 500, xp: 200 } },
  { id: 'q20', title: 'Prosperous Farmer', giver: 'ramu', text: 'Earn 5,000 coins in total.', goal: { ev: 'earn', n: 5000 }, hint: 'Farm, sell, fill orders and make paneer.', target: null, reward: { coins: 500, xp: 200 } },
];
// the missions in short chapters: one chapter at a time on screen
export const QUEST_CH = [
  { title: 'Ghar Wapsi · Coming Home', ico: '🏠', ids: ['q1', 'q2', 'd1', 'q3', 'q4', 'q5'] },
  { title: 'The Tractor and the Bullet', ico: '🚜', ids: ['s1', 'b1', 'q6', 'q7', 's2'] },
  { title: 'Dhol at the Chowk', ico: '💃', ids: ['q8', 'q9', 'm1', 'q10', 'f1', 'f2'] },
  { title: 'Mangoes, Hens and the Big Race', ico: '🐂', ids: ['f3', 'q11', 'q12', 'f4', 'r1'] },
  { title: 'The Dairy Farmer', ico: '🐄', ids: ['q13', 'q14', 'g1', 's3', 's4', 't1', 'f5', 'f6'] },
  { title: 'A Growing Village', ico: '🏫', ids: ['k1', 'q15', 'q16', 'q17', 'q18', 'q19', 'q20'] },
];
// ---------------- the roadmap: 10 chapters, 50 levels (one persistent village) ----------------
export const CHAPTERS = [
  { n: 1, title: 'A New Beginning', levels: '1–5', missions: 'Arrive, repair the house, clear the farm, plant wheat, fix the well, build a house', live: true },
  { n: 2, title: 'Growing Village', levels: '6–10', missions: 'More homes, new crops, buy a cow, open a kirana shop, a dairy, a school', live: true },
  { n: 3, title: 'Village Economy', levels: '11–15', missions: 'Flour mill, vegetable market, ten orders, earn ₹10,000' },
  { n: 4, title: 'Education & Healthcare', levels: '16–20', missions: 'Recruit a teacher, health centre, sports day' },
  { n: 5, title: 'Modern Agriculture', levels: '21–25', missions: 'Tractor, irrigation, sugarcane, warehouse, supply the town' },
  { n: 6, title: 'Village Connectivity', levels: '26–30', missions: 'Bridge, new area, streetlights, auto service, bus stop' },
  { n: 7, title: 'The Great Village Mela', levels: '31–35', missions: 'Decorate, build stalls, competitions, host the festival' },
  { n: 8, title: 'Exploration', levels: '36–40', missions: 'Forest, animal rescue, the cave, treasure, a new region' },
  { n: 9, title: 'A Prosperous Village', levels: '41–45', missions: 'Hospital, bigger school, marketplace, cooperative, 100 residents' },
  { n: 10, title: "India's Dream Village", levels: '46–50', missions: 'Community centre, solar power, connect villages, championship' },
];
// player level from XP: level n needs 60·n·(n+1)/2 XP in total
export const xpFor = n => 60 * n * (n - 1) / 2;
export function levelOf(xp) { let n = 1; while (n < 50 && xp >= xpFor(n + 1)) n++; return n; }
