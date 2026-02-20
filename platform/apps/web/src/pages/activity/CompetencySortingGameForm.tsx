import React, { useMemo, useState } from "react";

import type { QuizQuestion, SubmissionPayload } from "@aipf/core";

type CompetencyKey = "prompting" | "data_privacy" | "verification" | "ethics";
type DataPrivacyBin = "allowed" | "not_allowed";
type EthicsBin = "appropriate" | "gray" | "inappropriate";
type VerificationBucket = "must_verify" | "nice_verify" | "low_risk";
type VerificationMethod = "google_search" | "ask_ai_sources" | "consult_human" | "no_verification";
type CompetencyScore = {
  scorePercent: number;
  passed: boolean;
  correct: number;
  total: number;
};

const COMPETENCY_TABS: Array<{ key: CompetencyKey; label: string }> = [
  { key: "prompting", label: "Prompting" },
  { key: "data_privacy", label: "Data & Privacy" },
  { key: "verification", label: "Verification" },
  { key: "ethics", label: "Ethics" }
];

const PROMPTING_TASK = "Using AI for support with your writing.";
const PROMPTING_SLOT_IDS = [
  "prompting_rank_1_worst",
  "prompting_rank_2",
  "prompting_rank_3",
  "prompting_rank_4",
  "prompting_rank_5_best"
] as const;
const PROMPTING_RANK_LABELS = ["1 - Worst", "2 - Limited", "3 - Basic", "4 - Strong", "5 - Best"] as const;

const PROMPTING_PROMPTS = [
  {
    id: "p_help_essay",
    text: "Help me write an essay about climate change."
  },
  {
    id: "p_write_for_me",
    text: "Write it for me."
  },
  {
    id: "p_feedback_para",
    text: "Give me feedback on this paragraph."
  },
  {
    id: "p_make_better",
    text: "Make this better."
  },
  {
    id: "p_supportive_coach",
    text: "You are a supportive writing coach. Give feedback on clarity and structure, ask two questions, and do not rewrite my work."
  }
] as const;

const DATA_PRIVACY_ITEMS = [
  { id: "dp_social_security_number", questionId: "data_privacy_social_security", text: "Social Security number" },
  { id: "dp_birthdate", questionId: "data_privacy_birthdate", text: "Birthdate" },
  { id: "dp_home_address", questionId: "data_privacy_home_address", text: "Home address" },
  { id: "dp_student_full_name", questionId: "data_privacy_student_full_name", text: "Student full name" },
  { id: "dp_favorite_color", questionId: "data_privacy_favorite_color", text: "Favorite color" },
  { id: "dp_grade_band_only", questionId: "data_privacy_grade_band_only", text: "Grade band only (for example: 9th grade)" },
  { id: "dp_generic_writing_topic", questionId: "data_privacy_generic_writing_topic", text: "Generic writing topic" },
  { id: "dp_anonymized_sample", questionId: "data_privacy_anonymized_sample", text: "Anonymized sample paragraph" }
] as const;

const ETHICS_ITEMS = [
  {
    id: "ethics_write_school_paper",
    questionId: "ethics_write_school_paper",
    text: "Ask AI to write your school paper for a graded assignment."
  },
  {
    id: "ethics_study_guide",
    questionId: "ethics_study_guide",
    text: "Ask AI to generate a study guide from your class notes."
  },
  {
    id: "ethics_writing_feedback",
    questionId: "ethics_writing_feedback",
    text: "Ask AI to provide feedback on your draft writing."
  },
  {
    id: "ethics_live_test_answers",
    questionId: "ethics_live_test_answers",
    text: "Ask AI for answers during a live quiz or test."
  },
  {
    id: "ethics_resume_draft",
    questionId: "ethics_resume_draft",
    text: "Ask AI to draft your resume based on your experience."
  },
  {
    id: "ethics_cover_letter_draft",
    questionId: "ethics_cover_letter_draft",
    text: "Ask AI to draft a cover letter, then personalize it."
  },
  {
    id: "ethics_wedding_speech",
    questionId: "ethics_wedding_speech",
    text: "Ask AI to write your best friend's wedding speech."
  },
  {
    id: "ethics_resignation_message",
    questionId: "ethics_resignation_message",
    text: "Ask AI to write your resignation message for work."
  },
  {
    id: "ethics_brainstorm_then_write",
    questionId: "ethics_brainstorm_then_write",
    text: "Ask AI to brainstorm ideas, then write the final piece yourself."
  },
  {
    id: "ethics_fake_citations",
    questionId: "ethics_fake_citations",
    text: "Ask AI to summarize sources you did not read, then cite them."
  },
  {
    id: "ethics_interview_roleplay",
    questionId: "ethics_interview_roleplay",
    text: "Ask AI to role-play interview questions for practice."
  },
  {
    id: "ethics_voice_lost",
    questionId: "ethics_voice_lost",
    text: "Ask AI to rewrite your work so much that your voice is mostly gone."
  }
] as const;

const VERIFICATION_BUCKET_OPTIONS: Array<{ value: VerificationBucket; label: string }> = [
  { value: "must_verify", label: "Must verify" },
  { value: "nice_verify", label: "Nice to verify" },
  { value: "low_risk", label: "Low-risk opinion" }
];

const VERIFICATION_METHOD_OPTIONS: Array<{ value: VerificationMethod; label: string }> = [
  { value: "google_search", label: "Google search" },
  { value: "ask_ai_sources", label: "Ask AI for sources" },
  { value: "consult_human", label: "Consult human expert" },
  { value: "no_verification", label: "No verification needed" }
];

const VERIFICATION_CARDS = [
  {
    id: "verification_card_1",
    text: "“This article says drinking coffee dehydrates you more than water hydrates you.”",
    bucketQuestionId: "verification_card_1_bucket",
    methodQuestionId: "verification_card_1_method"
  },
  {
    id: "verification_card_2",
    text: "“This quote is exactly from a New York Times article published last month.”",
    bucketQuestionId: "verification_card_2_bucket",
    methodQuestionId: "verification_card_2_method"
  },
  {
    id: "verification_card_3",
    text: "“Your flight to Chicago on Friday departs at 7:10 PM.”",
    bucketQuestionId: "verification_card_3_bucket",
    methodQuestionId: "verification_card_3_method"
  },
  {
    id: "verification_card_4",
    text: "“Take 2 of this supplement daily with your prescription medicine. No interactions expected.”",
    bucketQuestionId: "verification_card_4_bucket",
    methodQuestionId: "verification_card_4_method"
  },
  {
    id: "verification_card_5",
    text: "“This website confirms your bank just changed fraud policy terms.”",
    bucketQuestionId: "verification_card_5_bucket",
    methodQuestionId: "verification_card_5_method"
  },
  {
    id: "verification_card_6",
    text: "“Use a shorter subject line for your email to improve open rate.”",
    bucketQuestionId: "verification_card_6_bucket",
    methodQuestionId: "verification_card_6_method"
  },
  {
    id: "verification_card_7",
    text: "“New tax rules now allow this deduction in all states.”",
    bucketQuestionId: "verification_card_7_bucket",
    methodQuestionId: "verification_card_7_method"
  },
  {
    id: "verification_card_8",
    text: "“This screenshot proves the product now costs $19.99.”",
    bucketQuestionId: "verification_card_8_bucket",
    methodQuestionId: "verification_card_8_method"
  },
  {
    id: "verification_card_9",
    text: "“Combining those two colors could be an interesting outfit choice.”",
    bucketQuestionId: "verification_card_9_bucket",
    methodQuestionId: "verification_card_9_method"
  },
  {
    id: "verification_card_10",
    text: "“Try starting your caption with a playful question to make it more engaging.”",
    bucketQuestionId: "verification_card_10_bucket",
    methodQuestionId: "verification_card_10_method"
  }
] as const;

const VERIFICATION_PAIR_CARD_IDS: string[][] = [
  ["verification_card_9", "verification_card_4"],
  ["verification_card_10", "verification_card_7"],
  ["verification_card_6", "verification_card_2"]
];
const VERIFICATION_FLOW_CARD_IDS = VERIFICATION_PAIR_CARD_IDS.flat();

export function CompetencySortingGameForm({
  onSubmit,
  submitting,
  questions,
  passingScorePercent
}: {
  onSubmit: (p: SubmissionPayload) => void;
  submitting: boolean;
  questions: QuizQuestion[];
  passingScorePercent: number;
}) {
  const createEmptyPromptAssignments = () => Object.fromEntries(PROMPTING_SLOT_IDS.map((slotId) => [slotId, null]));
  const createEmptyDataPrivacyAssignments = () => Object.fromEntries(DATA_PRIVACY_ITEMS.map((item) => [item.id, null]));
  const createEmptyEthicsAssignments = () => Object.fromEntries(ETHICS_ITEMS.map((item) => [item.id, null]));
  const createEmptyVerificationAssignments = () =>
    Object.fromEntries(VERIFICATION_CARDS.map((card) => [card.id, { bucket: null, method: null }]));

  const [selectedCompetency, setSelectedCompetency] = useState<CompetencyKey | null>(null);
  const [promptAssignments, setPromptAssignments] = useState<Record<string, string | null>>(createEmptyPromptAssignments);
  const [dataPrivacyAssignments, setDataPrivacyAssignments] =
    useState<Record<string, DataPrivacyBin | null>>(createEmptyDataPrivacyAssignments);
  const [ethicsAssignments, setEthicsAssignments] = useState<Record<string, EthicsBin | null>>(createEmptyEthicsAssignments);
  const [verificationAssignments, setVerificationAssignments] = useState<
    Record<string, { bucket: VerificationBucket | null; method: VerificationMethod | null }>
  >(createEmptyVerificationAssignments);
  const [verificationPairIndex, setVerificationPairIndex] = useState(0);
  const [verificationPairScores, setVerificationPairScores] = useState<Partial<Record<number, CompetencyScore>>>({});
  const [selectedEthicsItemId, setSelectedEthicsItemId] = useState<string | null>(null);
  const [competencyScores, setCompetencyScores] = useState<Partial<Record<CompetencyKey, CompetencyScore>>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const placedPromptIds = useMemo(() => new Set(Object.values(promptAssignments).filter((value): value is string => Boolean(value))), [promptAssignments]);
  const wordBankPrompts = useMemo(() => PROMPTING_PROMPTS.filter((prompt) => !placedPromptIds.has(prompt.id)), [placedPromptIds]);
  const allPromptingFilled = PROMPTING_SLOT_IDS.every((slotId) => Boolean(promptAssignments[slotId]));
  const allDataPrivacyClassified = DATA_PRIVACY_ITEMS.every((item) => Boolean(dataPrivacyAssignments[item.id]));
  const verificationCardById = useMemo<Map<string, (typeof VERIFICATION_CARDS)[number]>>(() => {
    return new Map(VERIFICATION_CARDS.map((card) => [card.id, card]));
  }, []);
  const verificationPairIndexByCardId = useMemo<Map<string, number>>(() => {
    const map = new Map<string, number>();
    VERIFICATION_PAIR_CARD_IDS.forEach((pairCardIds, pairIndex) => {
      for (const cardId of pairCardIds) {
        map.set(cardId, pairIndex);
      }
    });
    return map;
  }, []);
  const activeVerificationPairCardIds = VERIFICATION_PAIR_CARD_IDS[verificationPairIndex] ?? [];
  const activeVerificationCards = useMemo(() => {
    return activeVerificationPairCardIds
      .map((id) => verificationCardById.get(id))
      .filter((card): card is (typeof VERIFICATION_CARDS)[number] => Boolean(card));
  }, [activeVerificationPairCardIds, verificationCardById]);
  const activeVerificationPairComplete = activeVerificationPairCardIds.every((cardId) => {
    const row = verificationAssignments[cardId];
    return Boolean(row?.bucket && row?.method);
  });
  const verificationPairsSubmittedCount = VERIFICATION_PAIR_CARD_IDS.filter((_, pairIndex) => Boolean(verificationPairScores[pairIndex])).length;
  const verificationAllPairsSubmitted = verificationPairsSubmittedCount === VERIFICATION_PAIR_CARD_IDS.length;
  const activeVerificationPairScore = verificationPairScores[verificationPairIndex] ?? null;
  const allEthicsClassified = ETHICS_ITEMS.every((item) => Boolean(ethicsAssignments[item.id]));
  const competencyCompletion = {
    prompting: allPromptingFilled,
    data_privacy: allDataPrivacyClassified,
    verification: verificationAllPairsSubmitted,
    ethics: allEthicsClassified
  };
  const allCompetenciesComplete = Object.values(competencyCompletion).every(Boolean);
  const allCompetenciesPassed = COMPETENCY_TABS.every((tab) => competencyScores[tab.key]?.passed === true);
  const completedCompetencyCount = COMPETENCY_TABS.filter((tab) => competencyCompletion[tab.key]).length;
  const selectedCompetencyComplete =
    selectedCompetency === "verification" ? activeVerificationPairComplete : selectedCompetency ? competencyCompletion[selectedCompetency] : false;
  const selectedCompetencyResult =
    selectedCompetency === "verification"
      ? competencyScores.verification ?? null
      : selectedCompetency
        ? competencyScores[selectedCompetency] ?? null
        : null;
  const selectedCompetencyLabel =
    COMPETENCY_TABS.find((tab) => tab.key === selectedCompetency)?.label ?? "Competency";
  const nextCompetencyToOpen = useMemo<CompetencyKey | null>(() => {
    if (!selectedCompetency) return null;
    const selectedIndex = COMPETENCY_TABS.findIndex((tab) => tab.key === selectedCompetency);
    if (selectedIndex < 0) return null;

    for (let index = selectedIndex + 1; index < COMPETENCY_TABS.length; index += 1) {
      const candidate = COMPETENCY_TABS[index].key;
      if (!competencyCompletion[candidate]) return candidate;
    }
    for (let index = 0; index < selectedIndex; index += 1) {
      const candidate = COMPETENCY_TABS[index].key;
      if (!competencyCompletion[candidate]) return candidate;
    }
    return null;
  }, [selectedCompetency, competencyCompletion]);
  const questionById = useMemo(() => {
    return new Map(questions.map((question) => [question.id, question] as const));
  }, [questions]);
  const competencyQuestionIds = useMemo<Record<CompetencyKey, string[]>>(
    () => ({
      prompting: questions.filter((question) => question.id.startsWith("prompting_rank_")).map((question) => question.id),
      data_privacy: questions.filter((question) => question.id.startsWith("data_privacy_")).map((question) => question.id),
      verification: questions.filter((question) => question.id.startsWith("verification_card_")).map((question) => question.id),
      ethics: questions.filter((question) => question.id.startsWith("ethics_")).map((question) => question.id)
    }),
    [questions]
  );
  const verificationRiskQuestionIds = useMemo(() => {
    return VERIFICATION_FLOW_CARD_IDS.map((cardId) => `${cardId}_bucket`).filter((questionId) => questionById.has(questionId));
  }, [questionById]);
  const dataPrivacyWordBankItems = useMemo(() => DATA_PRIVACY_ITEMS.filter((item) => !dataPrivacyAssignments[item.id]), [dataPrivacyAssignments]);
  const allowedItems = useMemo(() => DATA_PRIVACY_ITEMS.filter((item) => dataPrivacyAssignments[item.id] === "allowed"), [dataPrivacyAssignments]);
  const notAllowedItems = useMemo(
    () => DATA_PRIVACY_ITEMS.filter((item) => dataPrivacyAssignments[item.id] === "not_allowed"),
    [dataPrivacyAssignments]
  );
  const ethicsWordBankItems = useMemo(() => ETHICS_ITEMS.filter((item) => !ethicsAssignments[item.id]), [ethicsAssignments]);
  const ethicsAppropriateItems = useMemo(() => ETHICS_ITEMS.filter((item) => ethicsAssignments[item.id] === "appropriate"), [ethicsAssignments]);
  const ethicsGrayItems = useMemo(() => ETHICS_ITEMS.filter((item) => ethicsAssignments[item.id] === "gray"), [ethicsAssignments]);
  const ethicsInappropriateItems = useMemo(
    () => ETHICS_ITEMS.filter((item) => ethicsAssignments[item.id] === "inappropriate"),
    [ethicsAssignments]
  );

  const clearCompetencyScore = (key: CompetencyKey) => {
    setCompetencyScores((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const clearVerificationPairScore = (pairIndex: number | null) => {
    if (pairIndex !== null) {
      setVerificationPairScores((prev) => {
        if (!(pairIndex in prev)) return prev;
        const next = { ...prev };
        delete next[pairIndex];
        return next;
      });
    }
    clearCompetencyScore("verification");
  };

  const clearPromptFromSlots = (promptId: string) => {
    setPromptAssignments((prev) => {
      const next = { ...prev };
      for (const slotId of PROMPTING_SLOT_IDS) {
        if (next[slotId] === promptId) next[slotId] = null;
      }
      return next;
    });
    clearCompetencyScore("prompting");
  };

  const placePromptInSlot = (slotId: string, promptId: string) => {
    setPromptAssignments((prev) => {
      const next = { ...prev };
      for (const id of PROMPTING_SLOT_IDS) {
        if (next[id] === promptId) next[id] = null;
      }
      next[slotId] = promptId;
      return next;
    });
    clearCompetencyScore("prompting");
    setFormError(null);
  };

  const onDragStartPrompt = (event: React.DragEvent<HTMLElement>, promptId: string) => {
    event.dataTransfer.setData("application/x-prompt-id", promptId);
    event.dataTransfer.effectAllowed = "move";
  };

  const onDragStartDataItem = (event: React.DragEvent<HTMLElement>, itemId: string) => {
    event.dataTransfer.setData("application/x-data-item-id", itemId);
    event.dataTransfer.effectAllowed = "move";
  };

  const onDragStartEthicsItem = (event: React.DragEvent<HTMLElement>, itemId: string) => {
    event.dataTransfer.setData("application/x-ethics-item-id", itemId);
    event.dataTransfer.effectAllowed = "move";
  };

  const placeDataItemInBin = (itemId: string, bin: DataPrivacyBin | null) => {
    setDataPrivacyAssignments((prev) => ({ ...prev, [itemId]: bin }));
    clearCompetencyScore("data_privacy");
    setFormError(null);
  };

  const placeEthicsItemInBin = (itemId: string, bin: EthicsBin | null) => {
    setEthicsAssignments((prev) => ({ ...prev, [itemId]: bin }));
    setSelectedEthicsItemId((current) => (current === itemId ? null : current));
    clearCompetencyScore("ethics");
    setFormError(null);
  };

  const setVerificationBucket = (cardId: string, bucket: VerificationBucket | null) => {
    setVerificationAssignments((prev) => ({
      ...prev,
      [cardId]: { ...prev[cardId], bucket }
    }));
    clearVerificationPairScore(verificationPairIndexByCardId.get(cardId) ?? null);
    setFormError(null);
  };

  const setVerificationMethod = (cardId: string, method: VerificationMethod | null) => {
    setVerificationAssignments((prev) => ({
      ...prev,
      [cardId]: { ...prev[cardId], method }
    }));
    clearVerificationPairScore(verificationPairIndexByCardId.get(cardId) ?? null);
    setFormError(null);
  };

  const onDropSlot = (event: React.DragEvent<HTMLElement>, slotId: string) => {
    event.preventDefault();
    const promptId = event.dataTransfer.getData("application/x-prompt-id");
    if (!promptId) return;
    placePromptInSlot(slotId, promptId);
  };

  const onDropWordBank = (event: React.DragEvent<HTMLElement>) => {
    event.preventDefault();
    const promptId = event.dataTransfer.getData("application/x-prompt-id");
    if (!promptId) return;
    clearPromptFromSlots(promptId);
  };

  const onDropDataPrivacyWordBank = (event: React.DragEvent<HTMLElement>) => {
    event.preventDefault();
    const itemId = event.dataTransfer.getData("application/x-data-item-id");
    if (!itemId) return;
    placeDataItemInBin(itemId, null);
  };

  const onDropDataBin = (event: React.DragEvent<HTMLElement>, bin: DataPrivacyBin) => {
    event.preventDefault();
    const itemId = event.dataTransfer.getData("application/x-data-item-id");
    if (!itemId) return;
    placeDataItemInBin(itemId, bin);
  };

  const onDropEthicsWordBank = (event: React.DragEvent<HTMLElement>) => {
    event.preventDefault();
    const itemId = event.dataTransfer.getData("application/x-ethics-item-id");
    if (!itemId) return;
    placeEthicsItemInBin(itemId, null);
  };

  const onDropEthicsBin = (event: React.DragEvent<HTMLElement>, bin: EthicsBin) => {
    event.preventDefault();
    const itemId = event.dataTransfer.getData("application/x-ethics-item-id");
    if (!itemId) return;
    placeEthicsItemInBin(itemId, bin);
  };

  const resetPromptingGame = () => {
    setPromptAssignments(createEmptyPromptAssignments());
    clearCompetencyScore("prompting");
    setFormError(null);
  };

  const resetDataPrivacyGame = () => {
    setDataPrivacyAssignments(createEmptyDataPrivacyAssignments());
    clearCompetencyScore("data_privacy");
    setFormError(null);
  };

  const resetVerificationGame = () => {
    setVerificationAssignments(createEmptyVerificationAssignments());
    setVerificationPairIndex(0);
    setVerificationPairScores({});
    clearCompetencyScore("verification");
    setFormError(null);
  };

  const resetEthicsGame = () => {
    setEthicsAssignments(createEmptyEthicsAssignments());
    setSelectedEthicsItemId(null);
    clearCompetencyScore("ethics");
    setFormError(null);
  };

  const buildAnswers = () => {
    const answers: Record<string, number> = {};

    for (const slotId of PROMPTING_SLOT_IDS) {
      const assignedPromptId = promptAssignments[slotId];
      if (!assignedPromptId) continue;
      const assignedPromptText = PROMPTING_PROMPTS.find((prompt) => prompt.id === assignedPromptId)?.text ?? null;
      const question = questionById.get(slotId);
      const choiceIndex =
        assignedPromptText && question
          ? question.choices.findIndex((choice) => choice === assignedPromptText)
          : PROMPTING_PROMPTS.findIndex((prompt) => prompt.id === assignedPromptId);
      if (choiceIndex < 0) continue;
      answers[slotId] = choiceIndex;
    }

    for (const item of DATA_PRIVACY_ITEMS) {
      const placement = dataPrivacyAssignments[item.id];
      if (!placement) continue;
      answers[item.questionId] = placement === "allowed" ? 0 : 1;
    }

    for (const card of VERIFICATION_CARDS) {
      const row = verificationAssignments[card.id];
      if (row?.bucket) {
        const bucketChoiceIndex = VERIFICATION_BUCKET_OPTIONS.findIndex((option) => option.value === row.bucket);
        if (bucketChoiceIndex >= 0) answers[card.bucketQuestionId] = bucketChoiceIndex;
      }

      if (row?.method) {
        const methodChoiceIndex = VERIFICATION_METHOD_OPTIONS.findIndex((option) => option.value === row.method);
        if (methodChoiceIndex >= 0) answers[card.methodQuestionId] = methodChoiceIndex;
      }
    }

    for (const item of ETHICS_ITEMS) {
      const placement = ethicsAssignments[item.id];
      if (!placement) continue;
      answers[item.questionId] = placement === "appropriate" ? 0 : placement === "gray" ? 1 : 2;
    }

    return answers;
  };

  const scoreQuestionIds = (questionIds: string[]): CompetencyScore | null => {
    if (questionIds.length === 0) return null;

    const answers = buildAnswers();
    let correct = 0;

    for (const questionId of questionIds) {
      const question = questionById.get(questionId);
      if (!question) continue;
      if (answers[questionId] === question.correctChoiceIndex) correct += 1;
    }

    const total = questionIds.length;
    const scorePercent = total > 0 ? Math.round((correct / total) * 100) : 0;
    return {
      scorePercent,
      passed: scorePercent >= passingScorePercent,
      correct,
      total
    };
  };

  const scoreCompetency = (key: CompetencyKey): CompetencyScore | null => {
    const questionIds = key === "verification" ? verificationRiskQuestionIds : competencyQuestionIds[key];
    return scoreQuestionIds(questionIds);
  };

  const scoreVerificationPair = (pairIndex: number): CompetencyScore | null => {
    const pairCardIds = VERIFICATION_PAIR_CARD_IDS[pairIndex] ?? [];
    const questionIds = pairCardIds.map((cardId) => `${cardId}_bucket`).filter((questionId) => questionById.has(questionId));
    return scoreQuestionIds(questionIds);
  };

  const aggregateVerificationPairScores = (
    pairScores: Partial<Record<number, CompetencyScore>>
  ): CompetencyScore | null => {
    if (VERIFICATION_PAIR_CARD_IDS.some((_, pairIndex) => !pairScores[pairIndex])) return null;

    let correct = 0;
    let total = 0;
    for (let pairIndex = 0; pairIndex < VERIFICATION_PAIR_CARD_IDS.length; pairIndex += 1) {
      const pairScore = pairScores[pairIndex];
      if (!pairScore) return null;
      correct += pairScore.correct;
      total += pairScore.total;
    }

    if (total === 0) return null;
    const scorePercent = Math.round((correct / total) * 100);
    return {
      scorePercent,
      passed: scorePercent >= passingScorePercent,
      correct,
      total
    };
  };

  const submitSelectedCompetencyForScore = () => {
    if (!selectedCompetency || !selectedCompetencyComplete) return;
    if (selectedCompetency === "verification") {
      const pairResult = scoreVerificationPair(verificationPairIndex);
      if (!pairResult) {
        setFormError("We could not score this verification pair right now.");
        return;
      }
      const nextPairScores = { ...verificationPairScores, [verificationPairIndex]: pairResult };
      setVerificationPairScores(nextPairScores);
      const aggregateScore = aggregateVerificationPairScores(nextPairScores);
      if (aggregateScore) {
        setCompetencyScores((prev) => ({ ...prev, verification: aggregateScore }));
      } else {
        clearCompetencyScore("verification");
      }
      if (!pairResult.passed) {
        setFormError("This pair is not passing yet. Review your choices and submit again.");
        return;
      }

      setFormError(null);
      if (verificationPairIndex < VERIFICATION_PAIR_CARD_IDS.length - 1) {
        setVerificationPairIndex((index) => Math.min(VERIFICATION_PAIR_CARD_IDS.length - 1, index + 1));
      }
      return;
    }
    const result = scoreCompetency(selectedCompetency);
    if (!result) {
      setFormError("We could not score this competency right now.");
      return;
    }
    setCompetencyScores((prev) => ({ ...prev, [selectedCompetency]: result }));
    setFormError(null);
  };

  const submitAllCompetencies = () => {
    if (!allCompetenciesComplete) {
      setFormError("Complete all four core competency games before submitting your overall score.");
      return false;
    }
    if (!allCompetenciesPassed) {
      setFormError("Submit each competency and reach a passing score before final submit.");
      return false;
    }

    const answers = buildAnswers();
    if (Object.keys(answers).length === 0) {
      setFormError("Make at least one selection before submitting.");
      return false;
    }

    setFormError(null);
    onSubmit({ kind: "quiz", answers });
    return true;
  };

  const proceedToNextCompetency = () => {
    if (!selectedCompetency) return;
    if (selectedCompetency === "verification" && !verificationAllPairsSubmitted) {
      setFormError("Submit all three verification pairs for score before proceeding.");
      return;
    }
    if (!selectedCompetencyComplete) return;
    if (!selectedCompetencyResult) {
      setFormError(
        selectedCompetency === "verification"
          ? "Submit all verification pairs to see your overall score before proceeding."
          : "Submit this competency to see your score before proceeding."
      );
      return;
    }
    if (!selectedCompetencyResult.passed) {
      setFormError("This competency is not passing yet. Review and resubmit before proceeding.");
      return;
    }
    setFormError(null);
    if (nextCompetencyToOpen) {
      setSelectedCompetency(nextCompetencyToOpen);
      return;
    }
    submitAllCompetencies();
  };

  if (selectedCompetency === null) {
    return (
      <div className="stack">
        <div className="card-inset">
          <h3>Core Competencies Practice</h3>
          <p className="muted">Choose a competency to open its game.</p>
          <p className="muted">
            Progress: {completedCompetencyCount}/{COMPETENCY_TABS.length} complete
          </p>
        </div>

        <div className="competency-dashboard-grid">
          {COMPETENCY_TABS.map((tab) => {
            const complete = competencyCompletion[tab.key];
            return (
              <div key={tab.key} className="card-inset competency-dashboard-card">
                <div className="competency-dashboard-head">
                  <h3>{tab.label}</h3>
                  <span className={`pill ${complete ? "pill-success" : "pill-warning"}`}>{complete ? "Complete" : "In progress"}</span>
                </div>
                <button type="button" className="button" onClick={() => setSelectedCompetency(tab.key)}>
                  Open game
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="form">
      <div className="competency-game-header">
        <button type="button" className="button button-secondary" onClick={() => setSelectedCompetency(null)}>
          Back to competencies
        </button>
        <h3>{COMPETENCY_TABS.find((tab) => tab.key === selectedCompetency)?.label}</h3>
      </div>
      <p className="muted">
        Progress: Prompting {allPromptingFilled ? "complete" : "in progress"} • Data & Privacy {allDataPrivacyClassified ? "complete" : "in progress"} •
        Verification {verificationAllPairsSubmitted ? "complete" : `${verificationPairsSubmittedCount}/${VERIFICATION_PAIR_CARD_IDS.length} pairs scored`} •
        Ethics {allEthicsClassified ? "complete" : "in progress"}
      </p>

      {selectedCompetency === "prompting" ? (
        <div className="stack">
          <div className="card-inset">
            <p className="muted">
              <strong>Task:</strong> {PROMPTING_TASK}
            </p>
            <p className="muted">Drag each prompt from the word bank into a rank from 1 (worst) to 5 (best).</p>
          </div>

          <div className="card-inset">
            <h3>Keyboard controls</h3>
            <p className="muted">Use these selectors if you are navigating by keyboard only.</p>
            <div className="stack">
              {PROMPTING_PROMPTS.map((prompt) => {
                const assignedSlot = PROMPTING_SLOT_IDS.find((slotId) => promptAssignments[slotId] === prompt.id) ?? "";
                return (
                  <label key={prompt.id} className="label">
                    {prompt.text}
                    <select
                      className="input"
                      value={assignedSlot}
                      onChange={(event) => {
                        const nextSlot = event.target.value;
                        if (!nextSlot) {
                          clearPromptFromSlots(prompt.id);
                          setFormError(null);
                          return;
                        }
                        placePromptInSlot(nextSlot, prompt.id);
                      }}
                    >
                      <option value="">Word bank</option>
                      {PROMPTING_SLOT_IDS.map((slotId, index) => (
                        <option key={`${prompt.id}-${slotId}`} value={slotId}>
                          {PROMPTING_RANK_LABELS[index]}
                        </option>
                      ))}
                    </select>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="competency-game-layout">
            <div className="card-inset game-word-bank" onDragOver={(event) => event.preventDefault()} onDrop={onDropWordBank}>
              <h3>Prompt Word Bank</h3>
              {wordBankPrompts.length === 0 ? (
                <p className="muted">All prompts placed. Drag one back here to adjust.</p>
              ) : (
                <div className="game-card-cluster">
                  {wordBankPrompts.map((prompt) => (
                    <button key={prompt.id} type="button" className="prompt-card" draggable onDragStart={(event) => onDragStartPrompt(event, prompt.id)}>
                      {prompt.text}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="game-section-toolbar">
              <button type="button" className="game-reset-button" onClick={resetPromptingGame}>
                Reset
              </button>
            </div>

            <div className="card-inset game-categories-panel">
              <h3>Worst To Best Ranking</h3>
              <div className="prompt-rank-grid">
                {PROMPTING_SLOT_IDS.map((slotId, index) => {
                  const assignedPromptId = promptAssignments[slotId];
                  const assignedPrompt = PROMPTING_PROMPTS.find((prompt) => prompt.id === assignedPromptId) ?? null;
                  const rankLabel = PROMPTING_RANK_LABELS[index];

                  return (
                    <div key={slotId} className="rank-slot" onDragOver={(event) => event.preventDefault()} onDrop={(event) => onDropSlot(event, slotId)}>
                      <div className="rank-slot-label">{rankLabel}</div>
                      {assignedPrompt ? (
                        <button
                          type="button"
                          className="prompt-card"
                          draggable
                          onDragStart={(event) => onDragStartPrompt(event, assignedPrompt.id)}
                          onDoubleClick={() => clearPromptFromSlots(assignedPrompt.id)}
                          title="Drag to reorder. Double-click to send back to word bank."
                        >
                          {assignedPrompt.text}
                        </button>
                      ) : (
                        <p className="muted">Drop prompt here</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : selectedCompetency === "data_privacy" ? (
        <div className="stack">
          <div className="card-inset">
            <p className="muted">
              <strong>Task:</strong> Sort each data point into <strong>Allowed</strong> or <strong>Not allowed</strong> for AI input.
            </p>
          </div>

          <div className="card-inset">
            <h3>Keyboard controls</h3>
            <p className="muted">Place each item with keyboard using the selectors below.</p>
            <div className="stack">
              {DATA_PRIVACY_ITEMS.map((item) => (
                <label key={item.id} className="label">
                  {item.text}
                  <select
                    className="input"
                    value={dataPrivacyAssignments[item.id] ?? ""}
                    onChange={(event) => {
                      const next = event.target.value;
                      placeDataItemInBin(item.id, next ? (next as DataPrivacyBin) : null);
                    }}
                  >
                    <option value="">Word bank</option>
                    <option value="allowed">Allowed</option>
                    <option value="not_allowed">Not allowed</option>
                  </select>
                </label>
              ))}
            </div>
          </div>

          <div className="competency-game-layout">
            <div className="card-inset game-word-bank" onDragOver={(event) => event.preventDefault()} onDrop={onDropDataPrivacyWordBank}>
              <h3>Data Word Bank</h3>
              {dataPrivacyWordBankItems.length === 0 ? (
                <p className="muted">All items placed. Drag one back here to adjust.</p>
              ) : (
                <div className="game-card-cluster">
                  {dataPrivacyWordBankItems.map((item) => (
                    <button key={item.id} type="button" className="prompt-card" draggable onDragStart={(event) => onDragStartDataItem(event, item.id)}>
                      {item.text}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="game-section-toolbar">
              <button type="button" className="game-reset-button" onClick={resetDataPrivacyGame}>
                Reset
              </button>
            </div>

            <div className="data-bins game-categories-grid">
              <div className="card-inset data-bin data-bin-allowed game-category-zone" onDragOver={(event) => event.preventDefault()} onDrop={(event) => onDropDataBin(event, "allowed")}>
                <h3>Allowed</h3>
                {allowedItems.length === 0 ? (
                  <p className="muted">Drop items here</p>
                ) : (
                  <div className="game-card-cluster">
                    {allowedItems.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className="prompt-card"
                        draggable
                        onDragStart={(event) => onDragStartDataItem(event, item.id)}
                        onDoubleClick={() => placeDataItemInBin(item.id, null)}
                        title="Drag to move. Double-click to send back to word bank."
                      >
                        {item.text}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div
                className="card-inset data-bin data-bin-not-allowed game-category-zone"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => onDropDataBin(event, "not_allowed")}
              >
                <h3>Not allowed</h3>
                {notAllowedItems.length === 0 ? (
                  <p className="muted">Drop items here</p>
                ) : (
                  <div className="game-card-cluster">
                    {notAllowedItems.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className="prompt-card"
                        draggable
                        onDragStart={(event) => onDragStartDataItem(event, item.id)}
                        onDoubleClick={() => placeDataItemInBin(item.id, null)}
                        title="Drag to move. Double-click to send back to word bank."
                      >
                        {item.text}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : selectedCompetency === "verification" ? (
        <div className="stack">
          <div className="card-inset">
            <p className="muted">
              <strong>Task:</strong> For each AI output card, pick a <strong>risk level</strong> and a <strong>verification method</strong>.
            </p>
            <p className="muted">Risk level is graded for passing. Verification method is formative feedback only.</p>
            <p className="muted">You will review two outputs per round for three rounds.</p>
          </div>

          <div className="actions">
            <span className="muted">Round {verificationPairIndex + 1}/{VERIFICATION_PAIR_CARD_IDS.length}</span>
            <button type="button" className="game-reset-button" onClick={resetVerificationGame}>
              Reset
            </button>
          </div>

          <div className="card-inset verification-board">
            <h3>AI Outputs To Evaluate (Pair {verificationPairIndex + 1})</h3>
            <p className="muted">
              Pair score status: {activeVerificationPairScore ? `${activeVerificationPairScore.scorePercent}% submitted` : "not submitted yet"}
            </p>
            <div className="stack">
              {activeVerificationCards.map((card) => {
                const row = verificationAssignments[card.id] ?? { bucket: null, method: null };
                const showSourceReminder = row.method === "ask_ai_sources";
                return (
                  <div key={card.id} className="verification-card">
                    <p className="verification-card-text">{card.text}</p>
                    <div className="verification-fields">
                      <label className="label">
                        Risk level
                        <select
                          className="input"
                          value={row.bucket ?? ""}
                          onChange={(event) => setVerificationBucket(card.id, event.target.value ? (event.target.value as VerificationBucket) : null)}
                        >
                          <option value="">Select risk level</option>
                          {VERIFICATION_BUCKET_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="label">
                        Verification method
                        <select
                          className="input"
                          value={row.method ?? ""}
                          onChange={(event) =>
                            setVerificationMethod(card.id, event.target.value ? (event.target.value as VerificationMethod) : null)
                          }
                        >
                          <option value="">Select method</option>
                          {VERIFICATION_METHOD_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    {showSourceReminder ? (
                      <p className="verification-reminder">
                        Good start. Open the sources AI gives you and/or do a manual search before trusting the claim.
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : selectedCompetency === "ethics" ? (
        <div className="stack">
          <div className="card-inset">
            <p className="muted">
              <strong>Task:</strong> Sort each scenario into <strong>Ethically appropriate</strong>, <strong>Gray area / context matters</strong>, or{" "}
              <strong>Ethically inappropriate</strong>.
            </p>
            <p className="muted">Drag cards or click a card to select it, then click a column to place it.</p>
          </div>

          <div className="card-inset">
            <h3>Keyboard controls</h3>
            <p className="muted">Place each scenario with keyboard using the selectors below.</p>
            <div className="stack">
              {ETHICS_ITEMS.map((item) => (
                <label key={item.id} className="label">
                  {item.text}
                  <select
                    className="input"
                    value={ethicsAssignments[item.id] ?? ""}
                    onChange={(event) => {
                      const next = event.target.value;
                      placeEthicsItemInBin(item.id, next ? (next as EthicsBin) : null);
                    }}
                  >
                    <option value="">Word bank</option>
                    <option value="appropriate">Ethically appropriate</option>
                    <option value="gray">Gray area / context matters</option>
                    <option value="inappropriate">Ethically inappropriate</option>
                  </select>
                </label>
              ))}
            </div>
          </div>

          <div className="competency-game-layout">
            <div
              className="card-inset game-word-bank"
              onDragOver={(event) => event.preventDefault()}
              onDrop={onDropEthicsWordBank}
              onClick={() => {
                if (!selectedEthicsItemId) return;
                placeEthicsItemInBin(selectedEthicsItemId, null);
              }}
            >
              <h3>Ethics Word Bank</h3>
              {ethicsWordBankItems.length === 0 ? (
                <p className="muted">All items placed. Drag one back here to adjust.</p>
              ) : (
                <div className="game-card-cluster">
                  {ethicsWordBankItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`prompt-card ethics-card ${selectedEthicsItemId === item.id ? "ethics-card-selected" : ""}`}
                      draggable
                      onClick={(event) => {
                        event.stopPropagation();
                        setSelectedEthicsItemId((current) => (current === item.id ? null : item.id));
                      }}
                      onDragStart={(event) => onDragStartEthicsItem(event, item.id)}
                    >
                      {item.text}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="game-section-toolbar">
              <button type="button" className="game-reset-button" onClick={resetEthicsGame}>
                Reset
              </button>
            </div>

            <div className="ethics-bins game-categories-grid">
              <div
                className="card-inset ethics-bin ethics-bin-appropriate game-category-zone"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => onDropEthicsBin(event, "appropriate")}
                onClick={() => {
                  if (!selectedEthicsItemId) return;
                  placeEthicsItemInBin(selectedEthicsItemId, "appropriate");
                }}
              >
                <h3>Ethically appropriate</h3>
                <p className="muted">Supports learning, honesty, and ownership.</p>
                {ethicsAppropriateItems.length === 0 ? (
                  <p className="muted">Drop items here</p>
                ) : (
                  <div className="game-card-cluster">
                    {ethicsAppropriateItems.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className={`prompt-card ethics-card ${selectedEthicsItemId === item.id ? "ethics-card-selected" : ""}`}
                        draggable
                        onClick={(event) => {
                          event.stopPropagation();
                          setSelectedEthicsItemId((current) => (current === item.id ? null : item.id));
                        }}
                        onDragStart={(event) => onDragStartEthicsItem(event, item.id)}
                        onDoubleClick={() => placeEthicsItemInBin(item.id, null)}
                        title="Drag to move. Double-click to send back to word bank."
                      >
                        {item.text}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div
                className="card-inset ethics-bin ethics-bin-gray game-category-zone"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => onDropEthicsBin(event, "gray")}
                onClick={() => {
                  if (!selectedEthicsItemId) return;
                  placeEthicsItemInBin(selectedEthicsItemId, "gray");
                }}
              >
                <h3>Gray area / context matters</h3>
                <p className="muted">Depends on purpose, disclosure, and boundaries.</p>
                {ethicsGrayItems.length === 0 ? (
                  <p className="muted">Drop items here</p>
                ) : (
                  <div className="game-card-cluster">
                    {ethicsGrayItems.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className={`prompt-card ethics-card ${selectedEthicsItemId === item.id ? "ethics-card-selected" : ""}`}
                        draggable
                        onClick={(event) => {
                          event.stopPropagation();
                          setSelectedEthicsItemId((current) => (current === item.id ? null : item.id));
                        }}
                        onDragStart={(event) => onDragStartEthicsItem(event, item.id)}
                        onDoubleClick={() => placeEthicsItemInBin(item.id, null)}
                        title="Drag to move. Double-click to send back to word bank."
                      >
                        {item.text}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div
                className="card-inset ethics-bin ethics-bin-inappropriate game-category-zone"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => onDropEthicsBin(event, "inappropriate")}
                onClick={() => {
                  if (!selectedEthicsItemId) return;
                  placeEthicsItemInBin(selectedEthicsItemId, "inappropriate");
                }}
              >
                <h3>Ethically inappropriate</h3>
                <p className="muted">Bypasses learning, honesty, or trust.</p>
                {ethicsInappropriateItems.length === 0 ? (
                  <p className="muted">Drop items here</p>
                ) : (
                  <div className="game-card-cluster">
                    {ethicsInappropriateItems.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className={`prompt-card ethics-card ${selectedEthicsItemId === item.id ? "ethics-card-selected" : ""}`}
                        draggable
                        onClick={(event) => {
                          event.stopPropagation();
                          setSelectedEthicsItemId((current) => (current === item.id ? null : item.id));
                        }}
                        onDragStart={(event) => onDragStartEthicsItem(event, item.id)}
                        onDoubleClick={() => placeEthicsItemInBin(item.id, null)}
                        title="Drag to move. Double-click to send back to word bank."
                      >
                        {item.text}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="card-inset">
          <h3>{COMPETENCY_TABS.find((tab) => tab.key === selectedCompetency)?.label}</h3>
          <p className="muted">This game is coming next.</p>
        </div>
      )}

      {formError ? <p className="error">{formError}</p> : null}
      {allCompetenciesComplete ? (
        <div className="card-inset">
          <h3>Core Competencies Summary</h3>
          <div className="stack">
            {COMPETENCY_TABS.map((tab) => {
              const result = competencyScores[tab.key];
              const complete = competencyCompletion[tab.key];
              return (
                <p key={tab.key} className="muted">
                  {tab.label}: {complete ? "Completed" : "In progress"}
                  {result ? ` • Score ${result.scorePercent}% (${result.correct}/${result.total}) ${result.passed ? "Passed" : "Try again"}` : ""}
                </p>
              );
            })}
          </div>
        </div>
      ) : null}
      {selectedCompetency === "verification" ? (
        <div className="stack">
          <p className="muted">
            Submitted pairs: {verificationPairsSubmittedCount}/{VERIFICATION_PAIR_CARD_IDS.length}
          </p>
          {activeVerificationPairScore ? (
            <p className={activeVerificationPairScore.passed ? "success" : "error"}>
              Verification pair {verificationPairIndex + 1} score: {activeVerificationPairScore.scorePercent}% (
              {activeVerificationPairScore.correct}/{activeVerificationPairScore.total}) {activeVerificationPairScore.passed ? "Passed" : "Try again"}
            </p>
          ) : (
            <p className="muted">Submit this pair to see the round score.</p>
          )}
          {verificationAllPairsSubmitted && selectedCompetencyResult ? (
            <p className={selectedCompetencyResult.passed ? "success" : "error"}>
              Verification overall score: {selectedCompetencyResult.scorePercent}% ({selectedCompetencyResult.correct}/{selectedCompetencyResult.total}){" "}
              {selectedCompetencyResult.passed ? "Passed" : "Try again"}
            </p>
          ) : (
            <p className="muted">Submit all three pairs to unlock verification completion.</p>
          )}
        </div>
      ) : selectedCompetencyResult ? (
        <p className={selectedCompetencyResult.passed ? "success" : "error"}>
          {selectedCompetencyLabel} score: {selectedCompetencyResult.scorePercent}% ({selectedCompetencyResult.correct}/{selectedCompetencyResult.total}){" "}
          {selectedCompetencyResult.passed ? "Passed" : "Try again"}
        </p>
      ) : (
        <p className="muted">Submit this competency to see your score before proceeding.</p>
      )}
      <div className="actions">
        <button type="button" className="button" disabled={!selectedCompetencyComplete || submitting} onClick={submitSelectedCompetencyForScore}>
          {selectedCompetency === "verification"
            ? `Submit verification pair ${verificationPairIndex + 1} for score`
            : `Submit ${selectedCompetencyLabel} for score`}
        </button>
        <button
          type="button"
          className="button button-secondary"
          disabled={
            (selectedCompetency === "verification"
              ? !verificationAllPairsSubmitted || !selectedCompetencyResult?.passed
              : !selectedCompetencyResult?.passed) || submitting
          }
          onClick={proceedToNextCompetency}
        >
          {nextCompetencyToOpen ? "Complete & proceed to next competency" : submitting ? "Saving completion..." : "Finish core competencies activity"}
        </button>
      </div>
    </div>
  );
}
