const hour = 60 * 60 * 1000;

export function matchEventPhoto(metadata, games) {
  const capture = metadata?.DateTimeOriginal?.trim?.();
  const parts = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}:\d{2}:\d{2})$/.exec(capture);
  if (!parts) return null;

  const [, year, month, day, time] = parts;
  const date = `${year}-${month}-${day}`;
  const clock = `${date}T${time}`;
  const wallTime = Date.parse(clock + 'Z');
  if (!Number.isFinite(wallTime) || new Date(wallTime).toISOString().slice(0, 19) !== clock) return null;

  const offset = metadata.OffsetTimeOriginal?.trim?.();
  const candidates = games.filter(game => {
    if (!game.kickoffAt) return game.date === date;
    const venueOffset = game.kickoffAt.slice(-6);
    const taken = Date.parse(clock + (/^[+-]\d{2}:\d{2}$/.test(offset) ? offset : venueOffset));
    const kickoff = Date.parse(game.kickoffAt);
    const end = game.endedAt ? Date.parse(game.endedAt) : kickoff + 3.5 * hour;
    return taken >= kickoff - 2 * hour && taken <= end + 2 * hour;
  });
  return candidates.length === 1 ? candidates[0].id : null;
}
