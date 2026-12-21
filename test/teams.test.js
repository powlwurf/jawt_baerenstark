const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const {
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
  clearTournamentState,
  getTeammateCount,
  getOpponentCount,
  getTeammatePenalty,
  getOpponentPenalty,
  getFieldPenalty,
  getFieldCount,
  getEncounterEffectiveCount,
  DEFAULT_DECAY_FACTOR,
  calculateAssignmentCost
} = require("../app.js");

function createMockPlayers(menCount, womenCount) {
  const players = [];
  for (let i = 1; i <= menCount; i++) {
    players.push({
      name: `Man ${i}`,
      gender: "M",
      stars: 0,
      pointDiff: 0,
      gamesPlayed: 0,
      lastTeammates: []
    });
  }
  for (let i = 1; i <= womenCount; i++) {
    players.push({
      name: `Woman ${i}`,
      gender: "F",
      stars: 0,
      pointDiff: 0,
      gamesPlayed: 0,
      lastTeammates: []
    });
  }
  return players;
}

describe("Volleyball Tournament - Unit Tests", () => {
  describe("Team Building & Equal Gender Distribution Requirement", () => {
    it("should distribute men and women equally across all 6 teams with 12 men and 6 women", () => {
      const players = createMockPlayers(12, 6);
      const teams = buildTeamsFromPlayers(players, 6);

      assert.equal(teams.length, 6, "Must create 6 teams");

      teams.forEach((team, index) => {
        const men = team.players.filter(p => p.gender === "M").length;
        const women = team.players.filter(p => p.gender === "F").length;

        assert.equal(men, 2, `Team ${index + 1} should have exactly 2 men`);
        assert.equal(women, 1, `Team ${index + 1} should have exactly 1 woman`);
        assert.equal(team.players.length, 3, `Team ${index + 1} should have 3 players total`);
      });
    });

    it("should distribute men and women as equally as possible when counts are not perfectly divisible (e.g. 11 men, 7 women)", (t) => {
      const players = createMockPlayers(11, 7);
      const teams = buildTeamsFromPlayers(players, 6);

      const menCounts = teams.map(t => t.players.filter(p => p.gender === "M").length);
      const womenCounts = teams.map(t => t.players.filter(p => p.gender === "F").length);
      const totalCounts = teams.map(t => t.players.length);

      const maxMen = Math.max(...menCounts);
      const minMen = Math.min(...menCounts);
      const maxWomen = Math.max(...womenCounts);
      const minWomen = Math.min(...womenCounts);
      const maxTotal = Math.max(...totalCounts);
      const minTotal = Math.min(...totalCounts);

      // Log distribution details into test output
      t.diagnostic(`Men per team:   [${menCounts.join(", ")}] (diff: ${maxMen - minMen})`);
      t.diagnostic(`Women per team: [${womenCounts.join(", ")}] (diff: ${maxWomen - minWomen})`);
      t.diagnostic(`Total per team: [${totalCounts.join(", ")}] (diff: ${maxTotal - minTotal})`);

      assert.ok(maxMen - minMen <= 1, `Difference in men count among teams must be <= 1 (got min: ${minMen}, max: ${maxMen})`);
      assert.ok(maxWomen - minWomen <= 1, `Difference in women count among teams must be <= 1 (got min: ${minWomen}, max: ${maxWomen})`);
      assert.ok(maxTotal - minTotal <= 1, `Difference in total player count must be <= 1 (got min: ${minTotal}, max: ${maxTotal})`);
    });

    it("should assign all registered players to teams without duplicates or losses", () => {
      const players = createMockPlayers(10, 8);
      const teams = buildTeamsFromPlayers(players, 6);

      const assignedPlayers = teams.flatMap(t => t.players);
      assert.equal(assignedPlayers.length, players.length, "Total assigned players must equal input players");

      const uniqueNames = new Set(assignedPlayers.map(p => p.name));
      assert.equal(uniqueNames.size, players.length, "Every player must be assigned exactly once without duplication");
    });

    it("should handle boundary player counts (10 to 36 players) with equal distribution", () => {
      const testCases = [
        { men: 5, women: 5 },   // 10 players
        { men: 10, women: 5 },  // 15 players
        { men: 14, women: 10 }, // 24 players
        { men: 18, women: 12 }, // 30 players
        { men: 20, women: 16 }, // 36 players (boundary)
        { men: 20, women: 0 },  // 20 players (all men)
        { men: 0, women: 18 }   // 18 players (all women)
      ];

      for (const { men, women } of testCases) {
        const players = createMockPlayers(men, women);
        const teams = buildTeamsFromPlayers(players, 6);

        const menCounts = teams.map(t => t.players.filter(p => p.gender === "M").length);
        const womenCounts = teams.map(t => t.players.filter(p => p.gender === "F").length);
        const totalCounts = teams.map(t => t.players.length);

        assert.ok(
          Math.max(...menCounts) - Math.min(...menCounts) <= 1,
          `Men distribution mismatch for (${men}M, ${women}W)`
        );
        assert.ok(
          Math.max(...womenCounts) - Math.min(...womenCounts) <= 1,
          `Women distribution mismatch for (${men}M, ${women}W)`
        );
        assert.ok(
          Math.max(...totalCounts) - Math.min(...totalCounts) <= 1,
          `Total player distribution mismatch for (${men}M, ${women}W)`
        );
      }
    });

    it("should randomly generate 20-40 players with random genders, verify equal distribution over 10 iterations, and log results", (t) => {
      for (let run = 1; run <= 10; run++) {
        // Random total players between 20 and 40 (inclusive)
        const totalCount = Math.floor(Math.random() * (40 - 20 + 1)) + 20;
        // Random split between men and women
        const menCount = Math.floor(Math.random() * (totalCount + 1));
        const womenCount = totalCount - menCount;

        const players = createMockPlayers(menCount, womenCount);
        const teams = buildTeamsFromPlayers(players, 6);

        const menCounts = teams.map(team => team.players.filter(p => p.gender === "M").length);
        const womenCounts = teams.map(team => team.players.filter(p => p.gender === "F").length);
        const totalCounts = teams.map(team => team.players.length);

        const menDiff = Math.max(...menCounts) - Math.min(...menCounts);
        const womenDiff = Math.max(...womenCounts) - Math.min(...womenCounts);
        const totalDiff = Math.max(...totalCounts) - Math.min(...totalCounts);

        const logMsg = `Run #${run.toString().padStart(2, " ")}: ${totalCount} players (${menCount}M, ${womenCount}W) -> Men: [${menCounts.join(",")}] (diff: ${menDiff}), Women: [${womenCounts.join(",")}] (diff: ${womenDiff}), Total: [${totalCounts.join(",")}] (diff: ${totalDiff})`;
        t.diagnostic(logMsg);

        assert.ok(
          menDiff <= 1,
          `Run #${run}: Men distribution difference exceeds 1 for ${menCount} men across 6 teams: [${menCounts.join(", ")}]`
        );
        assert.ok(
          womenDiff <= 1,
          `Run #${run}: Women distribution difference exceeds 1 for ${womenCount} women across 6 teams: [${womenCounts.join(", ")}]`
        );
        assert.ok(
          totalDiff <= 1,
          `Run #${run}: Total player distribution difference exceeds 1 for ${totalCount} players: [${totalCounts.join(", ")}]`
        );
        assert.equal(
          teams.flatMap(team => team.players).length,
          totalCount,
          `Run #${run}: Assigned players count mismatch`
        );
      }
    });
  });

  describe("Dynamic Team Count & Team Ordering", () => {
    it("should pick 2, 4 or 6 teams depending on the active player count (including boundaries)", () => {
      assert.equal(getTeamCount(0), 2);
      assert.equal(getTeamCount(12), 2, "12 players -> 1 match");
      assert.equal(getTeamCount(13), 4, "13 players -> 2 matches");
      assert.equal(getTeamCount(20), 4, "20 players -> 2 matches");
      assert.equal(getTeamCount(21), 6, "21 players -> 3 matches");
      assert.equal(getTeamCount(40), 6);
    });

    it("should build the requested number of teams and keep all players when using 2 or 4 teams", () => {
      for (const [men, women, teamCount] of [[6, 4, 2], [8, 8, 4]]) {
        const players = createMockPlayers(men, women);
        const teams = buildTeamsFromPlayers(players, teamCount);

        assert.equal(teams.length, teamCount);
        assert.equal(teams.flatMap(t => t.players).length, players.length);
      }
    });

    it("should sort teams largest first and renumber ids sequentially", () => {
      // 17 players over 6 teams -> sizes 3,3,3,3,3,2 in some order before sorting
      for (let run = 0; run < 20; run++) {
        const teams = buildTeamsFromPlayers(createMockPlayers(9, 8), 6);
        const sizes = teams.map(t => t.players.length);

        assert.deepEqual(teams.map(t => t.id), [1, 2, 3, 4, 5, 6], "Team ids must be 1..N in order");
        assert.deepEqual(sizes, [...sizes].sort((a, b) => b - a), `Teams must be sorted largest first: [${sizes.join(", ")}]`);
        assert.equal(sizes[sizes.length - 1], 2, "The smallest team must be last (on the last field)");
      }
    });

    it("should only count active players when choosing the team count and building teams", () => {
      const players = createMockPlayers(8, 8); // 16 players -> 4 teams
      players.slice(0, 5).forEach(p => { p.active = false; }); // 11 active -> 2 teams

      const activeCount = players.filter(p => p.active !== false).length;
      const teams = buildTeamsFromPlayers(players, getTeamCount(activeCount));

      assert.equal(teams.length, 2);
      assert.equal(teams.flatMap(t => t.players).length, 11);
      assert.ok(teams.flatMap(t => t.players).every(p => p.active !== false));
    });

    it("should always give field 1 the largest total number of players across all fields", () => {
      // Pair teams like confirmStartRound(): (1+2) on field 1, (3+4) on field 2, ...
      for (let total = 2; total <= 40; total++) {
        for (let run = 0; run < 10; run++) {
          const men = Math.floor(Math.random() * (total + 1));
          const players = createMockPlayers(men, total - men);
          const teams = buildTeamsFromPlayers(players, getTeamCount(total));

          const fieldTotals = [];
          for (let i = 0; i + 1 < teams.length; i += 2) {
            fieldTotals.push(teams[i].players.length + teams[i + 1].players.length);
          }

          assert.equal(
            fieldTotals[0],
            Math.max(...fieldTotals),
            `Field 1 must have the most players for ${total} players (${men}M): [${fieldTotals.join(", ")}]`
          );
        }
      }
    });
  });

  describe("Match Scoring & Standings", () => {
    it("should award 2 stars to winner, 0 to loser, and update point differentials", () => {
      const playerA = { name: "Alice", gender: "F", stars: 0, pointDiff: 0, gamesPlayed: 0, lastTeammates: [] };
      const playerB = { name: "Bob", gender: "M", stars: 0, pointDiff: 0, gamesPlayed: 0, lastTeammates: [] };

      const team1 = { id: 1, players: [playerA] };
      const team2 = { id: 2, players: [playerB] };
      const matches = [[team1, team2]];
      const scores = [{ a: 25, b: 18 }];

      applyRoundScores(matches, scores);

      assert.equal(playerA.stars, 2);
      assert.equal(playerA.pointDiff, 7);
      assert.equal(playerA.gamesPlayed, 1);

      assert.equal(playerB.stars, 0);
      assert.equal(playerB.pointDiff, -7);
      assert.equal(playerB.gamesPlayed, 1);
    });

    it("should award 1 star to both teams on a tie", () => {
      const playerA = { name: "Alice", gender: "F", stars: 0, pointDiff: 0, gamesPlayed: 0, lastTeammates: [] };
      const playerB = { name: "Bob", gender: "M", stars: 0, pointDiff: 0, gamesPlayed: 0, lastTeammates: [] };

      const team1 = { id: 1, players: [playerA] };
      const team2 = { id: 2, players: [playerB] };
      const matches = [[team1, team2]];
      const scores = [{ a: 20, b: 20 }];

      applyRoundScores(matches, scores);

      assert.equal(playerA.stars, 1);
      assert.equal(playerA.pointDiff, 0);
      assert.equal(playerB.stars, 1);
      assert.equal(playerB.pointDiff, 0);
    });

    it("should sort standings primarily by stars and secondarily by point differential", () => {
      const p1 = { name: "Charlie", stars: 4, pointDiff: 5 };
      const p2 = { name: "Alice", stars: 6, pointDiff: 2 };
      const p3 = { name: "Bob", stars: 4, pointDiff: 10 };

      const sorted = sortStandings([p1, p2, p3]);

      assert.deepEqual(sorted.map(p => p.name), ["Alice", "Bob", "Charlie"]);
    });
  });

  describe("In-Tournament Player Management (Add/Remove without resetting standings)", () => {
    it("should add a new player during tournament with 0 stats while preserving all existing player standings", () => {
      const existingPlayers = [
        { name: "Alice", gender: "F", stars: 4, pointDiff: 12, gamesPlayed: 2, lastTeammates: ["Charlie"] },
        { name: "Bob", gender: "M", stars: 2, pointDiff: -3, gamesPlayed: 2, lastTeammates: ["David"] },
        { name: "Charlie", gender: "M", stars: 4, pointDiff: 8, gamesPlayed: 2, lastTeammates: ["Alice"] }
      ];

      const updatedPlayers = addNewPlayer(existingPlayers, { name: "Diana", gender: "F" });

      assert.equal(updatedPlayers.length, 4);

      // Verify existing players' stats are completely preserved
      const alice = updatedPlayers.find(p => p.name === "Alice");
      assert.equal(alice.stars, 4);
      assert.equal(alice.pointDiff, 12);
      assert.equal(alice.gamesPlayed, 2);

      const bob = updatedPlayers.find(p => p.name === "Bob");
      assert.equal(bob.stars, 2);
      assert.equal(bob.pointDiff, -3);

      // Verify new player has initial stats
      const diana = updatedPlayers.find(p => p.name === "Diana");
      assert.ok(diana, "New player Diana must exist");
      assert.equal(diana.gender, "F");
      assert.equal(diana.stars, 0);
      assert.equal(diana.pointDiff, 0);
      assert.equal(diana.gamesPlayed, 0);

      // Verify standings order preserves ranking
      const standings = sortStandings(updatedPlayers);
      assert.deepEqual(standings.map(p => p.name), ["Alice", "Charlie", "Bob", "Diana"]);
    });

    it("should throw an error when trying to add an invalid or duplicate active player", () => {
      const players = [{ name: "Alice", gender: "F", stars: 2, pointDiff: 0, active: true }];

      assert.throws(() => addNewPlayer(players, { name: "", gender: "F" }), /erforderlich/);
      assert.throws(() => addNewPlayer(players, { name: "Alice", gender: "F" }), /existiert bereits/);
    });

    it("should reactivate an inactive player when re-added and preserve their score", () => {
      const players = [{ name: "Alice", gender: "F", stars: 4, pointDiff: 8, active: false }];

      const updated = addNewPlayer(players, { name: "Alice", gender: "F" });
      assert.equal(updated.length, 1);
      assert.equal(updated[0].active, true);
      assert.equal(updated[0].stars, 4);
      assert.equal(updated[0].pointDiff, 8);
    });

    it("should keep a removed player in the standings as inactive with all their stats preserved", () => {
      const existingPlayers = [
        { name: "Alice", gender: "F", stars: 6, pointDiff: 15, gamesPlayed: 3, lastTeammates: [], active: true },
        { name: "Bob", gender: "M", stars: 4, pointDiff: 5, gamesPlayed: 3, lastTeammates: [], active: true },
        { name: "Charlie", gender: "M", stars: 2, pointDiff: -8, gamesPlayed: 3, lastTeammates: [], active: true }
      ];

      // Remove Bob (marks Bob as active: false)
      const updatedPlayers = removePlayer(existingPlayers, "Bob");

      // All 3 players remain in the list
      assert.equal(updatedPlayers.length, 3);

      const bob = updatedPlayers.find(p => p.name === "Bob");
      assert.ok(bob, "Bob should still exist in the standings list");
      assert.equal(bob.active, false, "Bob should be marked as inactive");
      assert.equal(bob.stars, 4, "Bob's earned stars must be preserved");
      assert.equal(bob.pointDiff, 5, "Bob's point diff must be preserved");

      // Verify Alice and Charlie keep their stats intact
      const alice = updatedPlayers.find(p => p.name === "Alice");
      assert.equal(alice.stars, 6);
      assert.equal(alice.active, true);

      // Standings display still lists Bob in the correct ranking position
      const standings = sortStandings(updatedPlayers);
      assert.deepEqual(standings.map(p => p.name), ["Alice", "Bob", "Charlie"]);
    });

    it("should exclude inactive/removed players from team generation while continuing equal distribution", () => {
      let players = createMockPlayers(10, 8); // 18 active players
      // Add 2 women mid-tournament
      players = addNewPlayer(players, { name: "Extra Woman 1", gender: "F" });
      players = addNewPlayer(players, { name: "Extra Woman 2", gender: "F" });
      // Remove 1 man mid-tournament (Man 1 becomes inactive)
      players = removePlayer(players, "Man 1");

      // Total list is 20 players (19 active + 1 inactive)
      assert.equal(players.length, 20);
      assert.equal(players.filter(p => p.active !== false).length, 19);

      const teams = buildTeamsFromPlayers(players, 6);
      const assignedPlayers = teams.flatMap(t => t.players);

      // Verify inactive player is NOT on any team
      assert.ok(!assignedPlayers.some(p => p.name === "Man 1"), "Inactive player Man 1 must not be placed on any team");
      assert.equal(assignedPlayers.length, 19, "Only active players should be placed on teams");

      const menCounts = teams.map(t => t.players.filter(p => p.gender === "M").length);
      const womenCounts = teams.map(t => t.players.filter(p => p.gender === "F").length);
      const totalCounts = teams.map(t => t.players.length);

      assert.ok(Math.max(...menCounts) - Math.min(...menCounts) <= 1, "Men must still be equally distributed");
      assert.ok(Math.max(...womenCounts) - Math.min(...womenCounts) <= 1, "Women must still be equally distributed");
      assert.ok(Math.max(...totalCounts) - Math.min(...totalCounts) <= 1, "Total team sizes must be balanced");
    });

    it("should edit player gender and preserve all scores, stats, and history", () => {
      const existingPlayers = [
        {
          name: "Alex",
          gender: "M",
          stars: 6,
          pointDiff: 14,
          gamesPlayed: 3,
          lastTeammates: ["Sam"],
          pastTeammates: { Sam: 1 },
          pastOpponents: { Chris: 1 },
          active: true
        },
        {
          name: "Sam",
          gender: "F",
          stars: 4,
          pointDiff: 2,
          gamesPlayed: 3,
          lastTeammates: ["Alex"],
          pastTeammates: { Alex: 1 },
          pastOpponents: {},
          active: true
        }
      ];

      // Change Alex from M to F
      const updated = editPlayer(existingPlayers, { name: "Alex", gender: "F" });
      const alex = updated.find(p => p.name === "Alex");

      assert.equal(alex.gender, "F", "Gender should be updated to F");
      assert.equal(alex.stars, 6, "Stars should be preserved");
      assert.equal(alex.pointDiff, 14, "PointDiff should be preserved");
      assert.equal(alex.gamesPlayed, 3, "GamesPlayed should be preserved");
      assert.deepEqual(alex.pastTeammates, { Sam: 1 }, "Past teammates should be preserved");
      assert.deepEqual(alex.pastOpponents, { Chris: 1 }, "Past opponents should be preserved");

      // Verify updatePlayerGender alias also works
      const updated2 = updatePlayerGender(updated, "Alex", "M");
      assert.equal(updated2.find(p => p.name === "Alex").gender, "M");
    });

    it("should edit player name and preserve all scores, stats, and migrate history references", () => {
      const existingPlayers = [
        {
          name: "Alex",
          gender: "M",
          stars: 6,
          pointDiff: 14,
          gamesPlayed: 3,
          lastTeammates: ["Sam"],
          pastTeammates: { Sam: 2 },
          pastOpponents: { Chris: 1 },
          active: true
        },
        {
          name: "Sam",
          gender: "F",
          stars: 4,
          pointDiff: 2,
          gamesPlayed: 3,
          lastTeammates: ["Alex"],
          pastTeammates: { Alex: 2 },
          pastOpponents: { Alex: 1 },
          active: true
        }
      ];

      // Change Alex's name to Alexander
      const updated = editPlayer(existingPlayers, { name: "Alex", newName: "Alexander" });
      const alexander = updated.find(p => p.name === "Alexander");
      const sam = updated.find(p => p.name === "Sam");

      assert.ok(alexander, "Player with new name Alexander should exist");
      assert.equal(alexander.stars, 6);
      assert.equal(alexander.pointDiff, 14);
      assert.equal(alexander.gamesPlayed, 3);
      assert.equal(alexander.gender, "M");

      // Verify Sam's teammate and opponent history references to Alex were migrated to Alexander
      assert.equal(sam.pastTeammates["Alexander"], 2);
      assert.equal(sam.pastTeammates["Alex"], undefined);
      assert.equal(sam.pastOpponents["Alexander"], 1);
      assert.equal(sam.pastOpponents["Alex"], undefined);
      assert.deepEqual(sam.lastTeammates, ["Alexander"]);

      // Verify updatePlayerName alias
      const updated2 = updatePlayerName(existingPlayers, "Alex", "Alexander");
      assert.ok(updated2.some(p => p.name === "Alexander"));
    });

    it("should edit both player name and gender simultaneously", () => {
      const players = [{ name: "Alex", gender: "M", stars: 2, pointDiff: 5, active: true }];
      const updated = editPlayer(players, { name: "Alex", newName: "Alexa", gender: "F" });

      assert.equal(updated.length, 1);
      assert.equal(updated[0].name, "Alexa");
      assert.equal(updated[0].gender, "F");
      assert.equal(updated[0].stars, 2);
      assert.equal(updated[0].pointDiff, 5);
    });

    it("should throw an error when editing non-existent or invalid player, or when new name already exists", () => {
      const players = [
        { name: "Alex", gender: "M", stars: 0, pointDiff: 0, active: true },
        { name: "Sam", gender: "F", stars: 0, pointDiff: 0, active: true }
      ];

      assert.throws(() => editPlayer(players, { name: "", gender: "F" }), /erforderlich/);
      assert.throws(() => editPlayer(players, { name: "NonExistent", gender: "F" }), /nicht gefunden/);
      assert.throws(() => editPlayer(players, { name: "Alex", newName: "Sam" }), /existiert bereits/);
    });

    it("should re-balance teams based on the updated gender distribution after editing a player", () => {
      // 12 players: originally 12 men, 0 women
      let players = createMockPlayers(12, 0);

      // Edit 6 players to become women
      for (let i = 1; i <= 6; i++) {
        players = editPlayer(players, { name: `Man ${i}`, gender: "F" });
      }

      // Now 6 men and 6 women
      const teams = buildTeamsFromPlayers(players, 6);
      teams.forEach(team => {
        const men = team.players.filter(p => p.gender === "M").length;
        const women = team.players.filter(p => p.gender === "F").length;
        assert.equal(men, 1, "Each team must have 1 man");
        assert.equal(women, 1, "Each team must have 1 woman");
      });
    });
  });

  describe("Evaluation Mode (Backwards Spotlight with Red Lantern & Trophy, and Final Standings Table)", () => {
    it("should return spotlight players from backwards (last place first), awarding Red Lantern to last and Trophy to 1st", () => {
      const players = [
        { name: "Alice", gender: "F", stars: 6, pointDiff: 14 },
        { name: "Bob", gender: "M", stars: 4, pointDiff: 6 },
        { name: "Charlie", gender: "M", stars: 4, pointDiff: 2 },
        { name: "Diana", gender: "F", stars: 2, pointDiff: -5 },
        { name: "Eve", gender: "F", stars: 0, pointDiff: -17 }
      ];

      const presentationList = getPresentationStandings(players);

      assert.equal(presentationList.length, 5);

      // Verify backwards order for spotlight (last place first)
      const namesInOrder = presentationList.map(p => p.name);
      assert.deepEqual(namesInOrder, ["Eve", "Diana", "Charlie", "Bob", "Alice"]);

      // Verify last place item (Eve, rank 5) has Red Lantern flag
      const lastPlace = presentationList[0];
      assert.equal(lastPlace.name, "Eve");
      assert.equal(lastPlace.rank, 5);
      assert.equal(lastPlace.isLast, true, "Last place must have isLast flag (Red Lantern)");
      assert.equal(lastPlace.isFirst, false);
      assert.equal(lastPlace.stars, 0);
      assert.equal(lastPlace.pointDiff, -17);

      // Verify middle items do not have first/last flags
      assert.equal(presentationList[1].isFirst, false);
      assert.equal(presentationList[1].isLast, false);
      assert.equal(presentationList[2].isFirst, false);
      assert.equal(presentationList[2].isLast, false);

      // Verify 1st place item (Alice, rank 1, spotlighted last) has Trophy flag
      const firstPlace = presentationList[presentationList.length - 1];
      assert.equal(firstPlace.name, "Alice");
      assert.equal(firstPlace.rank, 1);
      assert.equal(firstPlace.isFirst, true, "1st place must have isFirst flag (Trophy)");
      assert.equal(firstPlace.isLast, false);
      assert.equal(firstPlace.stars, 6);
      assert.equal(firstPlace.pointDiff, 14);

      // Verify final standings tabular order has 1st place at the top
      const finalTableOrder = sortStandings(players);
      assert.deepEqual(finalTableOrder.map(p => p.name), ["Alice", "Bob", "Charlie", "Diana", "Eve"]);
    });

    it("should handle single player or empty player list gracefully in evaluation mode", () => {
      assert.deepEqual(getPresentationStandings([]), []);

      const single = [{ name: "Solo", gender: "M", stars: 2, pointDiff: 5 }];
      const presSingle = getPresentationStandings(single);
      assert.equal(presSingle.length, 1);
      assert.equal(presSingle[0].rank, 1);
      assert.equal(presSingle[0].isFirst, true);
      assert.equal(presSingle[0].isLast, true);
    });

    it("should assign shared places when players have exact same standing (stars & diff), including shared Trophy and Red Lantern", () => {
      const players = [
        { name: "Alice", gender: "F", stars: 6, pointDiff: 10 },
        { name: "Bob", gender: "M", stars: 6, pointDiff: 10 },   // Tied with Alice for 1st
        { name: "Charlie", gender: "M", stars: 4, pointDiff: 2 }, // 3rd place
        { name: "David", gender: "M", stars: 2, pointDiff: -8 },  // Tied with Eve for last
        { name: "Eve", gender: "F", stars: 2, pointDiff: -8 }     // Tied with David for last
      ];

      const ranked = getRankedStandings(players);

      // Verify ranks: Alice and Bob share #1, Charlie is #3, David and Eve share #4
      assert.equal(ranked[0].rank, 1);
      assert.equal(ranked[0].isTied, true);
      assert.equal(ranked[0].isFirst, true, "Alice has Trophy flag");

      assert.equal(ranked[1].rank, 1);
      assert.equal(ranked[1].isTied, true);
      assert.equal(ranked[1].isFirst, true, "Bob also has Trophy flag");

      assert.equal(ranked[2].rank, 3);
      assert.equal(ranked[2].isTied, false);
      assert.equal(ranked[2].isFirst, false);
      assert.equal(ranked[2].isLast, false);

      assert.equal(ranked[3].rank, 4);
      assert.equal(ranked[3].isTied, true);
      assert.equal(ranked[3].isLast, true, "David has Red Lantern flag");

      assert.equal(ranked[4].rank, 4);
      assert.equal(ranked[4].isTied, true);
      assert.equal(ranked[4].isLast, true, "Eve also has Red Lantern flag");

      // Verify Presentation backwards list reflects shared places
      const pres = getPresentationStandings(players);
      assert.equal(pres.length, 5);
      // First two in presentation are David and Eve (both rank 4, both Red Lantern)
      assert.equal(pres[0].rank, 4);
      assert.equal(pres[0].isLast, true);
      assert.equal(pres[1].rank, 4);
      assert.equal(pres[1].isLast, true);
      // Last two in presentation are Bob and Alice (both rank 1, both Trophy)
      assert.equal(pres[3].rank, 1);
      assert.equal(pres[3].isFirst, true);
      assert.equal(pres[4].rank, 1);
      assert.equal(pres[4].isFirst, true);
    });
  });

  describe("LocalStorage State Persistence & Recovery", () => {
    it("should safely handle saving and clearing state when localStorage is available", () => {
      let store = {};
      global.localStorage = {
        getItem: (k) => store[k] || null,
        setItem: (k, v) => { store[k] = String(v); },
        removeItem: (k) => { delete store[k]; }
      };

      saveTournamentState();
      assert.ok(store["volleyball_tournament_state"], "State must be saved under key 'volleyball_tournament_state'");

      const parsed = JSON.parse(store["volleyball_tournament_state"]);
      assert.ok(typeof parsed === "object");
      assert.ok(Array.isArray(parsed.players));
      assert.equal(typeof parsed.roundNumber, "number");

      clearTournamentState();
      assert.equal(store["volleyball_tournament_state"], undefined, "State must be cleared on tournament reset");
    });
  });

  describe("Enhanced Matchmaking (Lower Probability for Repeat Teammates & Opponents)", () => {
    it("should accurately track past teammates and past opponents in applyRoundScores", () => {
      const p1 = { name: "Alice", gender: "F", stars: 0, pointDiff: 0, gamesPlayed: 0 };
      const p2 = { name: "Bob", gender: "M", stars: 0, pointDiff: 0, gamesPlayed: 0 };
      const p3 = { name: "Charlie", gender: "M", stars: 0, pointDiff: 0, gamesPlayed: 0 };
      const p4 = { name: "Diana", gender: "F", stars: 0, pointDiff: 0, gamesPlayed: 0 };

      const team1 = { id: 1, players: [p1, p2] };
      const team2 = { id: 2, players: [p3, p4] };
      const matches = [[team1, team2]];
      const scores = [{ a: 21, b: 19 }];

      applyRoundScores(matches, scores);

      // Verify p1 teammates: Bob; opponents: Charlie, Diana
      assert.equal(getTeammateCount(p1, p2), 1);
      assert.equal(getTeammateCount(p1, p3), 0);
      assert.equal(getOpponentCount(p1, p3), 1);
      assert.equal(getOpponentCount(p1, p4), 1);
      assert.equal(getOpponentCount(p1, p2), 0);

      // Verify p3 teammates: Diana; opponents: Alice, Bob
      assert.equal(getTeammateCount(p3, p4), 1);
      assert.equal(getOpponentCount(p3, p1), 1);
      assert.equal(getOpponentCount(p3, p2), 1);
    });

    it("should avoid matching players together who were already teammates when alternatives exist", () => {
      // 12 players: 6 men, 6 women across 4 teams (3 players each: either 2M+1F or 1M+2F)
      const players = createMockPlayers(6, 6);

      // Simulate round 1
      const teamsR1 = buildTeamsFromPlayers(players, 4);
      const matchesR1 = [
        [teamsR1[0], teamsR1[1]],
        [teamsR1[2], teamsR1[3]]
      ];
      applyRoundScores(matchesR1, [{ a: 25, b: 20 }, { a: 22, b: 25 }]);

      // Run round 2 team generation 20 times to test probability
      let repeatTeammatesTotal = 0;
      let totalTeammatePairs = 0;

      for (let run = 0; run < 20; run++) {
        const teamsR2 = buildTeamsFromPlayers(players, 4);
        for (const team of teamsR2) {
          for (let i = 0; i < team.players.length; i++) {
            for (let j = i + 1; j < team.players.length; j++) {
              totalTeammatePairs++;
              if (getTeammateCount(team.players[i], team.players[j]) > 0) {
                repeatTeammatesTotal++;
              }
            }
          }
        }
      }

      // With 12 players, repeat teammates should be 0 or close to 0 (far lower than random baseline ~20%)
      assert.equal(repeatTeammatesTotal, 0, `Expected 0 repeat teammates across 20 runs, got ${repeatTeammatesTotal}`);
    });

    it("should avoid matching players against each other who were already opponents when alternatives exist", () => {
      // 18 players: 9 men, 9 women across 6 teams (3 matches)
      const players = createMockPlayers(9, 9);

      // Simulate round 1
      const teamsR1 = buildTeamsFromPlayers(players, 6);
      const matchesR1 = [
        [teamsR1[0], teamsR1[1]],
        [teamsR1[2], teamsR1[3]],
        [teamsR1[4], teamsR1[5]]
      ];
      applyRoundScores(matchesR1, [{ a: 25, b: 20 }, { a: 22, b: 25 }, { a: 25, b: 23 }]);

      // Run round 2 team generation 20 times and count opponent repeats
      let repeatOpponentsTotal = 0;

      for (let run = 0; run < 20; run++) {
        const teamsR2 = buildTeamsFromPlayers(players, 6);
        for (let m = 0; m + 1 < teamsR2.length; m += 2) {
          const tA = teamsR2[m].players;
          const tB = teamsR2[m + 1].players;
          for (const pA of tA) {
            for (const pB of tB) {
              if (getOpponentCount(pA, pB) > 0) {
                repeatOpponentsTotal++;
              }
            }
          }
        }
      }

      // Over 20 runs (540 total opponent pairs evaluated), repeat opponents should be heavily minimized (< 25, vs ~94 in random)
      assert.ok(repeatOpponentsTotal <= 25, `Expected <= 25 repeat opponents across 20 runs with 18 players, got ${repeatOpponentsTotal}`);
    });

    it("should significantly minimize repeat teammates and repeat opponents over 4 consecutive tournament rounds", (t) => {
      const players = createMockPlayers(12, 12); // 24 players across 6 teams (4 players per team)
      let cumulativeTeammateRepeats = 0;
      let cumulativeOpponentRepeats = 0;

      for (let r = 1; r <= 4; r++) {
        const teams = buildTeamsFromPlayers(players, 6);
        const matches = [
          [teams[0], teams[1]],
          [teams[2], teams[3]],
          [teams[4], teams[5]]
        ];

        // Check repeats in current round
        let roundTeammateRepeats = 0;
        let roundOpponentRepeats = 0;

        for (const team of teams) {
          for (let i = 0; i < team.players.length; i++) {
            for (let j = i + 1; j < team.players.length; j++) {
              if (getTeammateCount(team.players[i], team.players[j]) > 0) {
                roundTeammateRepeats++;
              }
            }
          }
        }

        for (const [tA, tB] of matches) {
          for (const pA of tA.players) {
            for (const pB of tB.players) {
              if (getOpponentCount(pA, pB) > 0) {
                roundOpponentRepeats++;
              }
            }
          }
        }

        cumulativeTeammateRepeats += roundTeammateRepeats;
        cumulativeOpponentRepeats += roundOpponentRepeats;

        t.diagnostic(`Round ${r}: Teammate repeats = ${roundTeammateRepeats}, Opponent repeats = ${roundOpponentRepeats}`);

        // Apply scores to accumulate history
        applyRoundScores(matches, [{ a: 25, b: 20 }, { a: 25, b: 23 }, { a: 20, b: 25 }]);
      }

      // Teammates and opponent repeats should be minimized significantly (far below random baseline of ~40+ and ~70+)
      assert.ok(cumulativeTeammateRepeats <= 8, `Cumulative teammate repeats should be <= 8, got ${cumulativeTeammateRepeats}`);
      assert.ok(cumulativeOpponentRepeats <= 45, `Cumulative opponent repeats should be <= 45, got ${cumulativeOpponentRepeats}`);
    });

    it("should decay encounter penalties over elapsed rounds/matches using the decay factor", () => {
      // Encounter happened in round 1
      const historyEntry = { count: 1, lastRound: 1, rounds: [1] };

      // In round 2 (1 round elapsed): full weight (decayFactor^0 = 1.0)
      const effRound2 = getEncounterEffectiveCount(historyEntry, 2, 0.65);
      assert.equal(effRound2, 1.0);

      // In round 3 (2 rounds elapsed): weight is 0.65^1 = 0.65
      const effRound3 = getEncounterEffectiveCount(historyEntry, 3, 0.65);
      assert.equal(effRound3, 0.65);

      // In round 4 (3 rounds elapsed): weight is 0.65^2 = 0.4225
      const effRound4 = getEncounterEffectiveCount(historyEntry, 4, 0.65);
      assert.ok(Math.abs(effRound4 - 0.4225) < 1e-6);

      // Verify penalties decrease over time: Round 2 > Round 3 > Round 4
      const p1 = { name: "Alice", pastTeammates: { Bob: historyEntry } };
      const p2 = { name: "Bob", pastTeammates: { Alice: historyEntry } };

      const penR2 = getTeammatePenalty(p1, p2, 2, 0.65);
      const penR3 = getTeammatePenalty(p1, p2, 3, 0.65);
      const penR4 = getTeammatePenalty(p1, p2, 4, 0.65);

      assert.ok(penR2 > penR3, `Penalty in round 2 (${penR2}) must be higher than round 3 (${penR3})`);
      assert.ok(penR3 > penR4, `Penalty in round 3 (${penR3}) must be higher than round 4 (${penR4})`);
    });

    it("should prefer rematching with a player from an older round over a player from the most recent round", () => {
      // Player A played with Player B in round 1, and with Player C in round 3.
      // Now in round 4, if Player A must be matched with either B or C, matching with B should have much lower penalty.
      const playerA = {
        name: "A",
        gender: "M",
        pastTeammates: {
          B: { count: 1, lastRound: 1, rounds: [1] },
          C: { count: 1, lastRound: 3, rounds: [3] }
        }
      };
      const playerB = {
        name: "B",
        gender: "M",
        pastTeammates: { A: { count: 1, lastRound: 1, rounds: [1] } }
      };
      const playerC = {
        name: "C",
        gender: "M",
        pastTeammates: { A: { count: 1, lastRound: 3, rounds: [3] } }
      };

      const penaltyWithB = getTeammatePenalty(playerA, playerB, 4, 0.65);
      const penaltyWithC = getTeammatePenalty(playerA, playerC, 4, 0.65);

      assert.ok(penaltyWithC > penaltyWithB * 2, `Penalty with recent partner C (${penaltyWithC}) must be much higher than older partner B (${penaltyWithB})`);
    });

    it("should accept custom decayFactor option in buildTeamsFromPlayers", () => {
      const players = createMockPlayers(6, 6);
      // Custom factor passed as number or object
      const teams1 = buildTeamsFromPlayers(players, 4, 0.5);
      const teams2 = buildTeamsFromPlayers(players, 4, { decayFactor: 0.8, currentRound: 3 });

      assert.equal(teams1.length, 4);
      assert.equal(teams2.length, 4);
    });

    it("should track past fields in applyRoundScores and penalize repeating the same field", () => {
      const p1 = { name: "Alice", gender: "F", stars: 0, pointDiff: 0, gamesPlayed: 0 };
      const p2 = { name: "Bob", gender: "M", stars: 0, pointDiff: 0, gamesPlayed: 0 };
      const p3 = { name: "Charlie", gender: "M", stars: 0, pointDiff: 0, gamesPlayed: 0 };
      const p4 = { name: "Diana", gender: "F", stars: 0, pointDiff: 0, gamesPlayed: 0 };

      // Match 0 is on Field 1
      const team1 = { id: 1, players: [p1, p2] };
      const team2 = { id: 2, players: [p3, p4] };
      const matches = [[team1, team2]];

      applyRoundScores(matches, [{ a: 25, b: 20 }], 1);

      assert.equal(p1.lastField, 1);
      assert.equal(p2.lastField, 1);
      assert.equal(p3.lastField, 1);
      assert.equal(p4.lastField, 1);
      assert.equal(getFieldCount(p1, 1), 1);
      assert.equal(getFieldCount(p1, 2), 0);

      // Penalty on Field 1 should be > 0, while Field 2 should be 0
      const penF1 = getFieldPenalty(p1, 1, 2, 0.65);
      const penF2 = getFieldPenalty(p1, 2, 2, 0.65);
      assert.ok(penF1 > 0, "Field 1 penalty should be positive");
      assert.equal(penF2, 0, "Field 2 penalty should be 0");
    });

    it("should encourage players to rotate and play on different fields across rounds", (t) => {
      // 18 players across 6 teams (3 fields)
      const players = createMockPlayers(9, 9);
      const playerFieldHistory = {};
      players.forEach(p => playerFieldHistory[p.name] = []);

      for (let round = 1; round <= 4; round++) {
        const teams = buildTeamsFromPlayers(players, 6, { currentRound: round });
        const matches = [
          [teams[0], teams[1]],
          [teams[2], teams[3]],
          [teams[4], teams[5]]
        ];

        matches.forEach((m, i) => {
          const fieldNum = i + 1;
          m[0].players.forEach(p => playerFieldHistory[p.name].push(fieldNum));
          m[1].players.forEach(p => playerFieldHistory[p.name].push(fieldNum));
        });

        applyRoundScores(matches, [{ a: 25, b: 20 }, { a: 25, b: 23 }, { a: 20, b: 25 }], round);
      }

      // Check that across 4 rounds, players play on multiple distinct fields (average >= 2.0 out of 3)
      let sumDistinct = 0;
      players.forEach(p => {
        const distinct = new Set(playerFieldHistory[p.name]).size;
        sumDistinct += distinct;
      });
      const avgDistinct = sumDistinct / players.length;

      t.diagnostic(`Average distinct fields per player over 4 rounds: ${avgDistinct.toFixed(2)}`);
      assert.ok(avgDistinct >= 2.0, `Expected average distinct fields >= 2.0, got ${avgDistinct}`);
    });
  });
});
