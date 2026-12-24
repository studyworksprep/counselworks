// These short guides describe the publisher’s main U.S. undergraduate list.
// Program lists, subject-specific awards and earlier editions can differ.
export const rankingProviders = {
  usnews: {
    name: "U.S. News",
    method: "Best Colleges groups schools by mission and region. Graduation, retention, economic mobility and earnings carry much of the weight. Check which group or program the college cites.",
    methodology: "https://www.prnewswire.com/news-releases/mit-claims-no-1-spot-in-us-news-2027-best-colleges-rankings-302885278.html",
  },
  niche: {
    name: "Niche",
    method: "Niche combines federal data with student and alumni reviews. Academics and value weigh most in its overall college list. The mix changes for individual majors.",
    methodology: "https://www.niche.com/colleges/rankings/methodology/best-colleges/",
  },
  forbes: {
    name: "Forbes",
    method: "Forbes looks at what students gain from college. It considers graduation, debt and earnings alongside alumni achievements such as leadership roles and awards.",
    methodology: "https://www.forbes.com/sites/lisachambers/2026/09/10/how-we-rank-americas-best-colleges/",
  },
  princeton: {
    name: "The Princeton Review",
    method: "Students answer survey questions about their college. Each list reflects a particular experience, such as classroom discussion or campus life. Read the question behind the list.",
    methodology: "https://www.princetonreview.com/college-rankings/ranking-methodology",
  },
  money: {
    name: "Money",
    method: "Money groups colleges into star ratings based on affordability, educational quality and outcomes. Schools with the same rating can differ in cost after aid and student debt.",
    methodology: "https://money.com/best-colleges/methodology/",
  },
  time: {
    name: "TIME",
    method: "For America’s Best Colleges, TIME and Statista emphasize student outcomes. They also consider the learning environment and how well the college attracts students.",
    methodology: "https://time.com/article/2026/08/25/americas-best-colleges-2027-methodology/",
  },
} as const;

export type RankingProvider = keyof typeof rankingProviders;

// Only approved, campus-verified links and controlled topic labels cross
// into the portal. Keep the review evidence and numeric positions private.
export type UniversityRankingLink = {
  unitId: number;
  provider: RankingProvider;
  edition: number;
  url: string;
  checkedAt: string;
  topics?: string[];
};
