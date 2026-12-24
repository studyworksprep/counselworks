// Guidance sits alongside the released Stage 1 wording. Keep this module small
// enough for the interview client. Campus data and scoring stay on the server.
export const collegeGuidance: Partial<Record<string, string>> = {
  LIST_FIELDS: "Choose fields you’d consider studying. Explore checks each one against reported bachelor’s programs.",
  LIST_DIRECT_ADMIT: "Save this for application research. How you enter a major never changes your Explore match.",
  LIST_CLASSES: "Picture a small class with fewer than 20 students and a lecture with 50 or more. Which mix would you enjoy?",
  LIST_INTENSITY: "Think about a typical week. How much time do you want for interests outside class?",
  LIST_SIZE: "Count all undergraduates across class years. Graduate students are counted separately.",
  LIST_SETTING: "Picture the area around campus. A big city has at least 250,000 residents.",
  LIST_DISTANCE: "Think door to door, including the trip to and from the airport.",
  LIST_WEATHER: "Explore estimates climate by state. Check local conditions if weather is a deal-breaker.",
  LIST_SATURDAY: "Think of an ordinary weekend. A campus event can tell you what’s available, but the social atmosphere is worth exploring in person.",
  LIST_HOUSING: "Check which years the college guarantees housing and whether you can choose to live off campus.",
  LIST_ACTIVITIES: "Choose activities you’d like to try. A group’s listing gives you a starting point for research.",
  LIST_COST: "A $50,000 year with $20,000 in grants and scholarships has a $30,000 net price. Loans still have to be repaid.",
  LIST_DEALBREAKERS: "Your counselor can review this note with you. Explore won’t automatically filter schools based on written answers.",
};

export const priorityImpact: Record<string, string> = {
  academics: "Explore weighs the majors you chose and your preferred mix of class sizes.",
  social: "Reported activities can help you find things to do. Campus culture takes a closer look.",
  location: "Explore weighs your preferred regions, campus settings and approximate climate.",
  size: "Explore compares undergraduate enrollment with the sizes you chose.",
  cost: "Explore can compare reported prices and aid. Your family’s actual cost may differ.",
  sports: "Check teams, divisions and game-day traditions with each school.",
  reputation: "Reputation guides your research and adds no points. Compare the college’s overall standing with evidence about your specific program.",
  career: "Explore weighs graduation rates and median earnings ten years after college entry.",
  support: "Review specific services and access with each college and your counselor.",
};

// A rank is a position in a compact list. Removing a choice moves later
// choices up immediately so the saved order always matches the visible order.
export function updatePriority(current: readonly string[], index: number, choice: string) {
  const next = [...current];
  if (index < 0 || index > current.length || index >= 3) return next;
  if (!choice) {
    next.splice(index, 1);
  } else {
    const previous = current.indexOf(choice);
    if (previous === -1) next[index] = choice;
    else if (index < current.length) [next[previous], next[index]] = [current[index], choice];
  }
  return next;
}
