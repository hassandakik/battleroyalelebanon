// Free profile progression. Settlement calls award inside the rank transaction.
export const dayMs = 86_400_000
export const seasonDays = 28
const outfits = [['Coast', 120, 0], ['Dune', 280, 0], ['Orchard', 500, 5]]
const missions = [
  ['played', 'Finish 2 ranked matches', 2],
  ['kills', 'Earn 5 ranked eliminations', 5],
  ['wins', 'Win a ranked match', 1]
]
export const epoch = Date.UTC(2026, 11, 28) / dayMs

export function battlePass(db, clock) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS daily_pass(
      player INTEGER PRIMARY KEY REFERENCES players(id),
      day INTEGER NOT NULL, played INTEGER NOT NULL, kills INTEGER NOT NULL, wins INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS season_pass(
      player INTEGER PRIMARY KEY REFERENCES players(id),
      season INTEGER NOT NULL, xp INTEGER NOT NULL, wins INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS outfits(
      player INTEGER REFERENCES players(id), name TEXT NOT NULL, PRIMARY KEY(player,name));
    CREATE TABLE IF NOT EXISTS equipped_outfit(
      player INTEGER PRIMARY KEY REFERENCES players(id), name TEXT NOT NULL);
  `)
  const daily = db.prepare('SELECT * FROM daily_pass WHERE player=?')
  const seasonal = db.prepare('SELECT * FROM season_pass WHERE player=?')
  const unlocked = db.prepare('SELECT name FROM outfits WHERE player=?')
  const equipped = db.prepare('SELECT name FROM equipped_outfit WHERE player=?')
  const dailyWrite = db.prepare('INSERT OR REPLACE INTO daily_pass VALUES(?,?,?,?,?)')
  const seasonWrite = db.prepare('INSERT OR REPLACE INTO season_pass VALUES(?,?,?,?)')
  const unlock = db.prepare('INSERT OR IGNORE INTO outfits VALUES(?,?)')
  const equipWrite = db.prepare('INSERT OR REPLACE INTO equipped_outfit VALUES(?,?)')
  const outfit = id => equipped.get(id)?.name || 'Cedar'
  function calendar() {
    const day = Math.floor(clock() / dayMs)
    const season = Math.max(0, Math.floor((day - epoch) / seasonDays))
    return {day, season}
  }
  return {
    outfit,
    view(id) {
      const {day, season} = calendar()
      const row = daily.get(id), pass = seasonal.get(id)
      const owned = new Set(unlocked.all(id).map(row => row.name))
      return {
        ends: (epoch + (season + 1) * seasonDays) * dayMs,
        resets: (day + 1) * dayMs,
        xp: pass?.season === season ? pass.xp : 0,
        wins: pass?.season === season ? pass.wins : 0,
        outfit: outfit(id),
        missions: missions.map(([key, label, goal]) => ({
          label, goal, progress: row?.day === day ? Math.min(goal, row[key]) : 0
        })),
        outfits: outfits.map(([name, xp, wins]) => ({name, xp, wins, owned: owned.has(name)}))
      }
    },
    equip(id, name) {
      if (name !== 'Cedar' && !unlocked.all(id).some(row => row.name === name)) {
        throw Error('Outfit is locked')
      }
      equipWrite.run(id, name)
    },
    award(id, kills, wins, matchXP, timestamp) {
      const day = Math.floor(timestamp / dayMs)
      const season = Math.max(0, Math.floor((day - epoch) / seasonDays))
      const oldDaily = daily.get(id), oldSeason = seasonal.get(id)
      let bonus = 0
      if (!oldDaily || oldDaily.day <= day) {
        const previous = oldDaily?.day === day ? oldDaily : {played: 0, kills: 0, wins: 0}
        const next = {played: previous.played + 1, kills: previous.kills + kills, wins: previous.wins + wins}
        for (const [key, , goal] of missions) {
          if (previous[key] < goal && next[key] >= goal) bonus += 40
        }
        dailyWrite.run(id, day, next.played, next.kills, next.wins)
      }
      if (oldSeason?.season > season) return
      const xp = (oldSeason?.season === season ? oldSeason.xp : 0) + matchXP + bonus
      const totalWins = (oldSeason?.season === season ? oldSeason.wins : 0) + wins
      seasonWrite.run(id, season, xp, totalWins)
      for (const [name, goal, winGoal] of outfits) {
        if (xp >= goal && totalWins >= winGoal) unlock.run(id, name)
      }
    }
  }
}
