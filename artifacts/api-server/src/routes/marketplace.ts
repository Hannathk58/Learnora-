import { and, arrayContains, asc, desc, eq, gte, ilike, lte, ne, or, sql } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  GetMarketplaceHomeResponse,
  GetTutorParams,
  GetTutorResponse,
  ListSubjectsQueryParams,
  ListSubjectsResponse,
  ListTutorsQueryParams,
  ListTutorsResponse,
  SuggestSubjectBody,
  SuggestSubjectResponse,
} from "@workspace/api-zod";
import {
  accountProfilesTable,
  db,
  subjectsTable,
  tutorsTable,
} from "@workspace/db";
import { getClerkUserId, requireAuth } from "../lib/auth";

const router: IRouter = Router();

async function listPublicTutors() {
  return db
    .select({
      id: tutorsTable.id,
      displayName: accountProfilesTable.displayName,
      photoUrl: tutorsTable.photoUrl,
      education: tutorsTable.education,
      qualifications: tutorsTable.qualifications,
      subjects: tutorsTable.subjects,
      skills: tutorsTable.skills,
      experienceNotes: tutorsTable.experienceNotes,
      experienceYears: tutorsTable.experienceYears,
      levels: tutorsTable.levels,
      languages: accountProfilesTable.languages,
      gender: accountProfilesTable.gender,
      state: accountProfilesTable.state,
      city: accountProfilesTable.city,
      teachingModes: tutorsTable.teachingModes,
      availability: tutorsTable.availability,
      hourlyFee: tutorsTable.hourlyFee,
      demoAvailable: tutorsTable.demoAvailable,
      rating: tutorsTable.rating,
      reviewCount: tutorsTable.reviewCount,
      verificationStatus: tutorsTable.verificationStatus,
      teachingHours: tutorsTable.teachingHours,
    })
    .from(tutorsTable)
    .innerJoin(
      accountProfilesTable,
      eq(tutorsTable.profileId, accountProfilesTable.id),
    )
    .where(eq(accountProfilesTable.role, "tutor"));
}

function toPublicTutor(tutor: Awaited<ReturnType<typeof listPublicTutors>>[number]) {
  return {
    ...tutor,
    photoUrl: tutor.photoUrl ?? null,
    qualifications: tutor.qualifications ?? [],
    subjects: tutor.subjects ?? [],
    skills: tutor.skills ?? [],
    experienceNotes: tutor.experienceNotes ?? [],
    levels: tutor.levels ?? [],
    languages: tutor.languages ?? [],
    teachingModes: tutor.teachingModes ?? [],
    availability: tutor.availability ?? [],
  };
}

async function toPublicSubjects() {
  const [subjectRows, tutors] = await Promise.all([
    db
      .select({
        id: subjectsTable.id,
        name: subjectsTable.name,
        category: subjectsTable.category,
      })
      .from(subjectsTable)
      .where(eq(subjectsTable.status, "approved"))
      .orderBy(asc(subjectsTable.category), asc(subjectsTable.name)),
    listPublicTutors(),
  ]);
  return subjectRows.map((subject) => ({
    ...subject,
    tutorCount: tutors.filter((tutor) =>
      (tutor.subjects ?? []).some(
        (tutorSubject) =>
          tutorSubject.toLocaleLowerCase() === subject.name.toLocaleLowerCase(),
      ),
    ).length,
  }));
}

router.get("/marketplace/home", async (_req, res): Promise<void> => {
  const [subjects, tutorRows, requirementCountRows] = await Promise.all([
    toPublicSubjects(),
    listPublicTutors(),
    db.execute<{ count: string }>(
      sql`SELECT count(*)::text AS count FROM learnora_requirements WHERE status = 'open'`,
    ),
  ]);
  const tutors = tutorRows
    .map(toPublicTutor)
    .sort(
      (a, b) =>
        b.rating - a.rating ||
        b.experienceYears - a.experienceYears ||
        a.hourlyFee - b.hourlyFee,
    )
    .slice(0, 6);
  const requirementCount = Number(requirementCountRows.rows[0]?.count ?? 0);
  res.json(
    GetMarketplaceHomeResponse.parse({
      subjects: subjects.slice(0, 12),
      tutors,
      tutorCount: tutorRows.length,
      requirementCount,
    }),
  );
});

router.get("/tutors", async (req, res): Promise<void> => {
  const raw = req.query;
  const parsed = ListTutorsQueryParams.safeParse({
    ...raw,
    verified:
      raw.verified === undefined ? undefined : raw.verified === "true",
    available:
      raw.available === undefined ? undefined : raw.available === "true",
  });
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const query = parsed.data;
  const filters = [eq(accountProfilesTable.role, "tutor")];
  if (query.subject) {
    filters.push(arrayContains(tutorsTable.subjects, [query.subject]));
  }
  if (query.level) {
    filters.push(
      sql`array_to_string(${tutorsTable.levels}, ' ') ILIKE ${`%${query.level}%`}`,
    );
  }
  if (query.state) filters.push(ilike(accountProfilesTable.state, query.state));
  if (query.city) filters.push(ilike(accountProfilesTable.city, query.city));
  if (query.gender && query.gender !== "any") {
    filters.push(eq(accountProfilesTable.gender, query.gender));
  }
  if (query.language) {
    filters.push(arrayContains(accountProfilesTable.languages, [query.language]));
  }
  if (query.minFee !== undefined) {
    filters.push(gte(tutorsTable.hourlyFee, query.minFee));
  }
  if (query.maxFee !== undefined) {
    filters.push(lte(tutorsTable.hourlyFee, query.maxFee));
  }
  if (query.minExperience !== undefined) {
    filters.push(gte(tutorsTable.experienceYears, query.minExperience));
  }
  if (query.minRating !== undefined) {
    filters.push(gte(tutorsTable.rating, query.minRating));
  }
  if (query.verified === true) {
    filters.push(eq(tutorsTable.verificationStatus, "verified"));
  } else if (query.verified === false) {
    filters.push(ne(tutorsTable.verificationStatus, "verified"));
  }
  if (query.available === true) {
    filters.push(sql`array_length(${tutorsTable.availability}, 1) IS NOT NULL`);
  } else if (query.available === false) {
    filters.push(sql`array_length(${tutorsTable.availability}, 1) IS NULL`);
  }
  if (query.mode) {
    filters.push(arrayContains(tutorsTable.teachingModes, [query.mode]));
  }
  if (query.qualification) {
    const pattern = `%${query.qualification}%`;
    filters.push(
      or(
        ilike(tutorsTable.education, pattern),
        sql`array_to_string(${tutorsTable.qualifications}, ' ') ILIKE ${pattern}`,
      )!,
    );
  }
  if (query.q) {
    const pattern = `%${query.q}%`;
    filters.push(
      or(
        ilike(accountProfilesTable.displayName, pattern),
        ilike(tutorsTable.education, pattern),
        ilike(accountProfilesTable.city, pattern),
        ilike(accountProfilesTable.state, pattern),
        sql`array_to_string(${tutorsTable.subjects}, ' ') ILIKE ${pattern}`,
        sql`array_to_string(${tutorsTable.skills}, ' ') ILIKE ${pattern}`,
        sql`array_to_string(${tutorsTable.qualifications}, ' ') ILIKE ${pattern}`,
      )!,
    );
  }

  const order =
    query.sort === "rating"
      ? [desc(tutorsTable.rating), desc(tutorsTable.reviewCount)]
      : query.sort === "fee-low"
        ? [asc(tutorsTable.hourlyFee)]
        : query.sort === "fee-high"
          ? [desc(tutorsTable.hourlyFee)]
          : query.sort === "experience"
            ? [desc(tutorsTable.experienceYears)]
            : [desc(tutorsTable.rating), desc(tutorsTable.experienceYears)];

  const rows = await db
    .select({
      id: tutorsTable.id,
      displayName: accountProfilesTable.displayName,
      photoUrl: tutorsTable.photoUrl,
      education: tutorsTable.education,
      qualifications: tutorsTable.qualifications,
      subjects: tutorsTable.subjects,
      skills: tutorsTable.skills,
      experienceNotes: tutorsTable.experienceNotes,
      experienceYears: tutorsTable.experienceYears,
      levels: tutorsTable.levels,
      languages: accountProfilesTable.languages,
      gender: accountProfilesTable.gender,
      state: accountProfilesTable.state,
      city: accountProfilesTable.city,
      teachingModes: tutorsTable.teachingModes,
      availability: tutorsTable.availability,
      hourlyFee: tutorsTable.hourlyFee,
      demoAvailable: tutorsTable.demoAvailable,
      rating: tutorsTable.rating,
      reviewCount: tutorsTable.reviewCount,
      verificationStatus: tutorsTable.verificationStatus,
      teachingHours: tutorsTable.teachingHours,
    })
    .from(tutorsTable)
    .innerJoin(
      accountProfilesTable,
      eq(tutorsTable.profileId, accountProfilesTable.id),
    )
    .where(and(...filters))
    .orderBy(...order)
    .limit(100);
  res.json(ListTutorsResponse.parse(rows.map(toPublicTutor)));
});

router.get("/tutors/:id", async (req, res): Promise<void> => {
  const params = GetTutorParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const row = (await listPublicTutors()).find(
    (tutor) => tutor.id === params.data.id,
  );
  if (!row) {
    res.status(404).json({ error: "Tutor profile not found." });
    return;
  }
  res.json(GetTutorResponse.parse(toPublicTutor(row)));
});

router.get("/subjects", async (req, res): Promise<void> => {
  const parsed = ListSubjectsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const filters = [eq(subjectsTable.status, "approved")];
  if (parsed.data.q) {
    filters.push(ilike(subjectsTable.name, `%${parsed.data.q}%`));
  }
  if (parsed.data.category) {
    filters.push(ilike(subjectsTable.category, parsed.data.category));
  }
  const [subjects, tutors] = await Promise.all([
    db
      .select({
        id: subjectsTable.id,
        name: subjectsTable.name,
        category: subjectsTable.category,
      })
      .from(subjectsTable)
      .where(and(...filters))
      .orderBy(asc(subjectsTable.category), asc(subjectsTable.name))
      .limit(100),
    listPublicTutors(),
  ]);
  res.json(
    ListSubjectsResponse.parse(
      subjects.map((subject) => ({
        ...subject,
        tutorCount: tutors.filter((tutor) =>
          (tutor.subjects ?? []).some(
            (name) =>
              name.toLocaleLowerCase() === subject.name.toLocaleLowerCase(),
          ),
        ).length,
      })),
    ),
  );
});

router.post("/subjects/suggestions", requireAuth, async (req, res): Promise<void> => {
  const parsed = SuggestSubjectBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const name = parsed.data.name.trim();
  const category = parsed.data.category.trim();
  const [existing] = await db
    .select()
    .from(subjectsTable)
    .where(
      and(
        ilike(subjectsTable.name, name),
        ilike(subjectsTable.category, category),
      ),
    )
    .limit(1);
  if (existing?.status === "approved") {
    res.status(409).json({ error: "This subject is already available." });
    return;
  }
  const [subject] = existing
    ? [existing]
    : await db
        .insert(subjectsTable)
        .values({ name, category, status: "pending" })
        .returning();
  const response = SuggestSubjectResponse.parse({
    id: subject.id,
    name: subject.name,
    status: "pending",
  });
  res.status(201).json(response);
});

export default router;
