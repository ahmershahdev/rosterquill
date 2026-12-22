import { ZxcvbnFactory } from "@zxcvbn-ts/core";
import {
  dictionary as commonDictionary,
  adjacencyGraphs,
} from "@zxcvbn-ts/language-common";
import {
  dictionary as englishDictionary,
  translations,
} from "@zxcvbn-ts/language-en";

const estimator = new ZxcvbnFactory({
  translations,
  graphs: adjacencyGraphs,
  dictionary: {
    ...commonDictionary,
    ...englishDictionary,
    userInputs: ["rosterquill"],
  },
});

export interface PasswordEstimate {
  score: number;
  label: string;
  feedback: string;
}

const labels = ["Very weak", "Weak", "Fair", "Good", "Strong"];

export function estimatePassword(
  password: string,
  minimumLength: number,
): PasswordEstimate {
  if (minimumLength && password.length < minimumLength) {
    return {
      score: 0,
      label: "Too short",
      feedback: `Use at least ${minimumLength} characters.`,
    };
  }
  const result = estimator.check(password);
  return {
    score: result.score,
    label: labels[result.score],
    feedback:
      result.feedback.suggestions[0] ||
      result.feedback.warning ||
      (result.score >= 3
        ? "Keep this password unique to your account."
        : "Try a longer, less predictable password."),
  };
}
