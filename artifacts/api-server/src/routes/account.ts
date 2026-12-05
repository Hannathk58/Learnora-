import { and, count, eq, sql, desc } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  GetAccountDashboardResponse,
  GetAccountProfileResponse,
  SaveAccountProfileBody,
  SaveAccountProfileResponse,
} from "@workspace/api-zod";
import {
  accountProfilesTable,
  applicationsTable,
  db,
  demoRequestsTable,
  requirementsTable,
  tutorsTable,
} from "@workspace/db";
import { getCurrentProfile, getClerkUserId, requireAuth } from "../lib/auth";

const router: IRouter = Router();

async function getProfileResponseData(profileId: string) {
  const [profile] = await db
    .select({
      displayName: accountProfilesTable.displayName,
      role: accountProfilesTable.role,
      gender: accountProfilesTable.gender,
      state: accountProfilesTable.state,
      city: accountProfilesTable.city,
      languages: accountProfilesTable.languages,
      isMinor: accountProfilesTable.isMinor,
      parentConsentGiven: accountProfilesTable.parentConsentGiven,
    })
    .from(accountProfilesTable)
    .where(eq(accountProfilesTable.id, profileId))
    .limit(1);
  if (!profile) return undefined;
  if (profile.role !== "tutor") return profile;
  const [tutor] = await db
    .select({
      photoUrl: tutorsTable.photoUrl,
      education: tutorsTable.education,
      qualifications: tutorsTable.qualifications,
      subjects: tutorsTable.subjects,
      skills: tutorsTable.skills,
      experienceNotes: tutorsTable.experienceNotes,
      experienceYears: tutorsTable.experienceYears,
      levels: tutorsTable.levels,
      teachingModes: tutorsTable.teachingModes,
      availability: tutorsTable.availability,
      hourlyFee: tutorsTable.hourlyFee,
      demoAvailable: tutorsTable.demoAvailable,
    })
    .from(tutorsTable)
    .where(eq(tutorsTable.profileId, profileId))
    .limit(1);
  return {
    ...profile,
    tutorProfile: tutor
      ? {
          ...tutor,
          photoUrl: tutor.photoUrl ?? null,
          qualifications: tutor.qualifications ?? [],
          subjects: tutor.subjects ?? [],
          skills: tutor.skills ?? [],
          experienceNotes: tutor.experienceNotes ?? [],
          levels: tutor.levels ?? [],
          teachingModes: tutor.teachingModes ?? [],
          availability: tutor.availability ?? [],
        }
      : undefined,
  };
}

router.get("/account/profile", requireAuth, async (_req, res): Promise<void> => {
  const profile = await getCurrentProfile(res);
  if (!profile) {
    res.status(404).json({ error: "Complete your Learnora profile to continue." });
    return;
  }
  const response = await getProfileResponseData(profile.id);
  res.json(GetAccountProfileResponse.parse(response));
});

router.put("/account/profile", requireAuth, async (req, res): Promise<void> => {
  const parsed = SaveAccountProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const data = parsed.data;
  if (data.isMinor && !data.parentConsentGiven) {
    res.status(400).json({
      error: "A parent or guardian must confirm consent for a minor's account.",
    });
    return;
  }
  if (data.role === "tutor" && !data.tutorProfile) {
    res.status(400).json({ error: "Complete the tutor profile fields before saving." });
    return;
  }
  if (
    data.tutorProfile?.photoUrl &&
    !/^https?:\/\//i.test(data.tutorProfile.photoUrl)
  ) {
    res.status(400).json({ error: "Tutor photo URL must use http or https." });
    return;
  }

  const clerkUserId = getClerkUserId(res);
  const existing = await getCurrentProfile(res);
  if (existing && existing.role !== data.role) {
    res.status(409).json({
      error: "Account type cannot be changed after registration.",
    });
    return;
  }
  const profileValues = {
    clerkUserId,
    displayName: data.displayName.trim(),
    role: data.role,
    gender: data.gender,
    state: data.state.trim(),
    city: data.city.trim(),
    languages: data.languages,
    isMinor: data.isMinor,
    parentConsentGiven: data.parentConsentGiven,
  };
  const [profile] = existing
    ? await db
        .update(accountProfilesTable)
        .set(profileValues)
        .where(eq(accountProfilesTable.id, existing.id))
        .returning()
    : await db.insert(accountProfilesTable).values(profileValues).returning();

  if (data.role === "tutor" && data.tutorProfile) {
    const tutor = data.tutorProfile;
    const values = {
      profileId: profile.id,
      photoUrl: tutor.photoUrl ?? null,
      education: tutor.education,
      qualifications: tutor.qualifications,
      subjects: tutor.subjects,
      skills: tutor.skills,
      experienceNotes: tutor.experienceNotes ?? [],
      experienceYears: tutor.experienceYears,
      levels: tutor.levels,
      teachingModes: tutor.teachingModes,
      availability: tutor.availability,
      hourlyFee: tutor.hourlyFee,
      demoAvailable: tutor.demoAvailable,
    };
    await db
      .insert(tutorsTable)
      .values(values)
      .onConflictDoUpdate({
        target: tutorsTable.profileId,
        set: values,
      });
  }

  const response = await getProfileResponseData(profile.id);
  res.json(SaveAccountProfileResponse.parse(response));
});

router.get(
  "/account/dashboard",
  requireAuth,
  async (_req, res): Promise<void> => {
    const profile = await getCurrentProfile(res);
    if (!profile) {
      res.status(404).json({ error: "Complete your Learnora profile to continue." });
      return;
    }

    let activeRequirements = 0;
    let applicationCount = 0;
    let shortlisted = 0;
    let upcomingDemos = 0;
    let teachingHours = 0;
    const recentActivity: Array<{
      id: string;
      kind: "application" | "requirement" | "demo";
      title: string;
      status: string;
      createdAt: string;
    }> = [];

    if (profile.role === "tutor") {
      const [tutor] = await db
        .select()
        .from(tutorsTable)
        .where(eq(tutorsTable.profileId, profile.id))
        .limit(1);
      if (tutor) {
        teachingHours = tutor.teachingHours;
        const [applicationSummary] = await db
          .select({
            total: count(),
            shortlisted: sql<number>`count(*) FILTER (WHERE ${applicationsTable.status} IN ('shortlisted', 'selected'))::int`,
          })
          .from(applicationsTable)
          .where(eq(applicationsTable.tutorId, tutor.id));
        applicationCount = Number(applicationSummary?.total ?? 0);
        shortlisted = Number(applicationSummary?.shortlisted ?? 0);
        const activities = await db
          .select({
            id: applicationsTable.id,
            kind: sql<"application">`'application'`,
            title: sql<string>`array_to_string(${requirementsTable.subjects}, ', ') || ' · ' || ${requirementsTable.level}`,
            status: applicationsTable.status,
            createdAt: applicationsTable.createdAt,
          })
          .from(applicationsTable)
          .innerJoin(
            requirementsTable,
            eq(applicationsTable.requirementId, requirementsTable.id),
          )
          .where(eq(applicationsTable.tutorId, tutor.id))
          .orderBy(desc(applicationsTable.createdAt))
          .limit(5);
        recentActivity.push(
          ...activities.map((activity) => ({
            ...activity,
            createdAt: activity.createdAt.toISOString(),
          })),
        );
        const [demoCount] = await db
          .select({ total: count() })
          .from(demoRequestsTable)
          .where(eq(demoRequestsTable.tutorId, tutor.id));
        upcomingDemos = Number(demoCount?.total ?? 0);
      }
    } else {
      const requirements = await db
        .select({
          id: requirementsTable.id,
          subjects: requirementsTable.subjects,
          level: requirementsTable.level,
          status: requirementsTable.status,
          createdAt: requirementsTable.createdAt,
        })
        .from(requirementsTable)
        .where(
          and(
            eq(requirementsTable.ownerProfileId, profile.id),
            eq(requirementsTable.status, "open"),
          ),
        )
        .orderBy(desc(requirementsTable.createdAt))
        .limit(100);
      activeRequirements = requirements.length;
      const [applicationSummary] = await db
        .select({
          total: count(),
          shortlisted: sql<number>`count(*) FILTER (WHERE ${applicationsTable.status} IN ('shortlisted', 'selected'))::int`,
        })
        .from(applicationsTable)
        .innerJoin(
          requirementsTable,
          eq(applicationsTable.requirementId, requirementsTable.id),
        )
        .where(eq(requirementsTable.ownerProfileId, profile.id));
      applicationCount = Number(applicationSummary?.total ?? 0);
      shortlisted = Number(applicationSummary?.shortlisted ?? 0);
      const activities = await db
        .select({
          id: requirementsTable.id,
          subjects: requirementsTable.subjects,
          level: requirementsTable.level,
          status: requirementsTable.status,
          createdAt: requirementsTable.createdAt,
        })
        .from(requirementsTable)
        .where(eq(requirementsTable.ownerProfileId, profile.id))
        .orderBy(desc(requirementsTable.createdAt))
        .limit(5);
      recentActivity.push(
        ...activities.map((activity) => ({
          id: activity.id,
          kind: "requirement" as const,
          title: `${activity.subjects.join(", ")} · ${activity.level}`,
          status: activity.status,
          createdAt: activity.createdAt.toISOString(),
        })),
      );
      const [demoCount] = await db
        .select({ total: count() })
        .from(demoRequestsTable)
        .where(eq(demoRequestsTable.requestedByProfileId, profile.id));
      upcomingDemos = Number(demoCount?.total ?? 0);
    }

    res.json(
      GetAccountDashboardResponse.parse({
        role: profile.role,
        activeRequirements,
        applications: applicationCount,
        shortlisted,
        upcomingDemos,
        teachingHours,
        certificateEligible: teachingHours >= 100,
        recentActivity: recentActivity
          .sort(
            (a, b) =>
              new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
          )
          .slice(0, 5),
      }),
    );
  },
);

export default router;
