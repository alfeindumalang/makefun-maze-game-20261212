// The five levels of Labirin Lentera: each one a bigger maze, a tighter
// clock, more traps, and a new twist, so later mazes are harder for a reason
// rather than merely larger.
export const LEVELS = [
  {
    name: 'Lorong Pertama',
    cols: 9, rows: 7,
    timeLimit: 75,
    traps: 2, lanterns: 2, coins: 5,
    guardians: 0,
    hint: 'Ikuti cahaya. Kunci membuka pintu menuju jalan keluar.',
  },
  {
    name: 'Taman Berduri',
    cols: 11, rows: 9,
    timeLimit: 90,
    traps: 4, lanterns: 2, coins: 7,
    guardians: 0,
    hint: 'Duri memakan hati dan waktu. Jalan buntu kadang menyimpan lentera.',
  },
  {
    name: 'Gua Penjaga',
    cols: 13, rows: 9,
    timeLimit: 110,
    traps: 5, lanterns: 3, coins: 8,
    guardians: 1,
    hint: 'Penjaga berpatroli di koridor. Jangan menabraknya.',
  },
  {
    name: 'Labirin Senja',
    cols: 15, rows: 11,
    timeLimit: 130,
    traps: 7, lanterns: 3, coins: 10,
    guardians: 1,
    hint: 'Semakin jauh, semakin gelap. Lentera adalah nyawamu yang kedua.',
  },
  {
    name: 'Puncak Lentera',
    cols: 17, rows: 11,
    timeLimit: 150,
    traps: 9, lanterns: 4, coins: 12,
    guardians: 2,
    hint: 'Satu lentera terakhir. Buktikan jalan pulangmu.',
  },
];

/** How many levels the game holds. */
export const LEVEL_COUNT = LEVELS.length;
