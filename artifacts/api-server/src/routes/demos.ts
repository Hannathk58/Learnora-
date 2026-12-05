import { desc, eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  CreateDemoRequestBody,
  CreateDemoRequestResponse,
  ListMyDemosResponse,
} from "@workspace/api-zod";
import {
  accountProfilesTable,
  db,
  demoRequestsTable,
  requirementsTable,
  tutorsTable,
} from "@workspace/db";
import { getCurrentProfile, requireAuth } from "../lib/auth";

const router: IRouter = Router();

router.get("/demo-requests", requireAuth, async (_req, res): Promise<void> => {
  const profile = await getCurrentProfile(res);
  if (!profile) {
    res.status(404).json({ error: "Complete your Learnora profile first." });
    return;
  }
  const rows =
    profile.role === "tutor"
      ? await db
          .select({
            id: demoRequestsTable.id,
            tutorId: tutorsTable.id,
            tutorName: accountProfilesTable.displayName,
            requirementId: demoRequestsTable.requirementId,
            subject: demoRequestsTable.subject,
            preferredTimes: demoRequestsTable.preferredTimes,
            teachingMode: demoRequestsTable.teachingMode,
            status: demoRequestsTable.status,
            createdAt: demoRequestsTable.createdAt,
          })
          .from(demoRequestsTable)
          .innerJoin(tutorsTable, eq(demoRequestsTable.tutorId, tutorsTable.id))
          .innerJoin(
            accountProfilesTable,
            eq(tutorsTable.profileId, accountProfilesTable.id),
          )
          .where(eq(tutorsTable.profileId, profile.id))
          .orderBy(desc(demoRequestsTable.createdAt))
          .limit(100)
      : await db
          .select({
            id: demoRequestsTable.id,
            tutorId: tutorsTable.id,
            tutorName: accountProfilesTable.displayName,
            requirementId: demoRequestsTable.requirementId,
            subject: demoRequestsTable.subject,
            preferredTimes: demoRequestsTable.preferredTimes,
            teachingMode: demoRequestsTable.teachingMode,
            status: demoRequestsTable.status,
            createdAt: demoRequestsTable.createdAt,
          })
          .from(demoRequestsTable)
          .innerJoin(tutorsTable, eq(demoRequestsTable.tutorId, tutorsTable.id))
          .innerJoin(
            accountProfilesTable,
            eq(tutorsTable.profileId, accountProfilesTable.id),
          )
          .where(eq(demoRequestsTable.requestedByProfileId, profile.id))
          .orderBy(desc(demoRequestsTable.createdAt))
          .limit(100);
  res.json(
    ListMyDemosResponse.parse(
      rows.map((row) => ({
        ...row,
        createdAt: row.createdAt.toISOString(),
      })),
    ),
  );
});

router.post("/demo-requests", requireAuth, async (req, res): Promise<void> => {
  const parsed = CreateDemoRequestBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const profile = await getCurrentProfile(res);
  if (!profile || !["student", "parent"].includes(profile.role)) {
    res.status(403).json({ error: "A student or parent account is required to request a demo." });
    return;
  }
  if (profile.isMinor && !profile.parentConsentGiven) {
    res.status(400).json({
      error: "A parent or guardian must confirm consent before requesting a demo.",
    });
    return;
  }
  const [tutor] = await db
    .select()
    .from(tutorsTable)
    .where(eq(tutorsTable.id, parsed.data.tutorId))
    .limit(1);
  if (!tutor) {
    res.status(404).json({ error: "Tutor profile not found." });
    return;
  }
  if (!tutor.demoAvailable) {
    res.status(409).json({ error: "This tutor is not currently offering a free demo." });
    return;
  }
  if (!tutor.teachingModes.includes(parsed.data.teachingMode)) {
    res.status(400).json({ error: "That tutor does not teach in the selected mode." });
    return;
  }
  if (parsed.data.requirementId) {
    const [requirement] = await db
      .select({
        id: requirementsTable.id,
        ownerProfileId: requirementsTable.ownerProfileId,
      })
      .from(requirementsTable)
      .where(eq(requirementsTable.id, parsed.data.requirementId))
      .limit(1);
    if (!requirement || requirement.ownerProfileId !== profile.id) {
      res.status(404).json({ error: "Your requirement was not found." });
      return;
    }
  }
  const [created] = await db
    .insert(demoRequestsTable)
    .values({
      requestedByProfileId: profile.id,
      tutorId: tutor.id,
      requirementId: parsed.data.requirementId ?? null,
      subject: parsed.data.subject.trim(),
      preferredTimes: parsed.data.preferredTimes,
      teachingMode: parsed.data.teachingMode,
    })
    .returning();
  const [tutorOwner] = await db
    .select({
      tutorName: accountProfilesTable.displayName,
    })
    .from(accountProfilesTable)
    .where(eq(accountProfilesTable.id, tutor.profileId))
    .limit(1);
  res.status(201).json(
    CreateDemoRequestResponse.parse({
      id: created.id,
      tutorId: tutor.id,
      tutorName: tutorOwner?.tutorName ?? "Tutor",
      requirementId: created.requirementId,
      subject: created.subject,
      preferredTimes: created.preferredTimes,
      teachingMode: created.teachingMode,
      status: created.status,
      createdAt: created.createdAt.toISOString(),
    }),
  );
});

export default router;
