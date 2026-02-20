export type CourseId = string;
export type ModuleId = string;
export type ActivityId = string;

export type ActivityType = "reflection" | "quiz" | "checklist" | "upload" | "mode_activity";

export type ModeKey = "thought_partner" | "tutor" | "evaluator" | "tool" | "simulator";

export type ModeScenario = {
  id: string;
  text: string;
  correctMode: ModeKey;
  why: string;
};

export type QuizQuestion = {
  id: string;
  prompt: string;
  choices: string[];
  correctChoiceIndex: number;
  explanation?: string;
};

export type ChecklistItem = {
  id: string;
  label: string;
};

export type ActivityRubric =
  | {
      kind: "quiz";
      passingScorePercent: number;
      questions: QuizQuestion[];
    }
  | {
      kind: "reflection";
      minChars: number;
      passing: "submitted";
    }
  | {
      kind: "checklist";
      requiredItemIds: string[];
    }
  | {
      kind: "upload";
      passing: "uploaded";
    }
  | {
      kind: "mode_activity";
      passingScorePercent: number;
      promptMinScore: number;
      scenarios: ModeScenario[];
    };

export type ActivityContent = {
  id: ActivityId;
  type: ActivityType;
  title: string;
  prompt: string;
  rubric: ActivityRubric;
};

export type ModuleContent = {
  id: ModuleId;
  title: string;
  summary: string;
  activities: ActivityContent[];
};

export type CertificateRequirements = {
  // Minimum completion percent across modules/activities in this course.
  minCompletionPercent: number;
  // Minimum average score across scored activities (0-100).
  minAverageScore: number;
  // Activities that must be passed to earn a certificate.
  requiredActivityIds: ActivityId[];
};

export type CourseContent = {
  id: CourseId;
  slug: string;
  title: string;
  description: string;
  version: string;
  modules: ModuleContent[];
  certificateRequirements: CertificateRequirements;
};

export type CourseCatalog = {
  version: string;
  courses: Array<Pick<CourseContent, "id" | "slug" | "title" | "description" | "version">>;
};
