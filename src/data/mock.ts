export type MatchStat = {
  label: string;
  value: string;
};

export type Tip = {
  title: string;
  description: string;
};

export type MatchData = {
  id: string;
  result: "Win" | "Loss";
  hero: string;
  stats: MatchStat[];
  items: string[];
  neutralTime: string;
  artifactTime: string;
  levelBreakpoints: string[];
  tips: Tip[];
};

export const mockMatch: MatchData = {
  id: "7123456789",
  result: "Loss",
  hero: "Hoodwink",
  stats: [
    { label: "NET", value: "13.6k" },
    { label: "LVL", value: "20" },
    { label: "K/D/A", value: "8/20/20" },
    { label: "LH/DN", value: "92/2" },
    { label: "GPM/XPM", value: "490/829" },
    { label: "HD/TD/HH", value: "22300/635/532" },
  ],
  items: ["12:9", "4:35", "19:37", "22:40", "24:27"],
  neutralTime: "12:00",
  artifactTime: "27:30",
  levelBreakpoints: ["0:20", "1:45", "3:10", "6:00"],
  tips: [
    {
      title: "Hit 60 CS @10",
      description: "You hit 57. Pull small at 3/5 and secure range creeps.",
    },
    {
      title: "Respect missing mid",
      description: "Farm triangle near tier 2 when mid is off map.",
    },
    {
      title: "BKB timing",
      description: "Prioritize BKB by 19–21 to survive key fights.",
    },
    {
      title: "Stack once by 7:00",
      description:
        "No stacks recorded by 7:00. Ping and ask support or self-stack pull-through.",
    },
    {
      title: "Ward lane choke",
      description:
        "Place observer at river ramp minute 2 to spot rotations; you died twice crossing.",
    },
    {
      title: "Glyph wave control",
      description:
        "Use glyph on catapult wave at 10 to secure plate + 2 waves safely.",
    },
  ],
};


