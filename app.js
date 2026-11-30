// Paste your Cloudflare Worker URL here once it is deployed (see README).
// The browser can't call the Jagex hiscores directly because of CORS,
// so the Worker fetches it for us.
// "const" makes a variable that can't be reassigned later.
const PROXY_URL = "https://odd-hall-c67a.connor-e3a.workers.dev";

// The order skills appear in-game: 3 columns, read left to right, top to bottom.
// This is an array (a list in square brackets). Its position number, or index,
// is used later to work out each tile's row and column.
const SKILL_LAYOUT = [
  "Attack", "Hitpoints", "Mining",
  "Strength", "Agility", "Smithing",
  "Defence", "Herblore", "Fishing",
  "Ranged", "Thieving", "Cooking",
  "Prayer", "Crafting", "Firemaking",
  "Magic", "Fletching", "Woodcutting",
  "Runecraft", "Slayer", "Farming",
  "Construction", "Hunter", "Sailing",
];

// In the hiscores "activities" list, everything from this entry onward is a boss.
const FIRST_BOSS = "Abyssal Sire";
// The name the hiscores use for your total collection log count.
const COLLECTION_LOG = "Collections Logged";

// Grab the page elements we'll use over and over, once, up front.
// getElementById finds the one element with that id="..." in index.html.
const form = document.getElementById("search-form");
const nameInput = document.getElementById("player-name");
const statusText = document.getElementById("status");
const results = document.getElementById("results");
const grid = document.getElementById("skill-grid");
// querySelectorAll uses a CSS selector and returns every match: here, all six tab buttons.
const tabs = document.querySelectorAll(".tabs button");

// "let" makes a variable that can change. This holds the most recent player's data.
let currentData = null;

// Runs when the form is submitted (clicking "Look up" or pressing Enter in the box).
// "async" lets us use "await" inside, to pause until the hiscores answer.
form.addEventListener("submit", async (event) => {
  // By default a form submit reloads the page. This stops that.
  event.preventDefault();
  // .trim() removes spaces from the start and end of what was typed.
  const name = nameInput.value.trim();
  // If the box is empty, stop here and do nothing.
  if (!name) return;

  // Show a loading message. The backticks `...` let us drop ${variables} into text.
  statusText.textContent = `Looking up ${name}...`;
  // try/catch: run the code in "try", and if anything throws an error, jump to "catch".
  try {
    // Wait for the hiscores data to come back.
    const data = await fetchHiscores(name);
    // Clear the loading message and draw the results.
    statusText.textContent = "";
    showPlayer(name, data);
  } catch (error) {
    // Something went wrong (bad name, network trouble), so show the error message.
    statusText.textContent = error.message;
  }
});

// The ?. skips this if the demo button is removed or commented out in index.html.
// Without it, the error would stop the rest of this file and the tabs would never work.
document.getElementById("demo-button")?.addEventListener("click", () => {
  statusText.textContent = "Showing made-up demo data.";
  showPlayer("Demo Player", makeDemoData());
});

// Give every tab button a click handler. Each button's data-view="..." attribute
// (read here as tab.dataset.view) says which view it switches to.
tabs.forEach((tab) => {
  tab.addEventListener("click", () => switchView(tab.dataset.view));
});

// Ask our Worker for one player's hiscores and return the data as a JavaScript object.
async function fetchHiscores(name) {
  // encodeURIComponent makes the name safe to put in a URL (a space becomes %20).
  const response = await fetch(`${PROXY_URL}/?player=${encodeURIComponent(name)}`);
  // 404 means "not found": the name isn't on the hiscores.
  if (response.status === 404) {
    // "throw" raises an error, which lands in the catch block of the submit handler.
    throw new Error(`No hiscores found for "${name}".`);
  }
  // response.ok is true for any success status (200-299). Anything else is a problem.
  if (!response.ok) {
    throw new Error(`The hiscores didn't respond (status ${response.status}). Try again in a moment.`);
  }
  // Turn the JSON text into an object with .skills and .activities lists.
  return response.json();
}

// Fill in the whole results area for one player.
function showPlayer(name, data) {
  currentData = data;
  // Un-hide the <main id="results"> section.
  results.hidden = false;
  document.getElementById("player-title").textContent = name;

  // .find() returns the first item in a list that matches the test, here the "Overall" row.
  const overall = data.skills.find((s) => s.name === "Overall");
  // "condition ? A : B" is a short if/else: use A if overall exists, otherwise B (empty text).
  document.getElementById("overall").textContent = overall
    ? `Total level ${formatNumber(overall.level)} · ${formatNumber(overall.xp)} XP · Rank ${formatRank(overall.rank)}`
    : "";

  // Build each part of the page, then start on the Levels tab.
  buildSkillGrid(data.skills);
  buildScoreLists(data.activities);
  switchView("level");
}

// Create the 24 skill tiles and start the color wave.
function buildSkillGrid(skills) {
  // Reset from any previous lookup: remove the "revealed" class and empty the grid.
  grid.classList.remove("revealed");
  grid.innerHTML = "";

  // Go through the skills in in-game order. "index" counts up from 0.
  SKILL_LAYOUT.forEach((skillName, index) => {
    // Find this skill in the hiscores data. If it's missing, skip it ("return" moves to the next one).
    const skill = skills.find((s) => s.name === skillName);
    if (!skill) return;

    // Work out the tile's grid position. With 3 columns, index 7 is row 2, column 1 (counting from 0).
    const row = Math.floor(index / 3);
    const col = index % 3;
    // Unranked skills come back as -1, so treat anything lower than 1 as level 1.
    const level = Math.max(skill.level, 1);

    // Make a new <div class="tile"> in memory. It isn't on the page yet.
    const tile = document.createElement("div");
    tile.className = "tile";
    // Hovering the tile shows the skill name as a tooltip.
    tile.title = skillName;
    // dataset.x sets a data-x="..." attribute. The CSS reads data-band to pick the color:
    // levels 1-9 are band 0, 10-19 are band 1, and so on. 99 gets the special "max" band.
    tile.dataset.band = level >= 99 ? "max" : Math.floor(level / 10);
    // Store the numbers on the tile so switchView can show them later.
    tile.dataset.level = level;
    tile.dataset.rank = skill.rank;
    tile.dataset.xp = Math.max(skill.xp, 0);
    // Tiles on the same diagonal share a delay, which makes the wave.
    // This sets the CSS variable --delay on just this tile, for styles.css to use.
    tile.style.setProperty("--delay", `calc(var(--wave-step) * ${row + col})`);

    // Fill the tile with its HTML: a small icon, a big icon (shown only for 99s) and the number.
    tile.innerHTML = `
      <div class="tile-inner">
        <img class="icon" src="${iconUrl(skillName)}" alt="">
        <img class="big-icon" src="${iconUrl(skillName)}" alt="${skillName} 99">
        <span class="value"></span>
      </div>`;
    // Now add the finished tile to the grid on the page.
    grid.appendChild(tile);
  });

  // Wait one frame so the browser draws the grey tiles first, then start the wave.
  // Adding "revealed" turns on the colors and animations in styles.css.
  requestAnimationFrame(() => {
    requestAnimationFrame(() => grid.classList.add("revealed"));
  });
}

// Split the hiscores "activities" into bosses and everything else, and fill those tabs.
function buildScoreLists(activities) {
  // findIndex gives the position of the first boss, or -1 if it isn't there.
  const bossStart = activities.findIndex((a) => a.name === FIRST_BOSS);
  // .slice(start) copies the list from that position to the end: all the bosses.
  const bosses = bossStart >= 0 ? activities.slice(bossStart) : [];
  // .slice(0, start) copies everything before the bosses. .filter() then drops the
  // collection log entry, since it has its own tab.
  const others = (bossStart >= 0 ? activities.slice(0, bossStart) : activities)
    .filter((a) => a.name !== COLLECTION_LOG);

  // Fill the Bosses and Clues & Minigames lists, with a message to show if a list is empty.
  fillList("boss-list", bosses, "No boss kills on the hiscores yet.");
  fillList("activity-list", others, "No clues or minigames on the hiscores yet.");

  // Find the collection log entry and show its count and rank, or a "not ranked" message.
  const log = activities.find((a) => a.name === COLLECTION_LOG);
  document.getElementById("collection-summary").innerHTML = log && log.score > 0
    ? `<strong>${formatNumber(log.score)}</strong> items logged<br><span class="rank">Rank ${formatRank(log.rank)}</span>`
    : "Not ranked for collection log yet.";
}

// Put one <li> row per entry into the list with the given id.
function fillList(listId, entries, emptyMessage) {
  const list = document.getElementById(listId);
  // Clear out rows from a previous lookup.
  list.innerHTML = "";

  // The hiscores use -1 when a player isn't ranked for something.
  const ranked = entries.filter((e) => e.score > 0);
  // Nothing ranked? Show the empty message as a single row and stop.
  if (ranked.length === 0) {
    list.innerHTML = `<li>${emptyMessage}</li>`;
    return;
  }

  // Make a row for each entry: the name on the left, the score and rank on the right.
  ranked.forEach((entry) => {
    const item = document.createElement("li");
    item.innerHTML = `
      <span>${entry.name}</span>
      <span>${formatNumber(entry.score)} <span class="rank">#${formatNumber(entry.rank)}</span></span>`;
    list.appendChild(item);
  });
}

// Switch to a tab: highlight its button, show its panel, and update the tile text.
function switchView(view) {
  // Mark only the clicked tab as selected. The CSS highlights aria-selected="true".
  tabs.forEach((tab) => tab.setAttribute("aria-selected", tab.dataset.view === view));

  // Levels, Ranks and XP all use the skill grid. The other tabs each have their own panel.
  const isSkillView = ["level", "rank", "xp"].includes(view);
  // Setting .hidden to true hides an element, and false shows it.
  document.getElementById("skills-panel").hidden = !isSkillView;
  document.getElementById("bosses-panel").hidden = view !== "bosses";
  document.getElementById("activities-panel").hidden = view !== "activities";
  document.getElementById("collection-panel").hidden = view !== "collection";

  // For the non-skill tabs, there's nothing more to do.
  if (!isSkillView) return;

  // Only the text changes. The tile classes stay, so colors and effects carry over.
  // data-view on the grid lets the CSS show the big 99 icon only in the Levels view.
  grid.dataset.view = view;
  // For each tile, put the matching stored number into its .value span.
  grid.querySelectorAll(".tile").forEach((tile) => {
    const value = tile.querySelector(".value");
    if (view === "level") value.textContent = tile.dataset.level;
    if (view === "rank") value.textContent = formatRank(Number(tile.dataset.rank));
    if (view === "xp") value.textContent = formatNumber(Number(tile.dataset.xp));
  });
}

// Build the image address for a skill's icon, like ".../Attack_icon.png".
function iconUrl(skillName) {
  // Skill icons from the OSRS Wiki. Swap these for your own images any time.
  return `https://oldschool.runescape.wiki/images/${skillName}_icon.png`;
}

// Add thousands separators: 13034431 becomes "13,034,431".
function formatNumber(n) {
  return Number(n).toLocaleString();
}

// Show a rank with commas, or a dash when the player is unranked (-1).
function formatRank(rank) {
  return rank > 0 ? formatNumber(rank) : "—";
}

// The real OSRS XP table: the total XP needed to reach a level.
// xpForLevel(2) is 83 and xpForLevel(99) is 13,034,431.
function xpForLevel(level) {
  let points = 0;
  // Add up the XP for each level step below the target level. This is the game's own formula.
  for (let n = 1; n < level; n++) {
    points += Math.floor(n + 300 * Math.pow(2, n / 7));
  }
  return Math.floor(points / 4);
}

// Random stats in the same shape as the real hiscores JSON, for testing the effects.
function makeDemoData() {
  // .map() turns each skill name into a skill object, like { name, level, xp, rank }.
  const skills = SKILL_LAYOUT.map((name) => {
    // About 1 in 5 skills is 99. The rest get a random level from 1 to 98.
    const level = Math.random() < 0.2 ? 99 : 1 + Math.floor(Math.random() * 98);
    // Pick an XP amount that really belongs to this level.
    const nextLevelXp = level < 99 ? xpForLevel(level + 1) : xpForLevel(99) + 2000000;
    const xp = xpForLevel(level) + Math.floor(Math.random() * (nextLevelXp - xpForLevel(level)));
    return { name, level, xp, rank: 1 + Math.floor(Math.random() * 500000) };
  });
  // .reduce() adds everything up into one number: total level, then total XP.
  const total = skills.reduce((sum, s) => sum + s.level, 0);
  const totalXp = skills.reduce((sum, s) => sum + s.xp, 0);
  // .unshift() puts the "Overall" row at the front of the list, like the real data.
  skills.unshift({ name: "Overall", level: total, xp: totalXp, rank: 123456 });

  // A few made-up clue, collection log and boss entries.
  const activities = [
    { name: "Clue Scrolls (all)", score: 312, rank: 40211 },
    { name: "Clue Scrolls (elite)", score: 58, rank: 22130 },
    { name: COLLECTION_LOG, score: 642, rank: 51234 },
    { name: FIRST_BOSS, score: 120, rank: 30552 },
    { name: "Vorkath", score: 1450, rank: 8210 },
    { name: "Zulrah", score: 900, rank: 25001 },
  ];
  return { skills, activities };
}
