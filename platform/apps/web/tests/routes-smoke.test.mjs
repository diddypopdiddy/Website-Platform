import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

const appPath = path.resolve("src/App.tsx");
const activityPath = path.resolve("src/pages/Activity.tsx");
const competencyPath = path.resolve("src/pages/activity/CompetencySortingGameForm.tsx");
const literacyPath = path.resolve("src/pages/activity/AiLiteracyGames.tsx");

test("app routes are lazy-loaded behind Suspense", async () => {
  const appSource = await readFile(appPath, "utf8");
  assert.match(appSource, /React\.lazy\(\(\) => import\("\.\/pages\/Activity"\)/);
  assert.match(appSource, /React\.lazy\(\(\) => import\("\.\/pages\/Course"\)/);
  assert.match(appSource, /<Suspense fallback=\{<p className="muted">Loading\.\.\.<\/p>\}>/);
});

test("activity page delegates to extracted feature modules", async () => {
  const activitySource = await readFile(activityPath, "utf8");
  assert.match(activitySource, /from "\.\/activity\/AiLiteracyGames"/);
  assert.match(activitySource, /from "\.\/activity\/CompetencySortingGameForm"/);
  assert.match(activitySource, /<CompetencySortingGameForm[\s\S]*questions=\{quiz\.questions\}/);
});

test("competency drag-drop games expose keyboard-equivalent controls", async () => {
  const source = await readFile(competencyPath, "utf8");
  assert.match(source, /Keyboard controls/);
  assert.match(source, /Use these selectors if you are navigating by keyboard only\./);
  assert.match(source, /Place each item with keyboard using the selectors below\./);
  assert.match(source, /Place each scenario with keyboard using the selectors below\./);
});

test("history drag-drop game exposes keyboard selector flow", async () => {
  const source = await readFile(literacyPath, "utf8");
  assert.match(source, /Keyboard controls: use these selectors to place groups without drag and drop\./);
});
