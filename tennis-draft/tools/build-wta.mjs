// Builds tennis-draft/data/wta-players.json. Ratings are relative to the WTA.
import { writeFileSync } from "node:fs";

const ATTRS = ["SRV", "RET", "FH", "BH", "NET", "TCH", "MOV", "STA", "MEN"];
const SHAPE = {
  serve: [8, -2, 2, -1, 1, 0, -1, 0, 1],
  return: [-2, 7, 1, 3, -3, 1, 2, 1, 2],
  clay: [-3, 2, 4, 2, -4, 1, 3, 3, 1],
  net: [-1, 0, 1, 0, 9, 2, 1, -1, 1],
  all: [1, 1, 2, 2, 3, 2, 1, 1, 2],
  base: [1, 1, 4, 3, -3, 0, 1, 2, 1],
};

function clamp(n) {
  return Math.max(50, Math.min(99, Math.round(n)));
}

// Serve and net skip the personal surface profile. Every player gets the same
// shift: grass up, hard neutral, clay down.
const SURFACE = {
  SRV: { Hard: 0, Clay: -5, Grass: 3 },
  NET: { Hard: 0, Clay: -3, Grass: 3 },
};

function player(era, [name, country, peak, shape, boost]) {
  // Levels sit near the ATP peak-rank curve. Boosts are halved so one weapon
  // spikes without lifting the whole stat line into the 90s.
  const level = peak <= 1 ? 83 : peak <= 3 ? 80 : peak <= 8 ? 79 : peak <= 16 ? 77 : peak <= 30 ? 75 : 72;
  const off = SHAPE[shape] || SHAPE.base;
  const base = {};
  ATTRS.forEach((key, i) => {
    const extra = Math.round(((boost && boost[key]) || 0) * 0.5);
    base[key] = clamp(level + off[i] + extra);
  });
  const profile = {
    Grass: shape === "serve" || shape === "net" ? 3 : shape === "clay" ? -2 : 1,
    Clay: shape === "clay" ? 4 : shape === "serve" ? -1 : 0,
    Hard: shape === "clay" ? -1 : 2,
  };
  const surface = {};
  for (const court of ["Hard", "Clay", "Grass"]) {
    surface[court] = {};
    for (const key of ATTRS) {
      if (key === "SRV" || key === "NET") {
        surface[court][key] = clamp(base[key] + SURFACE[key][court]);
        continue;
      }
      const touch = key === "FH" || key === "MOV" ? profile[court] : Math.round(profile[court] / 2);
      surface[court][key] = clamp(base[key] + touch);
    }
  }
  const ovr = {};
  for (const court of ["Hard", "Clay", "Grass"]) {
    ovr[court] = Math.round((ATTRS.reduce((sum, key) => sum + surface[court][key], 0) / ATTRS.length) * 10) / 10;
  }
  return {
    era, name, country, hand: "R", peak_rank: peak, slams_in_era: peak <= 5 ? Math.max(0, 6 - peak) : 0,
    style: shape === "net" ? "Serve-volley" : shape === "clay" ? "Clay" : "Baseline",
    base, profile, surface, ovr,
    all_court: Math.round(((ovr.Hard + ovr.Clay + ovr.Grass) / 3) * 10) / 10,
  };
}

const ERAS = {
  "Pre-1980s": [
    ["Chris Evert", "USA", 1, "base", { BH: 8, MEN: 6, STA: 4 }],
    ["Billie Jean King", "USA", 1, "net", { NET: 6, TCH: 4, MEN: 5 }],
    ["Margaret Court", "AUS", 1, "all", { FH: 5, STA: 4, MEN: 4 }],
    ["Martina Navratilova", "USA", 2, "net", { NET: 7, SRV: 4, MOV: 3 }],
    ["Evonne Goolagong", "AUS", 2, "all", { TCH: 5, MOV: 4, FH: 3 }],
    ["Virginia Wade", "GBR", 3, "serve", { SRV: 4 }],
    ["Tracy Austin", "USA", 3, "base", { BH: 4, RET: 3 }],
    ["Rosemary Casals", "USA", 6, "net"],
    ["Nancy Richey", "USA", 6, "clay"],
    ["Kerry Melville Reid", "AUS", 7, "base"],
    ["Olga Morozova", "URS", 7, "all"],
    ["Dianne Fromholtz", "AUS", 8, "base"],
    ["Wendy Turnbull", "AUS", 8, "all"],
    ["Betty Stove", "NED", 9, "serve"],
    ["Sue Barker", "GBR", 9, "base"],
    ["Virginia Ruzici", "ROU", 10, "clay"],
    ["Mima Jausovec", "YUG", 10, "clay"],
    ["Renáta Tomanová", "TCH", 12, "clay"],
    ["Regina Maršíková", "TCH", 12, "base"],
    ["Hana Mandlíková", "TCH", 5, "all", { FH: 4, MOV: 3 }],
    ["Pam Shriver", "USA", 4, "serve", { SRV: 5, NET: 3 }],
    ["Andrea Jaeger", "USA", 4, "return", { RET: 4 }],
    ["Kathy Jordan", "USA", 11, "net"],
    ["Anne Smith", "USA", 13, "net"],
    ["Sylvia Hanika", "GER", 11, "base"],
    ["Bettina Bunge", "GER", 14, "serve"],
    ["Ivanna Madruga", "ARG", 15, "clay"],
    ["Greer Stevens", "RSA", 14, "all"],
    ["Yvonne Vermaak", "RSA", 20, "base"],
    ["Ilana Kloss", "RSA", 18, "net"],
    ["Linky Boshoff", "RSA", 22, "base"],
    ["Helen Gourlay", "AUS", 16, "base"],
    ["Lesley Hunt", "AUS", 19, "base"],
    ["Janet Newberry", "USA", 21, "base"],
    ["Ann Kiyomura", "USA", 23, "net"],
    ["Kathy May", "USA", 17, "base"],
    ["Jeanne Evert", "USA", 24, "clay"],
    ["Barbara Jordan", "USA", 25, "base"],
    ["Laura duPont", "USA", 26, "base"],
    ["Marita Redondo", "USA", 27, "base"],
    ["JoAnne Russell", "USA", 28, "all"],
    ["Kathy Horvath", "USA", 15, "clay"],
    ["Claudia Kohde-Kilsch", "GER", 8, "serve", { SRV: 4 }],
    ["Helena Suková", "TCH", 6, "serve", { SRV: 3, FH: 2 }],
    ["Manuela Maleeva", "BUL", 6, "base", { STA: 3, MEN: 3 }],
    ["Zina Garrison", "USA", 9, "all"],
    ["Stephanie Rehe", "USA", 29, "serve"],
    ["Mary Joe Fernández", "USA", 13, "return"],
    ["Katerina Maleeva", "BUL", 16, "base"],
    ["Nathalie Tauziat", "FRA", 18, "serve"],
  ],
  "1980s": [
    ["Steffi Graf", "GER", 1, "base", { FH: 8, MOV: 6, SRV: 3, MEN: 4 }],
    ["Martina Navratilova", "USA", 1, "net", { NET: 8, SRV: 5, TCH: 3 }],
    ["Chris Evert", "USA", 2, "clay", { BH: 7, MEN: 5, STA: 3 }],
    ["Gabriela Sabatini", "ARG", 3, "base", { BH: 4, FH: 3 }],
    ["Hana Mandlíková", "TCH", 3, "all", { FH: 4, MOV: 3 }],
    ["Pam Shriver", "USA", 4, "serve", { SRV: 5 }],
    ["Helena Suková", "TCH", 4, "serve", { SRV: 4 }],
    ["Manuela Maleeva", "BUL", 5, "base", { STA: 3 }],
    ["Claudia Kohde-Kilsch", "GER", 5, "serve", { SRV: 4 }],
    ["Zina Garrison", "USA", 6, "all"],
    ["Arantxa Sánchez Vicario", "ESP", 6, "clay", { RET: 4, MOV: 3, STA: 3 }],
    ["Monica Seles", "YUG", 2, "base", { FH: 6, BH: 5, MEN: 3 }],
    ["Jana Novotná", "TCH", 7, "net", { NET: 4 }],
    ["Conchita Martínez", "ESP", 8, "clay"],
    ["Mary Joe Fernández", "USA", 7, "return"],
    ["Katerina Maleeva", "BUL", 9, "base"],
    ["Nathalie Tauziat", "FRA", 10, "serve"],
    ["Lori McNeil", "USA", 11, "all"],
    ["Kathy Rinaldi", "USA", 12, "base"],
    ["Bonnie Gadusek", "USA", 13, "base"],
    ["Bettina Bunge", "GER", 14, "serve"],
    ["Sylvia Hanika", "GER", 12, "base"],
    ["Wendy Turnbull", "AUS", 10, "all"],
    ["Andrea Jaeger", "USA", 8, "return"],
    ["Tracy Austin", "USA", 5, "base", { BH: 3 }],
    ["Carling Bassett", "CAN", 15, "base"],
    ["Helen Kelesi", "CAN", 16, "base"],
    ["Patty Fendick", "USA", 18, "base"],
    ["Elise Burgin", "USA", 20, "net"],
    ["Betsy Nagelsen", "USA", 22, "net"],
    ["Anne White", "USA", 24, "serve"],
    ["Melissa Gurney", "USA", 26, "base"],
    ["Camille Benjamin", "USA", 28, "base"],
    ["Gretchen Magers", "USA", 30, "base"],
    ["Isabel Cueto", "GER", 17, "clay"],
    ["Claudia Porwik", "GER", 21, "base"],
    ["Radka Zrubáková", "TCH", 19, "base"],
    ["Regina Rajchrtová", "TCH", 23, "base"],
    ["Iva Budařová", "TCH", 25, "base"],
    ["Catherine Tanvier", "FRA", 20, "base"],
    ["Pascale Paradis", "FRA", 22, "base"],
    ["Nathalie Herreman", "FRA", 27, "base"],
    ["Judith Wiesner", "AUT", 18, "base"],
    ["Barbara Paulus", "AUT", 16, "base"],
    ["Petra Huber", "AUT", 29, "base"],
    ["Csilla Bartos", "HUN", 31, "base"],
    ["Andrea Temesvári", "HUN", 14, "base"],
    ["Raffaella Reggi", "ITA", 13, "base"],
    ["Sandra Cecchini", "ITA", 15, "clay"],
    ["Laura Golarsa", "ITA", 32, "base"],
  ],
  "1990s": [
    ["Steffi Graf", "GER", 1, "base", { FH: 7, MOV: 5, SRV: 3, MEN: 4 }],
    ["Monica Seles", "USA", 1, "base", { FH: 7, BH: 6, MEN: 3 }],
    ["Martina Hingis", "SUI", 1, "all", { TCH: 6, RET: 4, BH: 3, MEN: 3 }],
    ["Lindsay Davenport", "USA", 2, "base", { FH: 4, SRV: 3, STA: 2 }],
    ["Arantxa Sánchez Vicario", "ESP", 2, "clay", { RET: 5, STA: 4, MOV: 3 }],
    ["Jana Novotná", "CZE", 3, "net", { NET: 5, TCH: 3 }],
    ["Conchita Martínez", "ESP", 3, "clay", { FH: 3 }],
    ["Venus Williams", "USA", 3, "serve", { SRV: 6, FH: 3, MOV: 2 }],
    ["Serena Williams", "USA", 4, "serve", { SRV: 5, FH: 4, MEN: 3 }],
    ["Mary Pierce", "FRA", 4, "base", { FH: 4, SRV: 2 }],
    ["Jennifer Capriati", "USA", 5, "base", { FH: 3, STA: 2 }],
    ["Amanda Coetzer", "RSA", 6, "return", { RET: 4, MOV: 3 }],
    ["Iva Majoli", "CRO", 6, "clay"],
    ["Anke Huber", "GER", 7, "base"],
    ["Mary Joe Fernández", "USA", 5, "return", { RET: 3 }],
    ["Gabriela Sabatini", "ARG", 4, "base", { BH: 3 }],
    ["Kimiko Date", "JPN", 8, "base"],
    ["Naoko Sawamatsu", "JPN", 14, "base"],
    ["Ai Sugiyama", "JPN", 10, "all"],
    ["Irina Spîrlea", "ROU", 9, "base"],
    ["Ruxandra Dragomir", "ROU", 15, "base"],
    ["Karina Habšudová", "SVK", 12, "base"],
    ["Henrieta Nagyová", "SVK", 18, "base"],
    ["Dominique Van Roost", "BEL", 11, "base"],
    ["Sabine Appelmans", "BEL", 13, "serve"],
    ["Els Callens", "BEL", 20, "base"],
    ["Sandrine Testud", "FRA", 9, "base"],
    ["Nathalie Tauziat", "FRA", 8, "serve"],
    ["Julie Halard-Decugis", "FRA", 12, "base"],
    ["Amélie Mauresmo", "FRA", 5, "all", { FH: 3, TCH: 2 }],
    ["Anna Kournikova", "RUS", 8, "all"],
    ["Elena Likhovtseva", "RUS", 16, "base"],
    ["Tatiana Panova", "RUS", 22, "base"],
    ["Magdalena Maleeva", "BUL", 7, "base"],
    ["Patty Schnyder", "SUI", 7, "base"],
    ["Barbara Schett", "AUT", 14, "base"],
    ["Sylvia Plischke", "AUT", 24, "base"],
    ["Barbara Paulus", "AUT", 13, "base"],
    ["Chanda Rubin", "USA", 6, "base"],
    ["Lisa Raymond", "USA", 15, "net"],
    ["Corina Morariu", "USA", 17, "base"],
    ["Meghann Shaughnessy", "USA", 19, "serve"],
    ["Mirjana Lučić", "CRO", 18, "serve"],
    ["Silvija Talaja", "CRO", 21, "clay"],
    ["Paola Suárez", "ARG", 10, "clay"],
    ["Florencia Labat", "ARG", 23, "base"],
    ["Inés Gorrochategui", "ARG", 16, "base"],
    ["Angélica Gavaldón", "MEX", 26, "base"],
    ["Sarah Pitkowski", "FRA", 25, "base"],
    ["Alexia Dechaume", "FRA", 28, "base"],
    ["Nathalie Dechy", "FRA", 16, "base"],
  ],
  "2000s": [
    ["Serena Williams", "USA", 1, "serve", { SRV: 8, FH: 5, MEN: 5, STA: 2 }],
    ["Justine Henin", "BEL", 1, "all", { BH: 7, TCH: 4, FH: 3, MEN: 3 }],
    ["Kim Clijsters", "BEL", 1, "base", { FH: 5, MOV: 4, STA: 3 }],
    ["Venus Williams", "USA", 2, "serve", { SRV: 7, FH: 3 }],
    ["Lindsay Davenport", "USA", 2, "base", { FH: 4, SRV: 2 }],
    ["Jennifer Capriati", "USA", 2, "base", { FH: 4, STA: 2 }],
    ["Amélie Mauresmo", "FRA", 3, "all", { FH: 3, TCH: 3 }],
    ["Maria Sharapova", "RUS", 2, "serve", { SRV: 6, FH: 4, MEN: 3 }],
    ["Martina Hingis", "SUI", 3, "all", { TCH: 5, RET: 3 }],
    ["Elena Dementieva", "RUS", 4, "return", { RET: 4, FH: 2 }],
    ["Svetlana Kuznetsova", "RUS", 3, "all", { FH: 3 }],
    ["Ana Ivanovic", "SRB", 4, "base", { FH: 4 }],
    ["Jelena Janković", "SRB", 4, "base", { MOV: 3, STA: 2 }],
    ["Dinara Safina", "RUS", 5, "base", { FH: 3 }],
    ["Nadia Petrova", "RUS", 6, "serve"],
    ["Vera Zvonareva", "RUS", 7, "base"],
    ["Anna Chakvetadze", "RUS", 8, "base"],
    ["Elena Vesnina", "RUS", 14, "all"],
    ["Li Na", "CHN", 5, "base", { FH: 3, MEN: 2 }],
    ["Zheng Jie", "CHN", 15, "base"],
    ["Peng Shuai", "CHN", 16, "all"],
    ["Ai Sugiyama", "JPN", 10, "all"],
    ["Kimiko Date", "JPN", 12, "base"],
    ["Patty Schnyder", "SUI", 7, "base"],
    ["Francesca Schiavone", "ITA", 6, "clay", { TCH: 2, STA: 2 }],
    ["Flavia Pennetta", "ITA", 8, "base"],
    ["Roberta Vinci", "ITA", 11, "all"],
    ["Sara Errani", "ITA", 9, "clay"],
    ["Anabel Medina Garrigues", "ESP", 16, "clay"],
    ["Conchita Martínez", "ESP", 12, "clay"],
    ["Virginia Ruano Pascual", "ESP", 18, "net"],
    ["Daniela Hantuchová", "SVK", 8, "base"],
    ["Dominika Cibulková", "SVK", 10, "base"],
    ["Nicole Vaidišová", "CZE", 9, "base"],
    ["Lucie Šafářová", "CZE", 11, "serve"],
    ["Petra Kvitová", "CZE", 6, "serve", { FH: 4, SRV: 2 }],
    ["Agnieszka Radwańska", "POL", 4, "all", { TCH: 4, RET: 3, MOV: 2 }],
    ["Caroline Wozniacki", "DEN", 3, "return", { RET: 4, STA: 3, MOV: 2 }],
    ["Victoria Azarenka", "BLR", 3, "base", { BH: 3, FH: 3, MEN: 2 }],
    ["Samantha Stosur", "AUS", 5, "serve", { SRV: 3, FH: 2 }],
    ["Jelena Dokić", "AUS", 6, "base"],
    ["Alicia Molik", "AUS", 8, "serve"],
    ["Marion Bartoli", "FRA", 7, "return", { RET: 3, BH: 2 }],
    ["Mary Pierce", "FRA", 5, "base"],
    ["Amélie Mauresmo", "FRA", 3, "all"],
    ["Na Li", "CHN", 5, "base"],
    ["Shahar Peer", "ISR", 14, "base"],
    ["Anna-Lena Grönefeld", "GER", 17, "all"],
    ["Julia Görges", "GER", 15, "serve"],
    ["Sabine Lisicki", "GER", 12, "serve", { SRV: 4 }],
    ["Tatiana Golovin", "FRA", 13, "base"],
    ["Alona Bondarenko", "UKR", 19, "base"],
    ["Kateryna Bondarenko", "UKR", 24, "base"],
  ],
  "2010s": [
    ["Serena Williams", "USA", 1, "serve", { SRV: 8, FH: 6, MEN: 6, STA: 2 }],
    ["Victoria Azarenka", "BLR", 1, "base", { BH: 4, FH: 3, MEN: 3 }],
    ["Simona Halep", "ROU", 1, "return", { RET: 5, MOV: 4, STA: 3 }],
    ["Angelique Kerber", "GER", 2, "return", { RET: 4, MOV: 3, BH: 2 }],
    ["Garbiñe Muguruza", "ESP", 2, "base", { FH: 4, SRV: 2 }],
    ["Naomi Osaka", "JPN", 1, "serve", { SRV: 6, FH: 4, MEN: 3 }],
    ["Ashleigh Barty", "AUS", 1, "all", { TCH: 4, BH: 3, NET: 2 }],
    ["Petra Kvitová", "CZE", 2, "serve", { FH: 5, SRV: 3 }],
    ["Maria Sharapova", "RUS", 2, "serve", { SRV: 5, FH: 4, MEN: 3 }],
    ["Li Na", "CHN", 2, "base", { FH: 4, MEN: 2 }],
    ["Caroline Wozniacki", "DEN", 2, "return", { RET: 4, STA: 3 }],
    ["Agnieszka Radwańska", "POL", 3, "all", { TCH: 4, RET: 3 }],
    ["Elina Svitolina", "UKR", 3, "base", { STA: 3, MOV: 2 }],
    ["Karolína Plíšková", "CZE", 3, "serve", { SRV: 5 }],
    ["Sloane Stephens", "USA", 4, "base", { MOV: 3 }],
    ["Madison Keys", "USA", 7, "serve", { SRV: 3, FH: 3 }],
    ["Venus Williams", "USA", 5, "serve", { SRV: 4 }],
    ["CoCo Vandeweghe", "USA", 9, "serve"],
    ["Sofia Kenin", "USA", 4, "base"],
    ["Johanna Konta", "GBR", 6, "base"],
    ["Carla Suárez Navarro", "ESP", 6, "base"],
    ["Sara Errani", "ITA", 5, "clay", { STA: 3, RET: 2 }],
    ["Flavia Pennetta", "ITA", 6, "base"],
    ["Roberta Vinci", "ITA", 7, "all"],
    ["Francesca Schiavone", "ITA", 8, "clay"],
    ["Samantha Stosur", "AUS", 5, "serve"],
    ["Julia Görges", "GER", 10, "serve"],
    ["Sabine Lisicki", "GER", 12, "serve", { SRV: 4 }],
    ["Andrea Petkovic", "GER", 9, "base"],
    ["Dominika Cibulková", "SVK", 4, "base"],
    ["Lucie Šafářová", "CZE", 8, "serve"],
    ["Barbora Strýcová", "CZE", 11, "all"],
    ["Kristina Mladenovic", "FRA", 10, "serve"],
    ["Alizé Cornet", "FRA", 11, "base"],
    ["Caroline Garcia", "FRA", 4, "serve", { SRV: 3, FH: 2 }],
    ["Timea Bacsinszky", "SUI", 9, "base"],
    ["Belinda Bencic", "SUI", 6, "all", { TCH: 3 }],
    ["Jelena Ostapenko", "LAT", 5, "base", { FH: 4, MEN: 2 }],
    ["Anastasija Sevastova", "LAT", 11, "base"],
    ["Kiki Bertens", "NED", 6, "clay", { FH: 2 }],
    ["Svetlana Kuznetsova", "RUS", 8, "all"],
    ["Ekaterina Makarova", "RUS", 12, "base"],
    ["Daria Kasatkina", "RUS", 10, "all"],
    ["Aryna Sabalenka", "BLR", 7, "serve", { SRV: 3, FH: 3 }],
    ["Elise Mertens", "BEL", 12, "base"],
    ["Wang Qiang", "CHN", 14, "base"],
    ["Zhang Shuai", "CHN", 18, "serve"],
    ["Hsieh Su-wei", "TPE", 13, "all", { TCH: 3 }],
    ["Ons Jabeur", "TUN", 8, "all", { TCH: 3, NET: 2 }],
    ["Iga Świątek", "POL", 4, "base", { FH: 3, MOV: 2, STA: 2 }],
  ],
  "2020s": [
    ["Iga Świątek", "POL", 1, "base", { FH: 6, MOV: 4, STA: 4, MEN: 4 }],
    ["Aryna Sabalenka", "BLR", 1, "serve", { SRV: 7, FH: 5, MEN: 3 }],
    ["Naomi Osaka", "JPN", 1, "serve", { SRV: 6, FH: 4, MEN: 3 }],
    ["Ashleigh Barty", "AUS", 1, "all", { TCH: 5, BH: 3, NET: 2 }],
    ["Elena Rybakina", "KAZ", 2, "serve", { SRV: 5, FH: 3 }],
    ["Coco Gauff", "USA", 2, "base", { MOV: 4, RET: 3, STA: 2 }],
    ["Jessica Pegula", "USA", 3, "base", { STA: 3, BH: 2 }],
    ["Ons Jabeur", "TUN", 2, "all", { TCH: 4, NET: 3, BH: 2 }],
    ["Caroline Garcia", "FRA", 4, "serve", { SRV: 4, FH: 2 }],
    ["Barbora Krejčíková", "CZE", 3, "all", { TCH: 3 }],
    ["Markéta Vondroušová", "CZE", 6, "all"],
    ["Karolína Muchová", "CZE", 5, "all", { TCH: 3, MOV: 2 }],
    ["Petra Kvitová", "CZE", 5, "serve", { FH: 4 }],
    ["Karolína Plíšková", "CZE", 4, "serve", { SRV: 4 }],
    ["Simona Halep", "ROU", 3, "return", { RET: 4, MOV: 3 }],
    ["Elina Svitolina", "UKR", 4, "base", { STA: 3 }],
    ["Marta Kostyuk", "UKR", 8, "base"],
    ["Dayana Yastremska", "UKR", 14, "base"],
    ["Belinda Bencic", "SUI", 6, "all", { TCH: 2 }],
    ["Jil Teichmann", "SUI", 18, "clay"],
    ["Beatriz Haddad Maia", "BRA", 10, "clay"],
    ["Madison Keys", "USA", 7, "serve", { SRV: 3, FH: 3 }],
    ["Sloane Stephens", "USA", 9, "base"],
    ["Emma Navarro", "USA", 8, "base"],
    ["Danielle Collins", "USA", 7, "base", { FH: 2, MEN: 2 }],
    ["Paula Badosa", "ESP", 4, "base", { FH: 2 }],
    ["Jasmine Paolini", "ITA", 5, "all", { MOV: 3, STA: 2 }],
    ["Jannik is not here", "ITA", 40, "base"],
  ],
};

// The last placeholder is replaced below. Build exactly 50 named players per era.
const EXTRA = {
  "2020s": [
    ["Qinwen Zheng", "CHN", 5, "base", { FH: 3, SRV: 2 }],
    ["Mirra Andreeva", "RUS", 6, "base", { TCH: 2 }],
    ["Diana Shnaider", "RUS", 12, "base"],
    ["Liudmila Samsonova", "RUS", 9, "serve", { SRV: 3 }],
    ["Veronika Kudermetova", "RUS", 11, "base"],
    ["Ekaterina Alexandrova", "RUS", 13, "serve"],
    ["Daria Kasatkina", "RUS", 10, "all", { TCH: 2 }],
    ["Anastasia Pavlyuchenkova", "RUS", 11, "base"],
    ["Elise Mertens", "BEL", 12, "base"],
    ["Leylah Fernandez", "CAN", 9, "base", { RET: 2 }],
    ["Bianca Andreescu", "CAN", 4, "base", { FH: 2, MEN: 2 }],
    ["Linda Nosková", "CZE", 15, "serve"],
    ["Marie Bouzková", "CZE", 16, "base"],
    ["Kateřina Siniaková", "CZE", 17, "all"],
    ["Magda Linette", "POL", 14, "base"],
    ["Magdalena Fręch", "POL", 19, "base"],
    ["Sorana Cîrstea", "ROU", 15, "base"],
    ["Irina-Camelia Begu", "ROU", 18, "clay"],
    ["Mayar Sherif", "EGY", 22, "clay"],
    ["Ajla Tomljanović", "AUS", 20, "base"],
    ["Daria Saville", "AUS", 21, "base"],
    ["Kimberly Birrell", "AUS", 28, "base"],
    ["Anna Kalinskaya", "RUS", 14, "base"],
  ],
};

function applyStat(p, key) {
  for (const court of ["Hard", "Clay", "Grass"]) {
    if (key === "SRV" || key === "NET") {
      p.surface[court][key] = clamp(p.base[key] + SURFACE[key][court]);
      continue;
    }
    const touch = key === "FH" || key === "MOV" ? p.profile[court] : Math.round(p.profile[court] / 2);
    p.surface[court][key] = clamp(p.base[key] + touch);
  }
}

function setHard(p, key, hard) {
  if (key === "SRV" || key === "NET") p.base[key] = hard;
  else {
    const touch = key === "FH" || key === "MOV" ? p.profile.Hard : Math.round(p.profile.Hard / 2);
    p.base[key] = hard - touch;
  }
  applyStat(p, key);
}

function refreshOvr(p) {
  for (const court of ["Hard", "Clay", "Grass"]) {
    p.ovr[court] = Math.round((ATTRS.reduce((sum, key) => sum + p.surface[court][key], 0) / ATTRS.length) * 10) / 10;
  }
  p.all_court = Math.round(((p.ovr.Hard + p.ovr.Clay + p.ovr.Grass) / 3) * 10) / 10;
}

// Maps the built card onto the ATP rating curve. Anchors are monotonic, so a
// higher raw number never comes out lower.
const CURVE = [[60, 64], [66, 66], [72, 70], [76, 73], [78, 77], [80, 81], [82, 85], [84, 90], [86, 93], [91, 98], [99, 99]];

function stretch(v) {
  if (v <= CURVE[0][0]) return CURVE[0][1];
  for (let i = 1; i < CURVE.length; i++) {
    const [x0, y0] = CURVE[i - 1];
    const [x1, y1] = CURVE[i];
    if (v <= x1) return Math.max(40, Math.min(99, Math.round(y0 + (y1 - y0) * (v - x0) / (x1 - x0))));
  }
  return 99;
}

function stretchAll(players) {
  for (const p of players) {
    for (const key of ATTRS) p.base[key] = stretch(p.base[key]);
    for (const court of ["Hard", "Clay", "Grass"]) {
      for (const key of ATTRS) p.surface[court][key] = stretch(p.surface[court][key]);
    }
  }
}

// 99s are one signature stat, not a No. 1's whole card. Hard-court target;
// serve and net then take the shared grass-up / clay-down shift.
const SIGNATURES = [
  ["Serena Williams", "2000s", "SRV", 99],
  ["Serena Williams", "2010s", "SRV", 99],
  ["Steffi Graf", "1980s", "FH", 99],
  ["Steffi Graf", "1990s", "FH", 99],
  ["Justine Henin", "2000s", "BH", 99],
  ["Martina Hingis", "1990s", "TCH", 99],
  ["Martina Navratilova", "1980s", "NET", 96],
  ["Aryna Sabalenka", "2020s", "SRV", 96],
  ["Aryna Sabalenka", "2020s", "FH", 96],
  ["Naomi Osaka", "2010s", "SRV", 95],
  ["Naomi Osaka", "2010s", "FH", 94],
  ["Naomi Osaka", "2020s", "SRV", 95],
  ["Naomi Osaka", "2020s", "FH", 94],
];

function polish(players) {
  stretchAll(players);
  const pinned = new Set(SIGNATURES.map(([name, era, key]) => `${era}::${name}::${key}`));
  for (const p of players) {
    for (const key of ATTRS) {
      if (pinned.has(`${p.era}::${p.name}::${key}`)) continue;
      if (p.base[key] > 97) p.base[key] = 97;
      for (const court of ["Hard", "Clay", "Grass"]) {
        if (p.surface[court][key] > 97) p.surface[court][key] = 97;
      }
    }
  }
  for (const [name, era, key, hard] of SIGNATURES) {
    const p = players.find((row) => row.name === name && row.era === era);
    if (p) setHard(p, key, hard);
  }
  for (const p of players) {
    if (p.name !== "Naomi Osaka") continue;
    for (const key of ATTRS) {
      if (key === "SRV" || key === "FH") continue;
      const touch = key === "MOV" ? p.profile.Hard : (key === "NET" ? 0 : Math.round(p.profile.Hard / 2));
      if (p.base[key] + touch > 90) setHard(p, key, 90);
    }
  }
  for (const p of players) refreshOvr(p);
}

const out = [];
for (const [era, rows] of Object.entries(ERAS)) {
  const list = rows.filter((row) => row[0] !== "Jannik is not here" && row[0] !== "Na Li" && row[0] !== "Amélie Mauresmo");
  const extra = EXTRA[era] || [];
  const all = list.concat(extra);
  if (all.length !== 50) {
    console.error(era, all.length);
    process.exitCode = 1;
  }
  for (const row of all) out.push(player(era, row));
}
if (process.exitCode) process.exit(process.exitCode);
polish(out);
writeFileSync(new URL("../data/wta-players.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
console.log("wrote", out.length);
