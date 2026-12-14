import { describe,expect,it } from "vitest";
import { bankConsentIssue, interviewBankWriteAllowed, interviewResponseWriteAllowed } from "@/lib/auth/interview";
import { PARENT_STUDENT_PAIRS } from "@/lib/interview/list-profile";
import { ANSWER_STATES, ESSAY_TAGS, STUDENT_QUESTIONS, PARENT_QUESTIONS, familyVisibleEntries, orderedPriorities, questionFor, type BankEntry } from "@/lib/interview/template";
describe("interview template and consent",()=>{
 it("asks each current question once, in exactly one stage, with a college-list stage 1",()=>{
  expect(STUDENT_QUESTIONS).toHaveLength(69);
  expect(new Set(STUDENT_QUESTIONS.map(q=>q.key)).size).toBe(69);
  expect(STUDENT_QUESTIONS.every(q=>[1,2,3].includes(q.stage))).toBe(true);
  expect(STUDENT_QUESTIONS.filter(q=>q.stage===1).every(q=>q.key.startsWith("LIST_")&&q.version===3)).toBe(true);
  expect(questionFor("A5","student")?.stage).toBe(3);
  expect(questionFor("H6","student")?.stage).toBe(2);
  expect(questionFor("I2","student")?.stage).toBe(2);
  // Stage 2 gathers essay material: every question is open text with an essay tag.
  const stage2=STUDENT_QUESTIONS.filter(q=>q.stage===2);
  expect(stage2).toHaveLength(36);
  expect(stage2.every(q=>q.format==="text"&&ESSAY_TAGS[q.key]?.length>0)).toBe(true);
  expect(Object.keys(ESSAY_TAGS).sort()).toEqual(stage2.map(q=>q.key).sort());
  expect(questionFor("I3","student")).toMatchObject({stage:2,section:"D",version:4});
  expect(questionFor("B8","student")?.branch).toEqual({question:"LIST_MAJOR_STATUS",options:["set","few"]});
  // Stage 3 covers review and boundaries; the boundary questions are choices.
  expect(STUDENT_QUESTIONS.filter(q=>q.stage===3).map(q=>[q.key,q.format])).toEqual([["A5","text"],["I4","text"],["J5","multi"],["J7","single"],["J8","single"],["J6","text"]]);
  // Only stage 1 carries the "how much it matters" scale.
  expect(STUDENT_QUESTIONS.filter(q=>q.stage>1).every(q=>!q.criterion)).toBe(true);
  for(const [key,version] of [["B4",2],["B6",3],["E2",2],["E6",2],["G5",3],["H3",3]] as const){
   expect(questionFor(key,"student")).toBeUndefined();
   expect(questionFor(key,"student",version)?.key).toBe(key);
  }
  // Retired questions stay readable at their released version only.
  for(const key of ["A1","P1","FIT_FRIDAY","B1","B2","B3","C6","G6"]){
   expect(questionFor(key,"student")).toBeUndefined();
   expect(questionFor(key,"student",2)?.key).toBe(key);
  }
 });
 it("keeps parent questions independent from student responses",()=>{
  expect(PARENT_QUESTIONS.map(q=>q.key)).toEqual(["R1","R9","R11","R10","R12","R2","R3","R4","R6","R5","R7","R13","R14","R8"]);
  expect(PARENT_QUESTIONS.map(q=>q.stage)).toEqual([1,1,1,1,1,1,1,2,2,2,3,3,3,3]);
  // An earlier parent answer keeps the prompt it responded to.
  expect(questionFor("R1","parent",2)?.format).toBe("text");
  expect(questionFor("R1","parent")).toMatchObject({version:4,format:"rank"});
  // A mirrored parent question offers the same choices as the student's.
  for(const [parentKey,studentKey] of PARENT_STUDENT_PAIRS.map(p=>[p[0],p[1]])){
   const parent=questionFor(parentKey,"parent")!.options!.map(o=>o.id),student=questionFor(studentKey,"student")!.options!.map(o=>o.id);
   // Cost keeps one voice-specific last option each ("discuss privately" / "ask my parents").
   expect(parent.filter(id=>!student.includes(id))).toEqual(parentKey==="R9"?["discuss"]:[]);
  }
  expect(questionFor("R1","student")).toBeUndefined();
  expect(questionFor("A1","parent")).toBeUndefined();
  expect(ANSWER_STATES).toEqual(["answered","unsure","skip","discuss","deferred","declined"]);
 });
 it("accepts partially undecided priorities but rejects duplicates and unknown choices",()=>{
  expect(orderedPriorities(["Cost and financial aid","","Community and belonging"])).toBe("Cost and financial aid\n\nCommunity and belonging");
  expect(orderedPriorities(["","Cost and financial aid",""])).toBe("\nCost and financial aid");
  expect(orderedPriorities(["","",""])).toBe("");
  expect(orderedPriorities(["Academic programs","Academic programs",""])).toBeNull();
  expect(orderedPriorities(["Unrecognized factor"])).toBeNull();
 });
 it.each([
  ["student","own_student",true],["student","none",false],["parent_guardian","family_parent",false],
  ["counselor","assigned_staff",true],["counselor","unassigned_staff",false],["read_only_staff","firm_staff",false],
  ["firm_owner","firm_staff",true],
 ])("limits bank writes for %s / %s",(role,relationship,expected)=>{
  expect(interviewBankWriteAllowed(String(role),String(relationship))).toBe(expected);
 });
 it.each([
  ["student","own_student",true],["parent_guardian","family_parent",true],["parent_guardian","none",false],
  ["counselor","assigned_staff",false],["firm_owner","firm_staff",false],
 ])("reserves original response edits for their respondent: %s / %s",(role,relationship,expected)=>{
  expect(interviewResponseWriteAllowed(String(role),String(relationship))).toBe(expected);
 });
 it("does not let staff confirm or expand family sharing even without database RLS",()=>{
  expect(bankConsentIssue("counselor",{audience:"family",reviewState:"draft"})).toBe("Student chooses family sharing");
  expect(bankConsentIssue("firm_owner",{audience:"counselor",reviewState:"confirmed"})).toBe("Student confirms revised stories and narratives");
  expect(bankConsentIssue("counselor",{audience:"family",reviewState:"draft"},{audience:"counselor"})).toBe("Student chooses family sharing");
  expect(bankConsentIssue("counselor",{audience:"family",reviewState:"draft"},{audience:"family"})).toBeNull();
  expect(bankConsentIssue("student",{audience:"family",reviewState:"confirmed"})).toBeNull();
 });
 it("withdraws a parent narrative when any supporting story is no longer family-shared",()=>{
  const entry=(id:string,kind:string,audience:string,story_ids:string[]=[])=>({id,kind,audience,story_ids,review_state:"confirmed"}) as BankEntry;
  const shared=entry("shared","story","family"),privateStory=entry("private","story","counselor");
  const visible=entry("visible","narrative","family",["shared"]),hidden=entry("hidden","narrative","family",["shared","private"]);
  expect(familyVisibleEntries([shared,privateStory,visible,hidden,entry("empty","narrative","family")]).map(e=>e.id)).toEqual(["shared","visible"]);
  expect(familyVisibleEntries([{...shared,audience:"counselor"},visible])).toEqual([]);
  expect(familyVisibleEntries([{...shared,review_state:"draft"},visible])).toEqual([]);
 });
});
