import {
  and,
  arrayContains,
  asc,
  desc,
  eq,
  gte,
  ilike,
  lte,
  or,
  sql,
} from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  ApplyToRequirementBody,
  ApplyToRequirementParams,
  ApplyToRequirementResponse,
  CreateRequirementBody,
  CreateRequirementResponse,
  GetRequirementParams,
  GetRequirementResponse,
  ListMyApplicationsResponse,
  ListRequirementApplicationsParams,
  ListRequirementApplicationsResponse,
  ListRequirementsQueryParams,
  ListRequirementsResponse,
  UpdateApplicationStatusBody,
  UpdateApplicationStatusParams,
  UpdateApplicationStatusResponse,
} from "@workspace/api-zod";
import {
  accountProfilesTable,
  applicationsTable,
  db,
  requirementsTable,
  tutorsTable,
} from "@workspace/db";
import {
  getCurrentProfile,
  requireAuth,
} from "../lib/auth";
import { notify } from "../lib/notify";

const router: IRouter = Router();

type RequirementRow = {
  id: string;
  displayName: string;
  role: string;
  subjects: string[];
  level: string;
  qualification: string | null;
  budgetMin: number | null;
  budgetMax: number | null;
  preferredGender: string;
  state: string | null;
  city: string | null;
  languages: string[];
  schedule: string[];
  durationMinutes: number;
  teachingMode: string;
  details: string;
  createdAt: Date;
};

async function fetchRequirementRows(requirementId?: string) {
  const filters = [eq(requirementsTable.status, "open")];
  if (requirementId) filters.push(eq(requirementsTable.id, requirementId));
  return db
    .select({
      id: requirementsTable.id,
      displayName: accountProfilesTable.displayName,
      role: accountProfilesTable.role,
      subjects: requirementsTable.subjects,
      level: requirementsTable.level,
      qualification: requirementsTable.qualification,
      budgetMin: requirementsTable.budgetMin,
      budgetMax: requirementsTable.budgetMax,
      preferredGender: requirementsTable.preferredGender,
      state: requirementsTable.state,
      city: requirementsTable.city,
      languages: requirementsTable.languages,
      schedule: requirementsTable.schedule,
      durationMinutes: requirementsTable.durationMinutes,
      teachingMode: requirementsTable.teachingMode,
      details: requirementsTable.details,
      createdAt: requirementsTable.createdAt,
    })
    .from(requirementsTable)
    .innerJoin(
      accountProfilesTable,
      eq(requirementsTable.ownerProfileId, accountProfilesTable.id),
    )
    .where(and(...filters))
    .orderBy(desc(requirementsTable.createdAt))
    .limit(requirementId ? 1 : 100);
}

async function applicantCounts() {
  const rows = await db
    .select({
      requirementId: applicationsTable.requirementId,
      count: sql<number>`count(*)::int`,
    })
    .from(applicationsTable)
    .groupBy(applicationsTable.requirementId);
  return new Map(rows.map((row) => [row.requirementId, row.count]));
}

function mapRequirement(row: RequirementRow, counts: Map<string, number>) {
  return {
    id: row.id,
    studentDisplayName:
      row.role === "parent" ? "Parent / guardian" : "Student",
    subjects: row.subjects ?? [],
    level: row.level,
    qualification: row.qualification,
    budgetMin: row.budgetMin,
    budgetMax: row.budgetMax,
    preferredGender: row.preferredGender,
    state: row.state,
    city: row.city,
    languages: row.languages ?? [],
    schedule: row.schedule ?? [],
    durationMinutes: row.durationMinutes,
    teachingMode: row.teachingMode,
    details: row.details,
    applicantCount: counts.get(row.id) ?? 0,
    createdAt: row.createdAt.toISOString(),
  };
}

type ApplicationRow = {
  id: string;
  requirementId: string;
  requirementTitle: string;
  tutorId: string;
  tutorName: string;
  tutorPhotoUrl: string | null;
  tutorEducation: string;
  tutorExperienceYears: number;
  tutorRating: number;
  proposedHourlyFee: number;
  message: string;
  status: string;
  createdAt: Date;
};

async function fetchApplications(requirementId?: string, tutorProfileId?: string) {
  const filters = [];
  if (requirementId) {
    filters.push(eq(applicationsTable.requirementId, requirementId));
  }
  if (tutorProfileId) {
    filters.push(eq(tutorsTable.profileId, tutorProfileId));
  }
  return db
    .select({
      id: applicationsTable.id,
      requirementId: requirementsTable.id,
      requirementTitle: sql<string>`array_to_string(${requirementsTable.subjects}, ', ') || ' · ' || ${requirementsTable.level}`,
      tutorId: tutorsTable.id,
      tutorName: accountProfilesTable.displayName,
      tutorPhotoUrl: tutorsTable.photoUrl,
      tutorEducation: tutorsTable.education,
      tutorExperienceYears: tutorsTable.experienceYears,
      tutorRating: tutorsTable.rating,
      proposedHourlyFee: applicationsTable.proposedHourlyFee,
      message: applicationsTable.message,
      status: applicationsTable.status,
      createdAt: applicationsTable.createdAt,
      requirementOwnerId: requirementsTable.ownerProfileId,
    })
    .from(applicationsTable)
    .innerJoin(
      requirementsTable,
      eq(applicationsTable.requirementId, requirementsTable.id),
    )
    .innerJoin(tutorsTable, eq(applicationsTable.tutorId, tutorsTable.id))
    .innerJoin(
      accountProfilesTable,
      eq(tutorsTable.profileId, accountProfilesTable.id),
    )
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(desc(applicationsTable.createdAt))
    .limit(200);
}

function mapApplication(row: ApplicationRow) {
  return {
    ...row,
    tutorPhotoUrl: row.tutorPhotoUrl ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

router.get("/requirements", async (req, res): Promise<void> => {
  const parsed = ListRequirementsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const query = parsed.data;
  const filters = [eq(requirementsTable.status, "open")];
  if (query.subject) {
    filters.push(arrayContains(requirementsTable.subjects, [query.subject]));
  }
  if (query.level) filters.push(ilike(requirementsTable.level, `%${query.level}%`));
  if (query.state) filters.push(ilike(requirementsTable.state, query.state));
  if (query.city) filters.push(ilike(requirementsTable.city, query.city));
  if (query.mode && query.mode !== "either") {
    filters.push(
      or(
        eq(requirementsTable.teachingMode, query.mode),
        eq(requirementsTable.teachingMode, "either"),
      )!,
    );
  }
  const rows = await db
    .select({
      id: requirementsTable.id,
      displayName: accountProfilesTable.displayName,
      role: accountProfilesTable.role,
      subjects: requirementsTable.subjects,
      level: requirementsTable.level,
      qualification: requirementsTable.qualification,
      budgetMin: requirementsTable.budgetMin,
      budgetMax: requirementsTable.budgetMax,
      preferredGender: requirementsTable.preferredGender,
      state: requirementsTable.state,
      city: requirementsTable.city,
      languages: requirementsTable.languages,
      schedule: requirementsTable.schedule,
      durationMinutes: requirementsTable.durationMinutes,
      teachingMode: requirementsTable.teachingMode,
      details: requirementsTable.details,
      createdAt: requirementsTable.createdAt,
    })
    .from(requirementsTable)
    .innerJoin(
      accountProfilesTable,
      eq(requirementsTable.ownerProfileId, accountProfilesTable.id),
    )
    .where(and(...filters))
    .orderBy(desc(requirementsTable.createdAt))
    .limit(100);
  const counts = await applicantCounts();
  res.json(
    ListRequirementsResponse.parse(
      rows.map((row) => mapRequirement(row, counts)),
    ),
  );
});

router.post("/requirements", requireAuth, async (req, res): Promise<void> => {
  const parsed = CreateRequirementBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const profile = await getCurrentProfile(res);
  if (!profile || !["student", "parent"].includes(profile.role)) {
    res.status(403).json({ error: "A student or parent account is required." });
    return;
  }
  if (profile.isMinor && !profile.parentConsentGiven) {
    res.status(400).json({
      error: "A parent or guardian must provide consent before posting.",
    });
    return;
  }
  const data = parsed.data;
  if (
    data.budgetMin !== undefined &&
    data.budgetMax !== undefined &&
    data.budgetMax < data.budgetMin
  ) {
    res.status(400).json({ error: "Maximum budget must not be below minimum." });
    return;
  }
  const [created] = await db
    .insert(requirementsTable)
    .values({
      ownerProfileId: profile.id,
      subjects: data.subjects,
      level: data.level,
      qualification: data.qualification ?? null,
      budgetMin: data.budgetMin ?? null,
      budgetMax: data.budgetMax ?? null,
      preferredGender: data.preferredGender,
      state: data.state?.trim() || null,
      city: data.city?.trim() || null,
      languages: data.languages,
      schedule: data.schedule,
      durationMinutes: data.durationMinutes,
      teachingMode: data.teachingMode,
      details: data.details ?? "",
    })
    .returning();
  // Notify every tutor account that a new student/parent requirement is available.
  const tutorProfiles = await db
    .select({ profileId: tutorsTable.profileId })
    .from(tutorsTable);
  const subjectLabel = data.subjects.join(", ") || "a new subject";
  const locationLabel = [data.city?.trim(), data.state?.trim()].filter(Boolean).join(", ");
  const notificationBody = locationLabel
    ? `New requirement for ${subjectLabel} in ${locationLabel}. Open Find Students to view and apply.`
    : `New requirement for ${subjectLabel}. Open Find Students to view and apply.`;
  await Promise.all(
    tutorProfiles.map((tutor) =>
      notify(tutor.profileId, "New tutoring requirement", notificationBody, "general", `/requirements/${created.id}`),
    ),
  );
  const response = mapRequirement(
    {
      ...created,
      displayName: profile.displayName,
      role: profile.role,
    },
    new Map(),
  );
  res.status(201).json(CreateRequirementResponse.parse(response));
});

router.get("/requirements/:id", async (req, res): Promise<void> => {
  const params = GetRequirementParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [row] = await fetchRequirementRows(params.data.id);
  if (!row) {
    res.status(404).json({ error: "Requirement not found." });
    return;
  }
  const counts = await applicantCounts();
  res.json(GetRequirementResponse.parse(mapRequirement(row, counts)));
});

router.get(
  "/requirements/:id/applications",
  requireAuth,
  async (req, res): Promise<void> => {
    const params = ListRequirementApplicationsParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }
    const profile = await getCurrentProfile(res);
    if (!profile || !["student", "parent"].includes(profile.role)) {
      res.status(403).json({ error: "Requirement owner access is required." });
      return;
    }
    const [requirement] = await db
      .select({ ownerProfileId: requirementsTable.ownerProfileId })
      .from(requirementsTable)
      .where(eq(requirementsTable.id, params.data.id))
      .limit(1);
    if (!requirement) {
      res.status(404).json({ error: "Requirement not found." });
      return;
    }
    if (requirement.ownerProfileId !== profile.id) {
      res.status(403).json({ error: "You cannot view this requirement's applicants." });
      return;
    }
    const rows = await fetchApplications(params.data.id);
    res.json(
      ListRequirementApplicationsResponse.parse(
        rows.map((row) => mapApplication(row)),
      ),
    );
  },
);

router.post(
  "/requirements/:id/applications/apply",
  requireAuth,
  async (req, res): Promise<void> => {
    const params = ApplyToRequirementParams.safeParse(req.params);
    const parsed = ApplyToRequirementBody.safeParse(req.body);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }
    const profile = await getCurrentProfile(res);
    if (!profile || profile.role !== "tutor") {
      res.status(403).json({ error: "A tutor account is required to apply." });
      return;
    }
    const [requirement] = await db
      .select()
      .from(requirementsTable)
      .where(
        and(
          eq(requirementsTable.id, params.data.id),
          eq(requirementsTable.status, "open"),
        ),
      )
      .limit(1);
    if (!requirement) {
      res.status(404).json({ error: "Open requirement not found." });
      return;
    }
    const [tutor] = await db
      .select()
      .from(tutorsTable)
      .where(eq(tutorsTable.profileId, profile.id))
      .limit(1);
    if (!tutor) {
      res.status(400).json({ error: "Complete your tutor profile before applying." });
      return;
    }
    const [created] = await db
      .insert(applicationsTable)
      .values({
        requirementId: requirement.id,
        tutorId: tutor.id,
        proposedHourlyFee: parsed.data.proposedHourlyFee,
        message: parsed.data.message,
      })
      .onConflictDoNothing()
      .returning({ id: applicationsTable.id });
    if (!created) {
      res.status(409).json({ error: "You have already applied to this requirement." });
      return;
    }
    const row = (await fetchApplications(requirement.id)).find(
      (application) => application.id === created.id,
    );
    if (!row) {
      res.status(500).json({ error: "Application was saved but could not be loaded." });
      return;
    }
    res.status(201).json(ApplyToRequirementResponse.parse(mapApplication(row)));
  },
);

router.get("/applications", requireAuth, async (_req, res): Promise<void> => {
  const profile = await getCurrentProfile(res);
  if (!profile) {
    res.status(404).json({ error: "Complete your Learnora profile first." });
    return;
  }
  const rows = await fetchApplications(
    undefined,
    profile.role === "tutor" ? profile.id : undefined,
  );
  const visible =
    profile.role === "tutor"
      ? rows
      : rows.filter((row) => row.requirementOwnerId === profile.id);
  res.json(
    ListMyApplicationsResponse.parse(visible.map((row) => mapApplication(row))),
  );
});

router.patch(
  "/applications/:id/status",
  requireAuth,
  async (req, res): Promise<void> => {
    const params = UpdateApplicationStatusParams.safeParse(req.params);
    const parsed = UpdateApplicationStatusBody.safeParse(req.body);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }
    const profile = await getCurrentProfile(res);
    if (!profile || !["student", "parent"].includes(profile.role)) {
      res.status(403).json({ error: "Requirement owner access is required." });
      return;
    }
    const [application] = await db
      .select({
        id: applicationsTable.id,
        ownerProfileId: requirementsTable.ownerProfileId,
      })
      .from(applicationsTable)
      .innerJoin(
        requirementsTable,
        eq(applicationsTable.requirementId, requirementsTable.id),
      )
      .where(eq(applicationsTable.id, params.data.id))
      .limit(1);
    if (!application) {
      res.status(404).json({ error: "Application not found." });
      return;
    }
    if (application.ownerProfileId !== profile.id) {
      res.status(403).json({ error: "You cannot update this application." });
      return;
    }
    await db
      .update(applicationsTable)
      .set({ status: parsed.data.status })
      .where(eq(applicationsTable.id, application.id));
    const [applicant] = await db
      .select({ profileId: tutorsTable.profileId })
      .from(applicationsTable)
      .innerJoin(tutorsTable, eq(applicationsTable.tutorId, tutorsTable.id))
      .where(eq(applicationsTable.id, application.id))
      .limit(1);
    if (applicant) {
      await notify(
        applicant.profileId,
        `Your application was ${parsed.data.status}`,
        `${profile.displayName} updated your application.`,
        "general",
        "/profile?tab=applications",
      );
    }
    const row = (await fetchApplications()).find(
      (item) => item.id === application.id,
    );
    if (!row) {
      res.status(500).json({ error: "Application status was saved but could not be loaded." });
      return;
    }
    res.json(
      UpdateApplicationStatusResponse.parse(mapApplication(row)),
    );
  },
);

export default router;
