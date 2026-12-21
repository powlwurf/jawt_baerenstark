// --- Globals ---
let players = [];
let currentTeams = [];
let currentMatches = [];
let showStandings = false;
let pendingRound = null;
let isTournamentStarted = false;
let roundNumber = 0;

// --- Player Registration ---
function addPlayer() {
  const div = document.createElement("div");
  div.className = "player-row";
  div.innerHTML = `
    <input placeholder="Name" />
    <select>
      <option value="M">Mann</option>
      <option value="F">Frau</option>
    </select>
  `;
  document.getElementById("playerList").appendChild(div);
}

function updateRoundIndicator() {
  const container = document.getElementById("roundIndicatorContainer");
  const numSpan = document.getElementById("roundNumber");
  if (container && numSpan) {
    if (isTournamentStarted && roundNumber > 0) {
      numSpan.textContent = roundNumber;
      container.style.display = "block";
    } else {
      container.style.display = "none";
    }
  }
}

function startTournament() {
  const rows = document.querySelectorAll(".player-row");
  players = [];
  rows.forEach(row => {
    const name = row.children[0].value.trim();
    const gender = row.children[1].value;
    if (name) players.push({
      name,
      gender,
      stars: 0,
      pointDiff: 0,
      gamesPlayed: 0,
      lastTeammates: [],
      lastField: null,
      pastTeammates: {},
      pastOpponents: {},
      pastFields: {},
      active: true
    });
  });

  if (players.length < 10 || players.length > 36) {
    alert("Bitte zwischen 10 und 36 Spieler registrieren.");
    return;
  }

  // Switch to tournament view
  isTournamentStarted = true;
  roundNumber = 0;
  document.getElementById("playerRegistration").style.display = "none";
  document.getElementById("tournamentControls").style.display = "flex";
  document.getElementById("pageTitle").textContent = "Volleyball-Turnier";

  currentTeams = [];
  currentMatches = [];
  renderStandings();
  document.getElementById("standings").style.display = "none";

  renderTeams();
  renderMatches();
  updateRoundIndicator();
  saveTournamentState();
}

// --- Team Building ---
function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const DEFAULT_DECAY_FACTOR = 0.65;

function getEncounterEffectiveCount(historyEntry, currentRound = roundNumber, decayFactor = DEFAULT_DECAY_FACTOR) {
  if (!historyEntry) return 0;
  if (typeof historyEntry === "number") {
    return historyEntry;
  }
  if (Array.isArray(historyEntry)) {
    if (historyEntry.length === 0) return 0;
    if (typeof historyEntry[0] === "number") {
      let sum = 0;
      for (const r of historyEntry) {
        const elapsed = currentRound && currentRound > r ? currentRound - r : 1;
        sum += Math.pow(decayFactor, Math.max(0, elapsed - 1));
      }
      return sum;
    }
    return historyEntry.length;
  }
  if (typeof historyEntry === "object") {
    if (Array.isArray(historyEntry.rounds) && historyEntry.rounds.length > 0) {
      let sum = 0;
      for (const r of historyEntry.rounds) {
        const elapsed = currentRound && currentRound > r ? currentRound - r : 1;
        sum += Math.pow(decayFactor, Math.max(0, elapsed - 1));
      }
      return sum;
    }
    if (historyEntry.lastRound !== undefined && historyEntry.count !== undefined) {
      const elapsed = currentRound && currentRound > historyEntry.lastRound ? currentRound - historyEntry.lastRound : 1;
      const recentWeight = Math.pow(decayFactor, Math.max(0, elapsed - 1));
      return recentWeight + Math.max(0, (Number(historyEntry.count) || 1) - 1) * Math.pow(decayFactor, elapsed);
    }
    if (historyEntry.count !== undefined) {
      return Number(historyEntry.count) || 0;
    }
  }
  return 0;
}

function getTeammatePenalty(p1, p2, currentRound = roundNumber, decayFactor = DEFAULT_DECAY_FACTOR) {
  if (!p1 || !p2 || p1.name === p2.name) return 0;
  const name2 = p2.name;
  let eff1 = 0;
  const h1 = p1.pastTeammates || p1.teammatesHistory || p1.teammateHistory;
  if (h1) {
    if (Array.isArray(h1)) {
      eff1 = h1.filter(n => n === name2).length;
    } else if (typeof h1 === "object" && h1[name2]) {
      eff1 = getEncounterEffectiveCount(h1[name2], currentRound, decayFactor);
    }
  } else if (Array.isArray(p1.lastTeammates) && p1.lastTeammates.includes(name2)) {
    eff1 = 1;
  }

  let eff2 = 0;
  const h2 = p2.pastTeammates || p2.teammatesHistory || p2.teammateHistory;
  if (h2) {
    if (Array.isArray(h2)) {
      eff2 = h2.filter(n => n === p1.name).length;
    } else if (typeof h2 === "object" && h2[p1.name]) {
      eff2 = getEncounterEffectiveCount(h2[p1.name], currentRound, decayFactor);
    }
  } else if (Array.isArray(p2.lastTeammates) && p2.lastTeammates.includes(p1.name)) {
    eff2 = 1;
  }

  const effectiveCount = Math.max(eff1, eff2);
  if (effectiveCount <= 0) return 0;
  return effectiveCount * 10000 + effectiveCount * effectiveCount * 5000;
}

function getOpponentPenalty(p1, p2, currentRound = roundNumber, decayFactor = DEFAULT_DECAY_FACTOR) {
  if (!p1 || !p2 || p1.name === p2.name) return 0;
  const name2 = p2.name;
  let eff1 = 0;
  const h1 = p1.pastOpponents || p1.opponentsHistory || p1.opponentHistory;
  if (h1) {
    if (Array.isArray(h1)) {
      eff1 = h1.filter(n => n === name2).length;
    } else if (typeof h1 === "object" && h1[name2]) {
      eff1 = getEncounterEffectiveCount(h1[name2], currentRound, decayFactor);
    }
  }

  let eff2 = 0;
  const h2 = p2.pastOpponents || p2.opponentsHistory || p2.opponentHistory;
  if (h2) {
    if (Array.isArray(h2)) {
      eff2 = h2.filter(n => n === p1.name).length;
    } else if (typeof h2 === "object" && h2[p1.name]) {
      eff2 = getEncounterEffectiveCount(h2[p1.name], currentRound, decayFactor);
    }
  }

  const effectiveCount = Math.max(eff1, eff2);
  if (effectiveCount <= 0) return 0;
  return effectiveCount * 4000 + effectiveCount * effectiveCount * 2000;
}

function getFieldCount(player, fieldNumber) {
  if (!player || !fieldNumber) return 0;
  const history = player.pastFields || player.fieldHistory;
  if (!history) {
    if (player.lastField === fieldNumber) return 1;
    return 0;
  }
  if (Array.isArray(history)) {
    return history.filter(f => f === fieldNumber).length;
  }
  if (typeof history === "object") {
    const entry = history[fieldNumber];
    if (typeof entry === "number") return entry;
    if (entry && typeof entry === "object") {
      return entry.count || (Array.isArray(entry.rounds) ? entry.rounds.length : 0);
    }
  }
  if (player.lastField === fieldNumber) return 1;
  return 0;
}

function getFieldPenalty(player, fieldNumber, currentRound = roundNumber, decayFactor = DEFAULT_DECAY_FACTOR) {
  if (!player || !fieldNumber) return 0;
  const history = player.pastFields || player.fieldHistory;
  let effectiveCount = 0;

  if (history) {
    if (Array.isArray(history)) {
      effectiveCount = history.filter(f => f === fieldNumber).length;
    } else if (typeof history === "object" && history[fieldNumber]) {
      effectiveCount = getEncounterEffectiveCount(history[fieldNumber], currentRound, decayFactor);
    }
  } else if (player.lastField === fieldNumber) {
    effectiveCount = 1;
  }

  if (effectiveCount <= 0) return 0;
  return effectiveCount * 50 + effectiveCount * effectiveCount * 25;
}

function getTeammateCount(p1, p2) {
  if (!p1 || !p2 || p1.name === p2.name) return 0;
  let count1 = 0;
  const h1 = p1.pastTeammates || p1.teammatesHistory || p1.teammateHistory;
  if (h1) {
    if (Array.isArray(h1)) {
      count1 = h1.filter(n => n === p2.name).length;
    } else if (typeof h1 === "object" && h1[p2.name]) {
      const entry = h1[p2.name];
      if (typeof entry === "number") count1 = entry;
      else if (typeof entry === "object") count1 = entry.count || (Array.isArray(entry.rounds) ? entry.rounds.length : 0);
    }
  } else if (Array.isArray(p1.lastTeammates) && p1.lastTeammates.includes(p2.name)) {
    count1 = 1;
  }

  let count2 = 0;
  const h2 = p2.pastTeammates || p2.teammatesHistory || p2.teammateHistory;
  if (h2) {
    if (Array.isArray(h2)) {
      count2 = h2.filter(n => n === p1.name).length;
    } else if (typeof h2 === "object" && h2[p1.name]) {
      const entry = h2[p1.name];
      if (typeof entry === "number") count2 = entry;
      else if (typeof entry === "object") count2 = entry.count || (Array.isArray(entry.rounds) ? entry.rounds.length : 0);
    }
  } else if (Array.isArray(p2.lastTeammates) && p2.lastTeammates.includes(p1.name)) {
    count2 = 1;
  }

  return Math.max(count1, count2);
}

function getOpponentCount(p1, p2) {
  if (!p1 || !p2 || p1.name === p2.name) return 0;
  let count1 = 0;
  const h1 = p1.pastOpponents || p1.opponentsHistory || p1.opponentHistory;
  if (h1) {
    if (Array.isArray(h1)) {
      count1 = h1.filter(n => n === p2.name).length;
    } else if (typeof h1 === "object" && h1[p2.name]) {
      const entry = h1[p2.name];
      if (typeof entry === "number") count1 = entry;
      else if (typeof entry === "object") count1 = entry.count || (Array.isArray(entry.rounds) ? entry.rounds.length : 0);
    }
  }

  let count2 = 0;
  const h2 = p2.pastOpponents || p2.opponentsHistory || p2.opponentHistory;
  if (h2) {
    if (Array.isArray(h2)) {
      count2 = h2.filter(n => n === p1.name).length;
    } else if (typeof h2 === "object" && h2[p1.name]) {
      const entry = h2[p1.name];
      if (typeof entry === "number") count2 = entry;
      else if (typeof entry === "object") count2 = entry.count || (Array.isArray(entry.rounds) ? entry.rounds.length : 0);
    }
  }

  return Math.max(count1, count2);
}

function calculateAssignmentCost(teams, options = {}) {
  let decayFactor = DEFAULT_DECAY_FACTOR;
  let currentRound = roundNumber;
  if (typeof options === "number") {
    decayFactor = options;
  } else if (options && typeof options === "object") {
    if (options.decayFactor !== undefined) decayFactor = Number(options.decayFactor);
    if (options.currentRound !== undefined) currentRound = Number(options.currentRound);
  }

  let cost = 0;

  // 1. Teammates: pairs within the same team
  for (let t = 0; t < teams.length; t++) {
    const list = teams[t].players;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        cost += getTeammatePenalty(list[i], list[j], currentRound, decayFactor);
      }
    }
  }

  // 2. Opponents: pairs across opposing teams in the same match (0 vs 1, 2 vs 3, ...)
  // 3. Field diversity: penalize repeatedly placing players on the same field
  for (let m = 0; m + 1 < teams.length; m += 2) {
    const fieldNumber = (m / 2) + 1;
    const teamA = teams[m].players;
    const teamB = teams[m + 1].players;

    for (let i = 0; i < teamA.length; i++) {
      cost += getFieldPenalty(teamA[i], fieldNumber, currentRound, decayFactor);
      for (let j = 0; j < teamB.length; j++) {
        cost += getOpponentPenalty(teamA[i], teamB[j], currentRound, decayFactor);
      }
    }

    for (let i = 0; i < teamB.length; i++) {
      cost += getFieldPenalty(teamB[i], fieldNumber, currentRound, decayFactor);
    }
  }

  return cost;
}

function buildTeamsFromPlayers(playerList, teamCount = 6, options = {}) {
  const teams = Array.from({ length: teamCount }, (_, i) => ({
    id: i + 1,
    players: []
  }));

  if (!playerList || playerList.length === 0) {
    return teams;
  }

  // Filter only active players (default active if not specified)
  const activePlayers = playerList.filter(p => p.active !== false);
  if (activePlayers.length === 0) {
    return teams;
  }

  let decayFactor = DEFAULT_DECAY_FACTOR;
  let currentRound = roundNumber;
  if (typeof options === "number") {
    decayFactor = options;
  } else if (options && typeof options === "object") {
    if (options.decayFactor !== undefined) decayFactor = Number(options.decayFactor);
    if (options.currentRound !== undefined) currentRound = Number(options.currentRound);
  }

  const costOpts = { decayFactor, currentRound };

  const men = activePlayers.filter(p => p.gender === "M");
  const women = activePlayers.filter(p => p.gender === "F");
  const others = activePlayers.filter(p => p.gender !== "M" && p.gender !== "F");

  // Determine balanced slot allocation for each team
  const menSlots = Array(teamCount).fill(0);
  const womenSlots = Array(teamCount).fill(0);
  const otherSlots = Array(teamCount).fill(0);

  let idx = 0;
  for (let i = 0; i < men.length; i++) { menSlots[idx]++; idx = (idx + 1) % teamCount; }
  for (let i = 0; i < women.length; i++) { womenSlots[idx]++; idx = (idx + 1) % teamCount; }
  for (let i = 0; i < others.length; i++) { otherSlots[idx]++; idx = (idx + 1) % teamCount; }

  let globalBestCost = Infinity;
  let globalBestCandidates = [];

  const RESTARTS = 25;
  const ITERS_PER_RESTART = 100;

  for (let restart = 0; restart < RESTARTS; restart++) {
    const shufMen = shuffle(men);
    const shufWomen = shuffle(women);
    const shufOthers = shuffle(others);

    const candidateTeams = Array.from({ length: teamCount }, (_, i) => ({ id: i + 1, players: [] }));
    let mIdx = 0, wIdx = 0, oIdx = 0;
    for (let t = 0; t < teamCount; t++) {
      for (let s = 0; s < menSlots[t]; s++) candidateTeams[t].players.push(shufMen[mIdx++]);
      for (let s = 0; s < womenSlots[t]; s++) candidateTeams[t].players.push(shufWomen[wIdx++]);
      for (let s = 0; s < otherSlots[t]; s++) candidateTeams[t].players.push(shufOthers[oIdx++]);
    }

    let currentCost = calculateAssignmentCost(candidateTeams, costOpts);
    if (currentCost === 0) {
      if (globalBestCost > 0) {
        globalBestCost = 0;
        globalBestCandidates = [candidateTeams];
      } else {
        globalBestCandidates.push(candidateTeams);
      }
      continue;
    }

    // Local Search with neighborhood exploration
    for (let iter = 0; iter < ITERS_PER_RESTART; iter++) {
      let bestMove = null;
      let bestDelta = 0;

      // 1. Check all same-gender swaps across teams
      for (let t1 = 0; t1 < teamCount; t1++) {
        for (let t2 = t1 + 1; t2 < teamCount; t2++) {
          const p1s = candidateTeams[t1].players;
          const p2s = candidateTeams[t2].players;
          for (let i = 0; i < p1s.length; i++) {
            for (let j = 0; j < p2s.length; j++) {
              if (p1s[i].gender === p2s[j].gender) {
                const temp = p1s[i];
                p1s[i] = p2s[j];
                p2s[j] = temp;

                const newCost = calculateAssignmentCost(candidateTeams, costOpts);
                const delta = newCost - currentCost;
                if (delta < bestDelta) {
                  bestDelta = delta;
                  bestMove = { type: "p", t1, t2, i, j };
                }

                p2s[j] = p1s[i];
                p1s[i] = temp;
              }
            }
          }

          // 2. Check whole team swap if equal size
          if (p1s.length === p2s.length) {
            const temp = candidateTeams[t1].players;
            candidateTeams[t1].players = candidateTeams[t2].players;
            candidateTeams[t2].players = temp;

            const newCost = calculateAssignmentCost(candidateTeams, costOpts);
            const delta = newCost - currentCost;
            if (delta < bestDelta) {
              bestDelta = delta;
              bestMove = { type: "t", t1, t2 };
            }

            candidateTeams[t2].players = candidateTeams[t1].players;
            candidateTeams[t1].players = temp;
          }
        }
      }

      // 3. Match swap between fields if both matches have equal total sizes
      for (let m1 = 0; m1 + 1 < teamCount; m1 += 2) {
        for (let m2 = m1 + 2; m2 + 1 < teamCount; m2 += 2) {
          const sizeM1 = candidateTeams[m1].players.length + candidateTeams[m1 + 1].players.length;
          const sizeM2 = candidateTeams[m2].players.length + candidateTeams[m2 + 1].players.length;
          if (sizeM1 === sizeM2) {
            const tA1 = candidateTeams[m1].players;
            const tB1 = candidateTeams[m1 + 1].players;
            candidateTeams[m1].players = candidateTeams[m2].players;
            candidateTeams[m1 + 1].players = candidateTeams[m2 + 1].players;
            candidateTeams[m2].players = tA1;
            candidateTeams[m2 + 1].players = tB1;

            const newCost = calculateAssignmentCost(candidateTeams, costOpts);
            const delta = newCost - currentCost;
            if (delta < bestDelta) {
              bestDelta = delta;
              bestMove = { type: "m", m1, m2 };
            }

            candidateTeams[m2].players = candidateTeams[m1].players;
            candidateTeams[m2 + 1].players = candidateTeams[m1 + 1].players;
            candidateTeams[m1].players = tA1;
            candidateTeams[m1 + 1].players = tB1;
          }
        }
      }

      if (bestMove) {
        if (bestMove.type === "p") {
          const temp = candidateTeams[bestMove.t1].players[bestMove.i];
          candidateTeams[bestMove.t1].players[bestMove.i] = candidateTeams[bestMove.t2].players[bestMove.j];
          candidateTeams[bestMove.t2].players[bestMove.j] = temp;
        } else if (bestMove.type === "t") {
          const temp = candidateTeams[bestMove.t1].players;
          candidateTeams[bestMove.t1].players = candidateTeams[bestMove.t2].players;
          candidateTeams[bestMove.t2].players = temp;
        } else if (bestMove.type === "m") {
          const tA1 = candidateTeams[bestMove.m1].players;
          const tB1 = candidateTeams[bestMove.m1 + 1].players;
          candidateTeams[bestMove.m1].players = candidateTeams[bestMove.m2].players;
          candidateTeams[bestMove.m1 + 1].players = candidateTeams[bestMove.m2 + 1].players;
          candidateTeams[bestMove.m2].players = tA1;
          candidateTeams[bestMove.m2 + 1].players = tB1;
        }
        currentCost += bestDelta;
        if (currentCost === 0) break;
      } else {
        break;
      }
    }

    if (currentCost < globalBestCost) {
      globalBestCost = currentCost;
      globalBestCandidates = [candidateTeams.map(t => ({ id: t.id, players: [...t.players] }))];
    } else if (currentCost === globalBestCost) {
      globalBestCandidates.push(candidateTeams.map(t => ({ id: t.id, players: [...t.players] })));
    }
  }

  const selectedTeams = globalBestCandidates.length > 0
    ? globalBestCandidates[Math.floor(Math.random() * globalBestCandidates.length)]
    : Array.from({ length: teamCount }, (_, i) => ({ id: i + 1, players: [] }));

  // Teams are paired in order (1+2 on field 1, 3+4 on field 2, ...), so the
  // largest teams start on field 1 and the last field has the fewest players.
  selectedTeams.sort((a, b) => b.players.length - a.players.length);
  selectedTeams.forEach((t, i) => { t.id = i + 1; });

  return selectedTeams;
}

// 12 players or less: 1 match (2 teams); 20 players or less: 2 matches (4 teams); otherwise 3 matches (6 teams)
function getTeamCount(activePlayerCount) {
  if (activePlayerCount <= 12) return 2;
  if (activePlayerCount <= 20) return 4;
  return 6;
}

function buildTeams() {
  const activeCount = players.filter(p => p.active !== false).length;
  currentTeams = buildTeamsFromPlayers(players, getTeamCount(activeCount));
}

// --- Start a Round ---
function startRound() {
  document.getElementById("startRoundModal").style.display = "flex";
}

// Called if confirmed
function confirmStartRound() {
  document.getElementById("startRoundModal").style.display = "none";
  roundNumber++;
  buildTeams();

  currentMatches = [];
  for (let i = 0; i + 1 < currentTeams.length; i += 2) {
    currentMatches.push([currentTeams[i], currentTeams[i + 1]]);
  }

  renderTeams();
  renderMatches();
  updateRoundIndicator();
  document.getElementById("saveAllButton").style.display = "inline-block";

  // Hide standings temporarily
  document.getElementById("standings").style.display = "none";
  showStandings = false;
  saveTournamentState();
}

// Called if canceled
function cancelStartRound() {
  document.getElementById("startRoundModal").style.display = "none";
}

// --- Rendering ---
function renderTeams() {
  const teamsDiv = document.getElementById("teams");
  if (!teamsDiv) return;
  teamsDiv.style.display = currentTeams.length > 0 ? "block" : "none";
  const teamsTitle = document.getElementById("teamsTitle");
  if (teamsTitle) teamsTitle.style.display = currentTeams.length > 0 ? "block" : "none";

  teamsDiv.innerHTML =
    currentTeams.map(t => `
      <div class="team">
        <strong>Team ${t.id}</strong><br>
        ${t.players.map((p, i) => `
          <span class="player-num">${i + 1}.</span> <span class="${p.gender === "M" ? 'men' : 'women'}">${p.name}</span>
        `).join("<br>")}
      </div>
    `).join("");
}

function renderMatches() {
  const matchesDiv = document.getElementById("matches");
  if (!matchesDiv) return;
  matchesDiv.style.display = currentMatches.length > 0 ? "block" : "none";
  const matchesTitle = document.getElementById("matchesTitle");
  if (matchesTitle) matchesTitle.style.display = currentMatches.length > 0 ? "block" : "none";

  matchesDiv.innerHTML =
    currentMatches.map((m, i) => `
      <div class="match">
        Feld ${i + 1}: Team ${m[0].id} <input id="a${i}" type="number" min="0" placeholder="0" />
        :
        <input id="b${i}" type="number" min="0" placeholder="0" />
        Team ${m[1].id}
      </div>
    `).join("");
}

function sortStandings(playerList) {
  return [...playerList].sort(
    (a, b) => b.stars - a.stars || b.pointDiff - a.pointDiff
  );
}

function getRankedStandings(playerList) {
  if (!playerList || playerList.length === 0) return [];
  const sorted = sortStandings(playerList);
  const total = sorted.length;

  let currentRank = 1;
  const ranked = [];

  for (let i = 0; i < total; i++) {
    if (i > 0) {
      const prev = sorted[i - 1];
      const curr = sorted[i];
      // If exact same standing (same stars and same pointDiff)
      if (curr.stars === prev.stars && curr.pointDiff === prev.pointDiff) {
        // Shared place (keep currentRank the same)
      } else {
        // Standard competition ranking (e.g. 1, 2, 2, 4...)
        currentRank = i + 1;
      }
    }
    ranked.push({
      ...sorted[i],
      rank: currentRank
    });
  }

  // Count occurrences of each rank to identify ties
  const rankCounts = {};
  ranked.forEach(p => {
    rankCounts[p.rank] = (rankCounts[p.rank] || 0) + 1;
  });

  const topRank = ranked[0].rank;
  const bottomRank = ranked[total - 1].rank;

  return ranked.map(p => ({
    ...p,
    isTied: rankCounts[p.rank] > 1,
    isFirst: p.rank === topRank,
    isLast: p.rank === bottomRank
  }));
}

function renderStandings() {
  const ranked = getRankedStandings(players);

  document.getElementById("standings").innerHTML = `
    <h2>Tabelle</h2>
    <table>
      <thead>
        <tr><th>Rang</th><th>Name</th><th>Sterne</th><th>Diff</th></tr>
      </thead>
      <tbody>
        ${ranked.map(p => `
          <tr style="${p.active === false ? 'opacity: 0.6; font-style: italic;' : ''}">
            <td>#${p.rank}${p.isTied ? ' (Gleichstand)' : ''}</td>
            <td>${p.name}${p.active === false ? ' (inaktiv)' : ''}</td>
            <td>${p.stars}</td>
            <td>${p.pointDiff > 0 ? '+' + p.pointDiff : p.pointDiff}</td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

// --- Save All Matches with confirmation ---
function saveAllMatches() {
  const scores = [];
  for (let i = 0; i < currentMatches.length; i++) {
    const a = Number(document.getElementById(`a${i}`).value);
    const b = Number(document.getElementById(`b${i}`).value);
    if (isNaN(a) || isNaN(b)) {
      alert("Bitte gültige Spielergebnisse für alle Begegnungen eingeben.");
      return;
    }
    scores.push({ a, b });
  }

  // Store pending round
  pendingRound = scores;

  // Show modal
  const detailsDiv = document.getElementById("confirmDetails");
  let html = "";
  currentMatches.forEach((m, i) => {
    html += `
      <strong>Spiel ${i+1}:</strong><br>
      Team ${m[0].id}: ${m[0].players.map(p => p.name).join(", ")} - Punkte: ${scores[i].a}<br>
      Team ${m[1].id}: ${m[1].players.map(p => p.name).join(", ")} - Punkte: ${scores[i].b}<br><br>
    `;
  });
  detailsDiv.innerHTML = html;
  document.getElementById("confirmModal").style.display = "flex";
}

// --- Confirm save all ---
function recordEncounter(historyObj, otherName, roundNum) {
  const current = historyObj[otherName];
  if (typeof current === "number") {
    historyObj[otherName] = {
      count: current + 1,
      lastRound: roundNum,
      rounds: [roundNum]
    };
  } else if (current && typeof current === "object" && !Array.isArray(current)) {
    const rounds = Array.isArray(current.rounds) ? [...current.rounds, roundNum] : [roundNum];
    historyObj[otherName] = {
      count: (current.count || 0) + 1,
      lastRound: roundNum,
      rounds
    };
  } else {
    historyObj[otherName] = {
      count: 1,
      lastRound: roundNum,
      rounds: [roundNum]
    };
  }
}

function applyRoundScores(matches, scores, currentRound = roundNumber) {
  const roundNum = currentRound || 1;
  matches.forEach((m, i) => {
    const { a, b } = scores[i];
    let sA = 0, sB = 0;
    if (a > b) sA = 2;
    else if (b > a) sB = 2;
    else sA = sB = 1;

    const team0 = m[0].players;
    const team1 = m[1].players;

    const fieldNumber = i + 1;

    team0.forEach(p => {
      p.stars += sA;
      p.pointDiff += a - b;
      p.gamesPlayed++;
      p.lastTeammates = team0.map(x => x.name);
      p.lastField = fieldNumber;

      if (!p.pastTeammates || typeof p.pastTeammates !== "object" || Array.isArray(p.pastTeammates)) {
        p.pastTeammates = {};
      }
      if (!p.pastOpponents || typeof p.pastOpponents !== "object" || Array.isArray(p.pastOpponents)) {
        p.pastOpponents = {};
      }
      if (!p.pastFields || typeof p.pastFields !== "object" || Array.isArray(p.pastFields)) {
        p.pastFields = {};
      }

      recordEncounter(p.pastFields, fieldNumber, roundNum);

      team0.forEach(teammate => {
        if (teammate.name !== p.name) {
          recordEncounter(p.pastTeammates, teammate.name, roundNum);
        }
      });

      team1.forEach(opp => {
        recordEncounter(p.pastOpponents, opp.name, roundNum);
      });
    });

    team1.forEach(p => {
      p.stars += sB;
      p.pointDiff += b - a;
      p.gamesPlayed++;
      p.lastTeammates = team1.map(x => x.name);
      p.lastField = fieldNumber;

      if (!p.pastTeammates || typeof p.pastTeammates !== "object" || Array.isArray(p.pastTeammates)) {
        p.pastTeammates = {};
      }
      if (!p.pastOpponents || typeof p.pastOpponents !== "object" || Array.isArray(p.pastOpponents)) {
        p.pastOpponents = {};
      }
      if (!p.pastFields || typeof p.pastFields !== "object" || Array.isArray(p.pastFields)) {
        p.pastFields = {};
      }

      recordEncounter(p.pastFields, fieldNumber, roundNum);

      team1.forEach(teammate => {
        if (teammate.name !== p.name) {
          recordEncounter(p.pastTeammates, teammate.name, roundNum);
        }
      });

      team0.forEach(opp => {
        recordEncounter(p.pastOpponents, opp.name, roundNum);
      });
    });
  });
}

function confirmSaveAll() {
  if (!pendingRound) return;

  applyRoundScores(currentMatches, pendingRound);

  currentMatches.forEach((m, i) => {
    const aInput = document.getElementById(`a${i}`);
    const bInput = document.getElementById(`b${i}`);
    if (aInput) aInput.value = "";
    if (bInput) bInput.value = "";
  });

  renderStandings();

  document.getElementById("confirmModal").style.display = "none";
  pendingRound = null;
  saveTournamentState();
}

// --- Discard modal ---
function discardSaveAll() {
  document.getElementById("confirmModal").style.display = "none";
  pendingRound = null;
}

// --- Toggle standings ---
function toggleStandings() {
  showStandings = !showStandings;
  document.getElementById("standings").style.display =
    showStandings ? "block" : "none";
}

// --- In-Tournament Player Management (Add / Remove) ---
function addNewPlayer(playerList, { name, gender }) {
  if (!name || !name.trim()) {
    throw new Error("Spielername ist erforderlich.");
  }
  const trimmedName = name.trim();
  const existingPlayer = playerList.find(p => p.name.toLowerCase() === trimmedName.toLowerCase());
  if (existingPlayer) {
    if (existingPlayer.active !== false) {
      throw new Error(`Ein Spieler mit dem Namen "${trimmedName}" existiert bereits.`);
    }
    // Reactivate previously removed player while preserving their accumulated stats
    return playerList.map(p => {
      if (p.name.toLowerCase() === trimmedName.toLowerCase()) {
        return {
          ...p,
          active: true,
          gender: gender === "F" ? "F" : (gender === "M" ? "M" : p.gender),
          pastTeammates: p.pastTeammates || {},
          pastOpponents: p.pastOpponents || {},
          pastFields: p.pastFields || {}
        };
      }
      return p;
    });
  }
  const newPlayer = {
    name: trimmedName,
    gender: gender === "F" ? "F" : "M",
    stars: 0,
    pointDiff: 0,
    gamesPlayed: 0,
    lastTeammates: [],
    lastField: null,
    pastTeammates: {},
    pastOpponents: {},
    pastFields: {},
    active: true
  };
  return [...playerList, newPlayer];
}

function editPlayer(playerList, { name, newName, gender }) {
  if (!name || !name.trim()) {
    throw new Error("Spielername ist erforderlich.");
  }
  const trimmedOldName = name.trim();
  const existingPlayer = playerList.find(p => p.name.toLowerCase() === trimmedOldName.toLowerCase());
  if (!existingPlayer) {
    throw new Error(`Spieler "${trimmedOldName}" wurde nicht gefunden.`);
  }

  const trimmedNewName = (newName !== undefined && newName !== null && newName.trim() !== "")
    ? newName.trim()
    : existingPlayer.name;

  if (trimmedNewName.toLowerCase() !== existingPlayer.name.toLowerCase()) {
    const nameConflict = playerList.find(p =>
      p.name.toLowerCase() === trimmedNewName.toLowerCase() &&
      p.name.toLowerCase() !== existingPlayer.name.toLowerCase()
    );
    if (nameConflict) {
      throw new Error(`Ein Spieler mit dem Namen "${trimmedNewName}" existiert bereits.`);
    }
  }

  const validatedGender = gender === "F" ? "F" : (gender === "M" ? "M" : existingPlayer.gender);
  const oldActualName = existingPlayer.name;

  return playerList.map(p => {
    if (p.name.toLowerCase() === trimmedOldName.toLowerCase()) {
      return {
        ...p,
        name: trimmedNewName,
        gender: validatedGender
      };
    }

    let updatedPlayer = p;

    if (p.pastTeammates && typeof p.pastTeammates === "object" && !Array.isArray(p.pastTeammates)) {
      if (oldActualName in p.pastTeammates && oldActualName !== trimmedNewName) {
        const newPastTeammates = { ...p.pastTeammates };
        newPastTeammates[trimmedNewName] = (newPastTeammates[trimmedNewName] || 0) + newPastTeammates[oldActualName];
        delete newPastTeammates[oldActualName];
        updatedPlayer = { ...updatedPlayer, pastTeammates: newPastTeammates };
      }
    } else if (Array.isArray(p.pastTeammates) && p.pastTeammates.includes(oldActualName)) {
      const newPastTeammates = p.pastTeammates.map(n => n === oldActualName ? trimmedNewName : n);
      updatedPlayer = { ...updatedPlayer, pastTeammates: newPastTeammates };
    }

    const oppObj = updatedPlayer.pastOpponents || p.pastOpponents;
    if (oppObj && typeof oppObj === "object" && !Array.isArray(oppObj)) {
      if (oldActualName in oppObj && oldActualName !== trimmedNewName) {
        const newPastOpponents = { ...oppObj };
        newPastOpponents[trimmedNewName] = (newPastOpponents[trimmedNewName] || 0) + newPastOpponents[oldActualName];
        delete newPastOpponents[oldActualName];
        updatedPlayer = { ...updatedPlayer, pastOpponents: newPastOpponents };
      }
    } else if (Array.isArray(oppObj) && oppObj.includes(oldActualName)) {
      const newPastOpponents = oppObj.map(n => n === oldActualName ? trimmedNewName : n);
      updatedPlayer = { ...updatedPlayer, pastOpponents: newPastOpponents };
    }

    if (Array.isArray(p.lastTeammates) && p.lastTeammates.includes(oldActualName)) {
      const newLastTeammates = p.lastTeammates.map(n => n === oldActualName ? trimmedNewName : n);
      updatedPlayer = { ...updatedPlayer, lastTeammates: newLastTeammates };
    }

    return updatedPlayer;
  });
}

function updatePlayerGender(playerList, playerName, newGender) {
  return editPlayer(playerList, { name: playerName, gender: newGender });
}

function updatePlayerName(playerList, oldName, newName) {
  return editPlayer(playerList, { name: oldName, newName });
}

function removePlayer(playerList, playerName) {
  return playerList.map(p => {
    if (p.name === playerName) {
      return { ...p, active: false };
    }
    return p;
  });
}

function openAddPlayerModal() {
  document.getElementById("newPlayerName").value = "";
  document.getElementById("newPlayerGender").value = "M";
  document.getElementById("addPlayerModal").style.display = "flex";
}

function closeAddPlayerModal() {
  document.getElementById("addPlayerModal").style.display = "none";
}

function confirmAddPlayer() {
  const name = document.getElementById("newPlayerName").value.trim();
  const gender = document.getElementById("newPlayerGender").value;

  if (!name) {
    alert("Bitte einen Spielernamen eingeben.");
    return;
  }
  if (players.length >= 36) {
    alert("Maximal 36 Spieler erreicht.");
    return;
  }
  if (players.some(p => p.name.toLowerCase() === name.toLowerCase())) {
    alert(`Ein Spieler mit dem Namen "${name}" existiert bereits.`);
    return;
  }

  players = addNewPlayer(players, { name, gender });
  renderStandings();
  closeAddPlayerModal();
  saveTournamentState();
}

function openEditPlayerModal() {
  const activePlayers = players.filter(p => p.active !== false);
  if (activePlayers.length === 0) {
    alert("Keine aktiven Spieler registriert.");
    return;
  }
  const select = document.getElementById("editPlayerSelect");
  select.innerHTML = activePlayers.map(p => `
    <option value="${p.name}">${p.name} (${p.gender === "M" ? "Mann" : "Frau"})</option>
  `).join("");

  onEditPlayerSelectChange();
  document.getElementById("editPlayerModal").style.display = "flex";
}

function onEditPlayerSelectChange() {
  const select = document.getElementById("editPlayerSelect");
  const nameInput = document.getElementById("editPlayerName");
  const genderSelect = document.getElementById("editPlayerGender");
  if (!select) return;
  const selectedName = select.value;
  const player = players.find(p => p.name === selectedName);
  if (player) {
    if (nameInput) nameInput.value = player.name;
    if (genderSelect) genderSelect.value = player.gender === "F" ? "F" : "M";
  }
}

function updateEditPlayerGenderSelect() {
  onEditPlayerSelectChange();
}

function closeEditPlayerModal() {
  const modal = document.getElementById("editPlayerModal");
  if (modal) modal.style.display = "none";
}

function confirmEditPlayer() {
  const select = document.getElementById("editPlayerSelect");
  const nameInput = document.getElementById("editPlayerName");
  const genderSelect = document.getElementById("editPlayerGender");
  if (!select) return;
  const selectedName = select.value;
  const newName = nameInput ? nameInput.value.trim() : "";
  const newGender = genderSelect ? genderSelect.value : "M";
  if (!selectedName) return;

  if (!newName) {
    alert("Bitte einen Spielernamen eingeben.");
    return;
  }

  if (newName.toLowerCase() !== selectedName.toLowerCase() &&
      players.some(p => p.name.toLowerCase() === newName.toLowerCase())) {
    alert(`Ein Spieler mit dem Namen "${newName}" existiert bereits.`);
    return;
  }

  try {
    players = editPlayer(players, { name: selectedName, newName, gender: newGender });
  } catch (err) {
    alert(err.message);
    return;
  }

  if (currentTeams && currentTeams.length > 0) {
    currentTeams.forEach(team => {
      team.players.forEach(p => {
        if (p.name === selectedName) {
          p.name = newName;
          p.gender = newGender;
        }
      });
    });
    renderTeams();
  }

  renderStandings();
  closeEditPlayerModal();
  saveTournamentState();
}

function openRemovePlayerModal() {
  const activePlayers = players.filter(p => p.active !== false);
  if (activePlayers.length === 0) {
    alert("Keine aktiven Spieler registriert.");
    return;
  }
  const select = document.getElementById("removePlayerSelect");
  select.innerHTML = activePlayers.map(p => `
    <option value="${p.name}">${p.name} (${p.gender === "M" ? "Mann" : "Frau"} - Sterne: ${p.stars}, Diff: ${p.pointDiff > 0 ? '+' + p.pointDiff : p.pointDiff})</option>
  `).join("");

  document.getElementById("removePlayerModal").style.display = "flex";
}

function closeRemovePlayerModal() {
  document.getElementById("removePlayerModal").style.display = "none";
}

function confirmRemovePlayer() {
  const activePlayers = players.filter(p => p.active !== false);
  if (activePlayers.length <= 10) {
    alert("Spieler kann nicht entfernt werden: Mindestens 10 aktive Spieler für 6 Teams erforderlich.");
    return;
  }

  const select = document.getElementById("removePlayerSelect");
  const selectedName = select.value;
  if (!selectedName) return;

  players = removePlayer(players, selectedName);
  renderStandings();
  closeRemovePlayerModal();
  saveTournamentState();
}

// --- Evaluation & Presentation Mode (Backwards Standings with Shared Ranks) ---
function getPresentationStandings(playerList) {
  const ranked = getRankedStandings(playerList);
  return [...ranked].reverse();
}

let evaluationIndex = 0;
let evaluationItems = [];

function startEvaluation() {
  if (players.length === 0) {
    alert("Keine Spieler registriert.");
    return;
  }

  evaluationItems = getPresentationStandings(players);
  evaluationIndex = 0;

  document.getElementById("tournamentControls").style.display = "none";
  const roundCont = document.getElementById("roundIndicatorContainer");
  if (roundCont) roundCont.style.display = "none";
  document.getElementById("teamsTitle").style.display = "none";
  document.getElementById("teams").style.display = "none";
  document.getElementById("matchesTitle").style.display = "none";
  document.getElementById("matches").style.display = "none";
  document.getElementById("saveAllButton").style.display = "none";
  document.getElementById("standings").style.display = "none";

  document.getElementById("pageTitle").textContent = "Siegerehrung";
  document.getElementById("evaluationView").style.display = "block";
  document.getElementById("evaluationStartScreen").style.display = "block";
  document.getElementById("evaluationSpotlight").style.display = "none";
  document.getElementById("evaluationTableContainer").style.display = "none";
}

function beginSpotlightPresentation() {
  document.getElementById("evaluationStartScreen").style.display = "none";
  document.getElementById("evaluationTableContainer").style.display = "none";
  document.getElementById("evaluationSpotlight").style.display = "block";
  evaluationIndex = 0;
  renderSpotlightCard();
}

function renderSpotlightCard() {
  if (evaluationIndex >= evaluationItems.length) {
    showFinalStandingsTable();
    return;
  }

  const p = evaluationItems[evaluationIndex];
  const spotlightDiv = document.getElementById("spotlightCard");

  spotlightDiv.className = `spotlight-card ${p.isFirst ? 'award-first' : ''} ${p.isLast ? 'award-last' : ''}`;

  let badgeHtml = "";
  let awardTitleHtml = "";
  if (p.isFirst) {
    badgeHtml = "🏆";
    awardTitleHtml = `<div class="spotlight-award-title trophy">🏆 1. Platz${p.isTied ? ' (Gleichstand)' : ''} - Turniersieger!</div>`;
  } else if (p.isLast) {
    badgeHtml = "🏮";
    awardTitleHtml = `<div class="spotlight-award-title lantern">🏮 Rote Laterne${p.isTied ? ' (Gleichstand)' : ''}</div>`;
  }

  const rankDisplay = p.isTied ? `Platz #${p.rank} (Gleichstand)` : `Platz #${p.rank} von ${evaluationItems.length}`;

  spotlightDiv.innerHTML = `
    <div class="spotlight-badge-container">${badgeHtml}</div>
    <div class="spotlight-rank">${rankDisplay}</div>
    <div class="spotlight-name ${p.gender === 'M' ? 'men' : 'women'}">
      ${p.name} ${p.active === false ? '<span style="font-size:18px; opacity:0.7;">(inaktiv)</span>' : ''}
    </div>
    <div class="spotlight-score-box">
      ⭐ ${p.stars} Sterne &nbsp;|&nbsp; Diff: ${p.pointDiff > 0 ? '+' + p.pointDiff : p.pointDiff}
    </div>
    ${awardTitleHtml}
  `;

  // Update navigation buttons
  const prevBtn = document.getElementById("prevSpotlightBtn");
  const nextBtn = document.getElementById("nextSpotlightBtn");

  if (prevBtn) {
    // Previous button on the first presented player goes back to start screen
    prevBtn.disabled = false;
    prevBtn.textContent = evaluationIndex === 0 ? "← Startseite" : "← Zurück";
  }
  if (nextBtn) {
    if (evaluationIndex === evaluationItems.length - 1) {
      nextBtn.textContent = "Gesamttabelle anzeigen →";
    } else {
      nextBtn.textContent = `Nächster Spieler (#${evaluationItems[evaluationIndex + 1]?.rank}) →`;
    }
  }
}

function nextEvaluationPlayer() {
  if (evaluationIndex < evaluationItems.length - 1) {
    evaluationIndex++;
    renderSpotlightCard();
  } else {
    showFinalStandingsTable();
  }
}

function prevEvaluationPlayer() {
  if (evaluationIndex > 0) {
    evaluationIndex--;
    renderSpotlightCard();
  } else {
    // Return to start screen
    document.getElementById("evaluationSpotlight").style.display = "none";
    document.getElementById("evaluationStartScreen").style.display = "block";
  }
}

function showFinalStandingsTable() {
  document.getElementById("evaluationStartScreen").style.display = "none";
  document.getElementById("evaluationSpotlight").style.display = "none";
  document.getElementById("evaluationTableContainer").style.display = "block";

  // Normal order: 1st place at the top
  const ranked = getRankedStandings(players);

  const tableHtml = `
    <table>
      <thead>
        <tr>
          <th>Rang</th>
          <th>Name</th>
          <th>Sterne</th>
          <th>Diff</th>
          <th>Auszeichnung</th>
        </tr>
      </thead>
      <tbody>
        ${ranked.map(p => `
          <tr style="${p.isFirst ? 'background: #FFF8DC; font-weight: bold;' : ''} ${p.isLast ? 'background: #FFF0F0;' : ''} ${p.active === false ? 'opacity: 0.6; font-style: italic;' : ''}">
            <td>#${p.rank}${p.isTied ? ' (Gleichstand)' : ''}</td>
            <td class="${p.gender === 'M' ? 'men' : 'women'}">
              ${p.name} ${p.active === false ? '(inaktiv)' : ''}
            </td>
            <td>${p.stars}</td>
            <td>${p.pointDiff > 0 ? '+' + p.pointDiff : p.pointDiff}</td>
            <td>
              ${p.isFirst ? '<span class="trophy-badge">🏆 1. Platz</span>' : ''}
              ${p.isLast ? '<span class="lantern-badge">🏮 Rote Laterne</span>' : ''}
            </td>
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;

  document.getElementById("finalStandingsTable").innerHTML = tableHtml;
}

function restartEvaluation() {
  document.getElementById("evaluationTableContainer").style.display = "none";
  document.getElementById("evaluationStartScreen").style.display = "block";
}

function exitEvaluation() {
  document.getElementById("evaluationView").style.display = "none";
  document.getElementById("tournamentControls").style.display = "flex";
  updateRoundIndicator();
  const teamsTitle = document.getElementById("teamsTitle");
  const teamsDiv = document.getElementById("teams");
  const matchesTitle = document.getElementById("matchesTitle");
  const matchesDiv = document.getElementById("matches");
  if (teamsTitle) teamsTitle.style.display = currentTeams.length > 0 ? "block" : "none";
  if (teamsDiv) teamsDiv.style.display = currentTeams.length > 0 ? "block" : "none";
  if (matchesTitle) matchesTitle.style.display = currentMatches.length > 0 ? "block" : "none";
  if (matchesDiv) matchesDiv.style.display = currentMatches.length > 0 ? "block" : "none";
  if (currentMatches.length > 0) {
    document.getElementById("saveAllButton").style.display = "inline-block";
  }
  document.getElementById("pageTitle").textContent = "Volleyball-Turnier";
}

// --- LocalStorage Persistence & Tournament Reset ---
const STORAGE_KEY = "volleyball_tournament_state";

function saveTournamentState() {
  if (typeof localStorage === "undefined") return;
  try {
    const state = {
      isTournamentStarted,
      roundNumber,
      players,
      currentTeams,
      currentMatches
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn("Could not save to localStorage:", err);
  }
}

function loadTournamentState() {
  if (typeof localStorage === "undefined") return false;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return false;
    const state = JSON.parse(saved);
    if (!state || !state.isTournamentStarted || !Array.isArray(state.players) || state.players.length === 0) {
      return false;
    }

    players = state.players;
    currentTeams = state.currentTeams || [];
    currentMatches = state.currentMatches || [];
    roundNumber = Number(state.roundNumber) || 0;
    isTournamentStarted = true;

    // Switch view to tournament view
    const regView = document.getElementById("playerRegistration");
    const controls = document.getElementById("tournamentControls");
    const teamsTitle = document.getElementById("teamsTitle");
    const matchesTitle = document.getElementById("matchesTitle");
    const pageTitle = document.getElementById("pageTitle");
    const saveBtn = document.getElementById("saveAllButton");
    const standingsDiv = document.getElementById("standings");

    const teamsDiv = document.getElementById("teams");
    const matchesDiv = document.getElementById("matches");

    if (regView) regView.style.display = "none";
    if (controls) controls.style.display = "flex";
    if (teamsTitle) teamsTitle.style.display = currentTeams.length > 0 ? "block" : "none";
    if (teamsDiv) teamsDiv.style.display = currentTeams.length > 0 ? "block" : "none";
    if (matchesTitle) matchesTitle.style.display = currentMatches.length > 0 ? "block" : "none";
    if (matchesDiv) matchesDiv.style.display = currentMatches.length > 0 ? "block" : "none";
    if (pageTitle) pageTitle.textContent = "Volleyball-Turnier";
    if (saveBtn) saveBtn.style.display = currentMatches.length > 0 ? "inline-block" : "none";

    renderStandings();
    if (standingsDiv) standingsDiv.style.display = "none";

    renderTeams();
    renderMatches();
    updateRoundIndicator();
    return true;
  } catch (err) {
    console.warn("Could not load from localStorage:", err);
    return false;
  }
}

function clearTournamentState() {
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (err) {
      console.warn("Could not clear localStorage:", err);
    }
  }
  isTournamentStarted = false;
  roundNumber = 0;
  players = [];
  currentTeams = [];
  currentMatches = [];
  pendingRound = null;
}

function openResetModal() {
  const modal = document.getElementById("resetModal");
  if (modal) modal.style.display = "flex";
}

function closeResetModal() {
  const modal = document.getElementById("resetModal");
  if (modal) modal.style.display = "none";
}

function confirmResetTournament() {
  clearTournamentState();
  closeResetModal();

  // Reset UI back to registration
  document.getElementById("tournamentControls").style.display = "none";
  const roundCont = document.getElementById("roundIndicatorContainer");
  if (roundCont) roundCont.style.display = "none";
  document.getElementById("teamsTitle").style.display = "none";
  document.getElementById("teams").style.display = "none";
  document.getElementById("matchesTitle").style.display = "none";
  document.getElementById("matches").style.display = "none";
  document.getElementById("saveAllButton").style.display = "none";
  document.getElementById("standings").style.display = "none";
  document.getElementById("evaluationView").style.display = "none";

  document.getElementById("playerRegistration").style.display = "block";
  document.getElementById("pageTitle").textContent = "Spieler registrieren";

  // Re-populate default 10 empty player rows
  const playerList = document.getElementById("playerList");
  if (playerList) {
    playerList.innerHTML = "";
    for (let i = 0; i < 10; i++) addPlayer();
  }
}

// Warn on accidental tab close / reload if tournament is active
if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", (event) => {
    if (isTournamentStarted && players.length > 0) {
      event.preventDefault();
      event.returnValue = "Ein Volleyball-Turnier läuft gerade.";
    }
  });
}

// --- Exports for Node.js / Unit Tests ---
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    shuffle,
    DEFAULT_DECAY_FACTOR,
    getEncounterEffectiveCount,
    getTeammatePenalty,
    getOpponentPenalty,
    getFieldPenalty,
    getFieldCount,
    getTeammateCount,
    getOpponentCount,
    calculateAssignmentCost,
    buildTeamsFromPlayers,
    getTeamCount,
    applyRoundScores,
    sortStandings,
    getRankedStandings,
    addNewPlayer,
    editPlayer,
    updatePlayerGender,
    updatePlayerName,
    removePlayer,
    getPresentationStandings,
    saveTournamentState,
    loadTournamentState,
    clearTournamentState
  };
}
