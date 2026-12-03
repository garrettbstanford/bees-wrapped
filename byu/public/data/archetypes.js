// Donor archetypes: working hypotheses about why people support BYU Athletics. A donor's profile holds a weight
// (0 to 1) per archetype, and one donor usually fits several. The sections in ../sections.js score themselves
// against these weights. Motivation is never inferred from wealth or gift size, and recognition preferences are
// kept separately on the donor record.
export const ARCHETYPES = {
  lifelong:      { name: 'Lifelong Cougar',                  motivation: 'BYU is part of their identity; they want to give back.',
                   emphasis: 'Years of support, personal memories, favorite teams and recognition of loyalty.' },
  competitive:   { name: 'Competitive major donor',          motivation: 'Wants BYU to compete and win.',
                   emphasis: 'Program progress, what their funds provide, coach insights and future goals.' },
  athleteFirst:  { name: 'Athlete-first donor',              motivation: 'Wants student-athletes to succeed in school and life.',
                   emphasis: 'Athlete stories, education, graduation, service and life after sport.' },
  mission:       { name: 'Mission-driven donor',             motivation: 'Cares about BYU’s faith and university mission.',
                   emphasis: 'Stories of character and service, and how athletes represent BYU.' },
  legacy:        { name: 'Family or legacy donor',           motivation: 'Wants to honor someone or continue a family tradition.',
                   emphasis: 'Family history, named scholarships, memories and a keepsake to share.' },
  formerAthlete: { name: 'Former athlete',                   motivation: 'Wants current athletes to have what they once had.',
                   emphasis: 'Then-and-now moments, their former team and familiar places.' },
  connection:    { name: 'Connection-driven donor',          motivation: 'Values relationships and proximity to the program.',
                   emphasis: 'Event memories, behind-the-scenes content and messages from people they know.' },
  community:     { name: 'Community-minded business owner',  motivation: 'Wants their business to support BYU and its community.',
                   emphasis: 'Company recognition when permitted, community stories and content to share with employees.' },
  sponsor:       { name: 'Corporate sponsor',                motivation: 'Expects business results from a paid partnership.',
                   emphasis: 'Verified campaign results, activation performance, exposure and hospitality use.' },
  institutional: { name: 'Foundation or institutional funder', motivation: 'Supports a defined purpose and needs reporting.',
                   emphasis: 'Progress against agreed goals, funded outcomes and supporting reports.' },
};
