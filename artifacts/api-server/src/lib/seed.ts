import { db, subjectsTable } from "@workspace/db";
import { logger } from "./logger";

/** Starter subjects so a brand-new database is usable straight away. Safe to run on every start. */
const DEFAULT_SUBJECTS: Record<string, string[]> = {
  "School subjects": ["Mathematics", "Science", "Physics", "Chemistry", "Biology", "English", "Hindi", "Social Studies", "Computer Science", "Accountancy", "Economics"],
  "Languages": ["Spoken English", "Tamil", "Telugu", "Kannada", "Malayalam", "Marathi", "Bengali", "Gujarati", "Urdu", "French", "German"],
  "Exams": ["JEE", "NEET", "UPSC", "Bank exams", "SSC", "CBSE boards", "State boards"],
  "Skills": ["Coding", "Handwriting", "Public speaking", "Abacus", "Vedic Maths"],
  "Arts & music": ["Drawing", "Singing", "Guitar", "Keyboard", "Dance"],
};

export async function seedSubjects(): Promise<void> {
  try {
    const rows = Object.entries(DEFAULT_SUBJECTS).flatMap(([category, names]) =>
      names.map((name) => ({ name, category, status: "approved" })),
    );
    await db.insert(subjectsTable).values(rows).onConflictDoNothing();
  } catch (err) {
    logger.warn({ err }, "Could not add starter subjects (database tables may not exist yet).");
  }
}
