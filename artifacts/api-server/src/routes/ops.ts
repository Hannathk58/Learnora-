import { and, desc, eq, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import { Router, type IRouter, type Response } from "express";
import {
  accountProfilesTable,
  classSessionsTable,
  db,
  issuesTable,
  messagesTable,
  notificationsTable,
  tutorsTable,
  achievementAwardsTable,
  studentStickerAwardsTable,
  classFeedbackTable,
  paymentsTable,
  razorpaySettingsTable,
  tutorPayoutsTable,
  policiesTable,
} from "@workspace/db";
import { getCurrentProfile, requireAuth } from "../lib/auth";
import { notify } from "../lib/notify";
import { createHmac, timingSafeEqual } from "node:crypto";

const router: IRouter = Router();

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

async function needProfile(res: Response) {
  const profile = await getCurrentProfile(res);
  if (!profile) {
    res.status(404).json({ error: "Complete your Learnora profile first." });
    return undefined;
  }
  return profile;
}

async function myTutorRow(profileId: string) {
  const [tutor] = await db
    .select()
    .from(tutorsTable)
    .where(eq(tutorsTable.profileId, profileId))
    .limit(1);
  return tutor;
}

/* ------------------------------------------------------------------ */
/* Summary (numbers for the little red badges)                         */
/* ------------------------------------------------------------------ */
router.get("/me/summary", requireAuth, async (_req, res): Promise<void> => {
  const profile = await getCurrentProfile(res);
  if (!profile) {
    res.json({ hasProfile: false, unreadMessages: 0, unreadNotifications: 0, pendingClassRequests: 0 });
    return;
  }
  const [messages] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(messagesTable)
    .where(and(eq(messagesTable.toProfileId, profile.id), isNull(messagesTable.readAt)));
  const [notes] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(notificationsTable)
    .where(and(eq(notificationsTable.profileId, profile.id), isNull(notificationsTable.readAt)));
  let pending = 0;
  if (profile.role === "tutor") {
    const tutor = await myTutorRow(profile.id);
    if (tutor) {
      const [row] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(classSessionsTable)
        .where(and(eq(classSessionsTable.tutorId, tutor.id), eq(classSessionsTable.status, "requested")));
      pending = row?.n ?? 0;
    }
  }
  res.json({
    hasProfile: true,
    unreadMessages: messages?.n ?? 0,
    unreadNotifications: notes?.n ?? 0,
    pendingClassRequests: pending,
  });
});

/* ------------------------------------------------------------------ */
/* Messages                                                            */
/* ------------------------------------------------------------------ */
router.get("/tutor/payout-bills", requireAuth, async (_req, res): Promise<void> => {
  const profile = await needProfile(res);
  if (!profile) return;
  if (profile.role !== "tutor") { res.status(403).json({ error: "Tutor account required." }); return; }
  const tutor = await myTutorRow(profile.id);
  if (!tutor) { res.json([]); return; }
  const rows = await db.select().from(tutorPayoutsTable).where(eq(tutorPayoutsTable.tutorId, tutor.id)).orderBy(desc(tutorPayoutsTable.createdAt)).limit(500);
  const studentIds = [...new Set(rows.map(r => r.studentProfileId).filter((id): id is string => Boolean(id)))];
  const students = studentIds.length ? await db.select({ id: accountProfilesTable.id, name: accountProfilesTable.displayName }).from(accountProfilesTable).where(inArray(accountProfilesTable.id, studentIds)) : [];
  const studentNames = new Map(students.map(s => [s.id, s.name]));
  res.json(rows.map(r => ({ id: r.id, billNumber: r.billNumber, amount: r.amount, method: r.method, reference: r.reference, note: r.note, status: r.status, studentName: r.studentProfileId ? studentNames.get(r.studentProfileId) ?? "Student" : "General / multiple students", createdAt: r.createdAt.toISOString() })));
});

router.get("/messages", requireAuth, async (_req, res): Promise<void> => {
  const profile = await needProfile(res);
  if (!profile) return;
  const rows = (await db
    .select()
    .from(messagesTable)
    .where(or(eq(messagesTable.fromProfileId, profile.id), eq(messagesTable.toProfileId, profile.id)))
    .orderBy(desc(messagesTable.createdAt)))
    .filter((m) => typeof m.body === "string" && m.body.trim().length > 0);
  const partnerIds = [
    ...new Set(rows.map((m) => (m.fromProfileId === profile.id ? m.toProfileId : m.fromProfileId))),
  ];
  const partners = partnerIds.length
    ? await db
        .select({ id: accountProfilesTable.id, name: accountProfilesTable.displayName, role: accountProfilesTable.role })
        .from(accountProfilesTable)
        .where(inArray(accountProfilesTable.id, partnerIds))
    : [];
  const byId = new Map(partners.map((p) => [p.id, p]));
  res.json(
    rows.map((m) => {
      const fromMe = m.fromProfileId === profile.id;
      const partnerId = fromMe ? m.toProfileId : m.fromProfileId;
      return {
        id: m.id,
        fromMe,
        partnerProfileId: partnerId,
        partnerName: byId.get(partnerId)?.name ?? "Learnora user",
        partnerRole: byId.get(partnerId)?.role ?? "",
        body: m.body,
        read: fromMe || Boolean(m.readAt),
        createdAt: m.createdAt.toISOString(),
      };
    }),
  );
});

router.post("/messages", requireAuth, async (req, res): Promise<void> => {
  const profile = await needProfile(res);
  if (!profile) return;
  const body = text(req.body?.body, 2000);
  if (!body) {
    res.status(400).json({ error: "Write a message first." });
    return;
  }
  let toProfileId = text(req.body?.toProfileId, 60);
  const tutorId = text(req.body?.tutorId, 60);
  if (!toProfileId && tutorId) {
    const [tutor] = await db
      .select({ profileId: tutorsTable.profileId })
      .from(tutorsTable)
      .where(eq(tutorsTable.id, tutorId))
      .limit(1);
    toProfileId = tutor?.profileId ?? "";
  }
  if (!toProfileId || toProfileId === profile.id) {
    res.status(400).json({ error: "Choose who to message." });
    return;
  }
  const [target] = await db
    .select({ id: accountProfilesTable.id })
    .from(accountProfilesTable)
    .where(eq(accountProfilesTable.id, toProfileId))
    .limit(1);
  if (!target) {
    res.status(404).json({ error: "That person was not found." });
    return;
  }
  const [created] = await db
    .insert(messagesTable)
    .values({ fromProfileId: profile.id, toProfileId, body })
    .returning();
  await notify(toProfileId, `New message from ${profile.displayName}`, body.slice(0, 120), "message", `/profile?tab=messages&with=${profile.id}`);
  res.status(201).json({ id: created.id });
});

router.post("/messages/read", requireAuth, async (req, res): Promise<void> => {
  const profile = await needProfile(res);
  if (!profile) return;
  const partner = text(req.body?.partnerProfileId, 60);
  if (!partner) {
    res.status(400).json({ error: "Missing conversation." });
    return;
  }
  await db
    .update(messagesTable)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(messagesTable.toProfileId, profile.id),
        eq(messagesTable.fromProfileId, partner),
        isNull(messagesTable.readAt),
      ),
    );
  res.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* Notifications                                                       */
/* ------------------------------------------------------------------ */
router.get("/notifications", requireAuth, async (_req, res): Promise<void> => {
  const profile = await needProfile(res);
  if (!profile) return;
  const rows = await db
    .select()
    .from(notificationsTable)
    .where(eq(notificationsTable.profileId, profile.id))
    .orderBy(desc(notificationsTable.createdAt))
    .limit(60);
  res.json(
    rows.map((n) => ({
      id: n.id,
      title: n.title,
      body: n.body,
      kind: n.kind,
      targetUrl: n.targetUrl,
      read: Boolean(n.readAt),
      createdAt: n.createdAt.toISOString(),
    })),
  );
});

router.post("/notifications/read", requireAuth, async (_req, res): Promise<void> => {
  const profile = await needProfile(res);
  if (!profile) return;
  await db
    .update(notificationsTable)
    .set({ readAt: new Date() })
    .where(and(eq(notificationsTable.profileId, profile.id), isNull(notificationsTable.readAt)));
  res.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* Class requests and classes                                          */
/* ------------------------------------------------------------------ */
async function loadClasses(where: SQL) {
  const rows = await db
    .select()
    .from(classSessionsTable)
    .where(where)
    .orderBy(desc(classSessionsTable.createdAt))
    .limit(200);
  if (!rows.length) return [];
  const tutorIds = [...new Set(rows.map((r) => r.tutorId))];
  const studentIds = [...new Set(rows.map((r) => r.studentProfileId))];
  const tutors = await db
    .select({ id: tutorsTable.id, profileId: tutorsTable.profileId, name: accountProfilesTable.displayName })
    .from(tutorsTable)
    .innerJoin(accountProfilesTable, eq(tutorsTable.profileId, accountProfilesTable.id))
    .where(inArray(tutorsTable.id, tutorIds));
  const students = await db
    .select({ id: accountProfilesTable.id, name: accountProfilesTable.displayName })
    .from(accountProfilesTable)
    .where(inArray(accountProfilesTable.id, studentIds));
  const tutorById = new Map(tutors.map((t) => [t.id, t]));
  const studentById = new Map(students.map((s) => [s.id, s]));
  return rows.map((r) => ({
    id: r.id,
    tutorId: r.tutorId,
    tutorProfileId: tutorById.get(r.tutorId)?.profileId ?? "",
    tutorName: tutorById.get(r.tutorId)?.name ?? "Tutor",
    studentProfileId: r.studentProfileId,
    studentName: studentById.get(r.studentProfileId)?.name ?? "Student",
    subject: r.subject,
    preferredTime: r.preferredTime,
    note: r.note,
    durationMinutes: r.durationMinutes,
    isDemo: r.isDemo,
    status: r.status,
    attended: r.attended,
    attendanceDate: r.attendanceDate,
    attendanceStartTime: r.attendanceStartTime,
    attendanceEndTime: r.attendanceEndTime,
    attendanceConfirmed: r.attendanceConfirmed,
    createdAt: r.createdAt.toISOString(),
  }));
}

router.get("/classes", requireAuth, async (_req, res): Promise<void> => {
  const profile = await needProfile(res);
  if (!profile) return;
  let where: SQL | undefined;
  if (profile.role === "tutor") {
    const tutor = await myTutorRow(profile.id);
    if (tutor) where = eq(classSessionsTable.tutorId, tutor.id);
  } else {
    where = eq(classSessionsTable.studentProfileId, profile.id);
  }
  if (!where) { res.json([]); return; }
  const pending = await db.select().from(classSessionsTable).where(and(where, eq(classSessionsTable.status, "completed"), eq(classSessionsTable.attended, true), eq(classSessionsTable.attendanceConfirmed, false)));
  const now = new Date();
  for (const item of pending) {
    if (!item.attendanceReminderAt || now.getTime() - item.attendanceReminderAt.getTime() >= 86400000) {
      await db.update(classSessionsTable).set({ attendanceReminderAt: now }).where(eq(classSessionsTable.id, item.id));
      const [tutorRow] = await db.select().from(tutorsTable).where(eq(tutorsTable.id, item.tutorId)).limit(1);
      await notify(item.studentProfileId, "Attendance confirmation is pending", "Please confirm the class attendance recorded by your tutor.", "class_update", "/profile?tab=classes");
      if (tutorRow) await notify(tutorRow.profileId, "Attendance confirmation is pending", "Please remind your student or parent to confirm this class.", "class_update", "/profile?tab=classes");
    }
  }
  res.json(await loadClasses(where));
});

router.post("/classes", requireAuth, async (req, res): Promise<void> => {
  const profile = await needProfile(res);
  if (!profile) return;
  if (!["student", "parent"].includes(profile.role)) {
    res.status(403).json({ error: "Only students and parents can request a class." });
    return;
  }
  if (profile.isMinor && !profile.parentConsentGiven) {
    res.status(400).json({ error: "A parent or guardian must confirm consent first." });
    return;
  }
  const tutorId = text(req.body?.tutorId, 60);
  const subject = text(req.body?.subject, 120);
  if (!tutorId || !subject) {
    res.status(400).json({ error: "Tell the tutor which subject you need." });
    return;
  }
  const [tutor] = await db.select().from(tutorsTable).where(eq(tutorsTable.id, tutorId)).limit(1);
  if (!tutor) {
    res.status(404).json({ error: "Tutor not found." });
    return;
  }
  const duration = Math.min(240, Math.max(15, Number(req.body?.durationMinutes) || 60));
  const [created] = await db
    .insert(classSessionsTable)
    .values({
      tutorId: tutor.id,
      studentProfileId: profile.id,
      subject,
      preferredTime: text(req.body?.preferredTime, 200),
      note: text(req.body?.note, 1000),
      durationMinutes: duration,
      isDemo: Boolean(req.body?.isDemo),
    })
    .returning();
  await notify(
    tutor.profileId,
    `New ${created.isDemo ? "demo " : ""}class request from ${profile.displayName}`,
    `${subject}${created.preferredTime ? ` · ${created.preferredTime}` : ""}`,
    "class_request",
    "/profile?tab=classes",
  );
  res.status(201).json({ id: created.id });
});

router.patch("/classes/:id", requireAuth, async (req, res): Promise<void> => {
  const profile = await needProfile(res);
  if (!profile) return;
  const [session] = await db.select().from(classSessionsTable).where(eq(classSessionsTable.id, String(req.params.id))).limit(1);
  if (!session) { res.status(404).json({ error: "Class not found." }); return; }
  const action = text(req.body?.action, 30);
  const [tutor] = await db.select().from(tutorsTable).where(eq(tutorsTable.id, session.tutorId)).limit(1);
  const isTutor = Boolean(tutor && tutor.profileId === profile.id);
  const isStudent = session.studentProfileId === profile.id;
  if (!isTutor && !isStudent) { res.status(403).json({ error: "This class is not yours." }); return; }
  const other = isTutor ? session.studentProfileId : tutor?.profileId;
  let status = session.status;
  let attended = session.attended;
  let attendanceConfirmed = session.attendanceConfirmed;
  let attendanceDate = session.attendanceDate;
  let attendanceStartTime = session.attendanceStartTime;
  let attendanceEndTime = session.attendanceEndTime;
  let durationMinutes = session.durationMinutes;
  let completedAt = session.completedAt;
  let attendanceReminderAt = session.attendanceReminderAt;
  if (isTutor && action === "confirm" && session.status === "requested") status = "confirmed";
  else if (isTutor && action === "decline" && session.status === "requested") status = "declined";
  else if (isTutor && action === "complete" && session.status === "confirmed") {
    status = "completed";
    attended = req.body?.attended === false ? false : true;
    if (attended) {
      attendanceDate = text(req.body?.attendanceDate, 10);
      attendanceStartTime = text(req.body?.attendanceStartTime, 5);
      attendanceEndTime = text(req.body?.attendanceEndTime, 5);
      const validDate = /^\d{4}-\d{2}-\d{2}$/.test(attendanceDate);
      const validTime = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
      if (!validDate || !validTime(attendanceStartTime) || !validTime(attendanceEndTime)) { res.status(400).json({ error: "Enter a valid class date, start time and end time." }); return; }
      const start = Number(attendanceStartTime.slice(0,2))*60 + Number(attendanceStartTime.slice(3));
      const end = Number(attendanceEndTime.slice(0,2))*60 + Number(attendanceEndTime.slice(3));
      if (end <= start) { res.status(400).json({ error: "End time must be later than start time." }); return; }
      durationMinutes = end - start;
      attendanceConfirmed = false;
      attendanceReminderAt = new Date();
      completedAt = new Date();
    } else {
      attendanceConfirmed = false; attendanceDate = ""; attendanceStartTime = ""; attendanceEndTime = ""; completedAt = null;
    }
  } else if (isStudent && action === "attendance-confirm" && session.status === "completed" && session.attended === true && !session.attendanceConfirmed) {
    attendanceConfirmed = true; attendanceReminderAt = null;
  } else if (isStudent && action === "cancel" && ["requested", "confirmed"].includes(session.status)) status = "cancelled";
  else { res.status(400).json({ error: "That action is not available for this class." }); return; }
  await db.update(classSessionsTable).set({ status, attended, attendanceDate, attendanceStartTime, attendanceEndTime, attendanceConfirmed, attendanceReminderAt, durationMinutes, completedAt }).where(eq(classSessionsTable.id, session.id));
  if (tutor) {
    const rows = await db.select().from(classSessionsTable).where(and(eq(classSessionsTable.tutorId, tutor.id), eq(classSessionsTable.status, "completed")));
    const hours = rows.filter(c => c.attended === true && (c.attendanceConfirmed || !c.attendanceDate)).reduce((sum, c) => sum + c.durationMinutes / 60, 0);
    await db.update(tutorsTable).set({ teachingHours: Math.round(hours * 100) / 100 }).where(eq(tutorsTable.id, tutor.id));
  }
  if (action === "attendance-confirm" && tutor) {
    await notify(tutor.profileId, "Student confirmed attendance", session.subject + " attendance has been confirmed.", "class_update", "/profile?tab=classes");
    await notify(profile.id, "Attendance confirmed", "Thank you. Your class attendance is confirmed.", "class_update", "/profile?tab=classes");
  } else if (isTutor && action === "complete" && attended) {
    await notify(session.studentProfileId, "Please confirm class attendance", session.subject + " · " + attendanceDate + ", " + attendanceStartTime + "–" + attendanceEndTime + ". Please review and confirm.", "class_update", "/profile?tab=classes");
    await notify(profile.id, "Attendance submitted", "Waiting for the student or parent to confirm this class.", "class_update", "/profile?tab=classes");
  } else if (isTutor && action === "complete" && attended === false) {
    await notify(session.studentProfileId, "Class marked not conducted", session.subject + " was marked as not conducted by your tutor.", "class_update", "/profile?tab=classes");
  } else if (other) {
    const labels: Record<string, string> = { confirmed: "confirmed", declined: "declined", cancelled: "cancelled" };
    await notify(other, "Class " + (labels[status] ?? status), session.subject + " · by " + profile.displayName, "class_update", "/profile?tab=classes");
  }
  res.json({ ok: true, status, attendanceConfirmed });
});

/* ------------------------------------------------------------------ */
/* Issues ("report a problem")                                         */
/* ------------------------------------------------------------------ */
router.get("/issues", requireAuth, async (_req, res): Promise<void> => {
  const profile = await needProfile(res);
  if (!profile) return;
  const rows = await db
    .select()
    .from(issuesTable)
    .where(eq(issuesTable.reportedByProfileId, profile.id))
    .orderBy(desc(issuesTable.createdAt))
    .limit(50);
  res.json(
    rows.map((i) => ({
      id: i.id,
      subject: i.subject,
      details: i.details,
      status: i.status,
      adminNote: i.adminNote,
      createdAt: i.createdAt.toISOString(),
    })),
  );
});

router.post("/issues", requireAuth, async (req, res): Promise<void> => {
  const profile = await needProfile(res);
  if (!profile) return;
  const subject = text(req.body?.subject, 150);
  if (!subject) {
    res.status(400).json({ error: "Tell us briefly what the problem is." });
    return;
  }
  const [created] = await db
    .insert(issuesTable)
    .values({ reportedByProfileId: profile.id, subject, details: text(req.body?.details, 2000) })
    .returning();
  res.status(201).json({ id: created.id });
});

export default router;

/* ------------------------------------------------------------------ */
/* My Learnora achievements                                            */
/* ------------------------------------------------------------------ */
const studentMilestones = [
  { n: 1, title: "First Step" },
  { n: 5, title: "Learning Explorer" },
  { n: 10, title: "Rising Star" },
  { n: 25, title: "Knowledge Seeker" },
  { n: 50, title: "Super Learner" },
  { n: 100, title: "Learnora Champion" },
  { n: 150, title: "Learning Hero" },
  { n: 200, title: "Master Learner" },
  { n: 250, title: "Brilliant Achiever" },
  { n: 300, title: "Learning Legend" },
];

async function getStudentClassCount(profileId: string) {
  const completed = await db.select().from(classSessionsTable)
    .where(and(eq(classSessionsTable.studentProfileId, profileId), eq(classSessionsTable.status, "completed")));
  return completed.filter(c => c.attended !== false).length;
}

async function syncStudentMilestones(profileId: string, count: number) {
  const levels = [...studentMilestones];
  for (let n = 350; n <= count + 200; n += 50) levels.push({ n, title: `Learning Level ${n}` });
  const awards = levels.filter(level => count >= level.n).map(level => ({
    profileId,
    code: `student-classes-${level.n}`,
    title: level.title,
    category: "student",
    certificateType: level.n % 100 === 0 ? "badge+appreciation" : "badge",
    status: level.n % 100 === 0 ? "pending" : "issued",
    issuedAt: level.n % 100 === 0 ? null : new Date(),
  }));
  if (awards.length) await db.insert(achievementAwardsTable).values(awards as any).onConflictDoNothing();
}

async function syncTutorMilestones(profileId: string) {
  const tutor = await myTutorRow(profileId);
  if (!tutor) return;
  const classes = await db.select().from(classSessionsTable)
    .where(and(eq(classSessionsTable.tutorId, tutor.id), eq(classSessionsTable.status, "completed")));
  const attended = classes.filter(c => c.attended !== false);
  const awards: Array<{profileId:string;code:string;title:string;category:string;certificateType:string;status:string;issuedAt:Date|null}> = [];
  for (const hours of [50, 100]) {
    if (Number(tutor.teachingHours) >= hours) awards.push({
      profileId, code: `tutor-hours-${hours}`, title: `${hours} Teaching Hours`, category: "tutor",
      certificateType: hours === 100 ? "badge+appreciation+experience" : "badge+appreciation",
      status: "pending", issuedAt: null,
    });
  }
  const activeMonths = new Set(attended.map(c => {
    const d = c.completedAt ?? c.updatedAt ?? c.createdAt;
    return `${d.getUTCFullYear()}-${d.getUTCMonth()}`;
  })).size;
  for (let months = 6; months <= activeMonths; months += 6) {
    const title = months % 12 === 0 ? `${months / 12} Year${months === 12 ? "" : "s"} Active Teaching` : `${months} Months Active Teaching`;
    awards.push({ profileId, code: `tutor-active-months-${months}`, title, category: "tutor",
      certificateType: "badge+appreciation+experience", status: "pending", issuedAt: null });
  }
  if (awards.length) await db.insert(achievementAwardsTable).values(awards as any).onConflictDoNothing();
}

router.get("/recognition", requireAuth, async (_req, res): Promise<void> => {
  const profile = await needProfile(res);
  if (!profile) return;
  if (profile.role === "tutor") {
    await syncTutorMilestones(profile.id);
  } else {
    const count = await getStudentClassCount(profile.id);
    await syncStudentMilestones(profile.id, count);
  }
  const awards = await db.select().from(achievementAwardsTable)
    .where(eq(achievementAwardsTable.profileId, profile.id))
    .orderBy(desc(achievementAwardsTable.earnedAt));
  res.json(awards.map(a => ({
    id: a.id, code: a.code, title: a.title, category: a.category,
    certificateType: a.certificateType, status: a.status,
    earnedAt: a.earnedAt.toISOString(), issuedAt: a.issuedAt?.toISOString() ?? null,
  })));
});

router.get("/recognition/progress", requireAuth, async (_req, res): Promise<void> => {
  const profile = await needProfile(res);
  if (!profile) return;
  if (profile.role === "tutor") {
    const tutor = await myTutorRow(profile.id);
    const classes = tutor ? await db.select().from(classSessionsTable)
      .where(and(eq(classSessionsTable.tutorId, tutor.id), eq(classSessionsTable.status, "completed"))) : [];
    const attended = classes.filter(c => c.attended !== false);
    const activeMonths = new Set(attended.map(c => {
      const d = c.completedAt ?? c.updatedAt ?? c.createdAt;
      return `${d.getUTCFullYear()}-${d.getUTCMonth()}`;
    })).size;
    const latest = attended.map(c => c.completedAt ?? c.updatedAt ?? c.createdAt).sort((a,b) => b.getTime()-a.getTime())[0];
    const isActive = Boolean(latest && Date.now() - latest.getTime() <= 30 * 24 * 60 * 60 * 1000);
    res.json({ completedClasses: attended.length, teachingHours: tutor?.teachingHours ?? 0, activeMonths, isActive });
    return;
  }
  const completed = await db.select().from(classSessionsTable)
    .where(and(eq(classSessionsTable.studentProfileId, profile.id), eq(classSessionsTable.status, "completed")));
  const attended = completed.filter(c => c.attended !== false);
  const latest = attended.map(c => c.completedAt ?? c.updatedAt ?? c.createdAt).sort((a,b) => b.getTime()-a.getTime())[0];
  const isActive = Boolean(latest && Date.now() - latest.getTime() <= 30 * 24 * 60 * 60 * 1000);
  const count = attended.length;
  res.json({ completedClasses: count, isActive, nextMilestone: studentMilestones.find(level => level.n > count)?.n ?? (Math.floor(count / 50) + 1) * 50 });
});



const stickerCollections = ["Bronze", "Silver", "Gold", "Diamond", "Platinum", "Master", "Legend", "Grandmaster", "Mythic", "Infinity"];
const stickerCodes = (collection: string) => Array.from({ length: 15 }, (_, i) => `${collection.toLowerCase()}-${String(i + 1).padStart(2, "0")}`);

router.get("/stickers", requireAuth, async (_req, res): Promise<void> => {
  const profile = await needProfile(res);
  if (!profile) return;
  if (profile.role === "tutor") { res.status(403).json({ error: "Sticker collections belong to students." }); return; }
  const rows = await db.select().from(studentStickerAwardsTable).where(eq(studentStickerAwardsTable.studentProfileId, profile.id)).orderBy(desc(studentStickerAwardsTable.createdAt));
  const collections = stickerCollections.map((name, index) => {
    const earned = rows.filter(row => row.collection === name);
    const previousComplete = index === 0 || rows.filter(row => row.collection === stickerCollections[index - 1]).length >= 15;
    return { name, stickers: stickerCodes(name).map(code => ({ code, earned: earned.some(row => row.stickerCode === code) })), earnedCount: earned.length, unlocked: previousComplete, complete: earned.length >= 15 };
  });
  res.json({ collections, total: rows.length });
});

router.get("/stickers/tutor-roster", requireAuth, async (_req, res): Promise<void> => {
  const profile = await needProfile(res);
  if (!profile) return;
  if (profile.role !== "tutor") { res.status(403).json({ error: "Tutor access only." }); return; }
  const tutor = await myTutorRow(profile.id);
  if (!tutor) { res.json({ students: [], totals: { students: 0, withStickers: 0, withoutStickers: 0 } }); return; }
  const sessions = await db.select().from(classSessionsTable)
    .where(and(eq(classSessionsTable.tutorId, tutor.id), eq(classSessionsTable.status, "completed")));
  const attended = sessions.filter(row => row.attended !== false);
  const studentIds = [...new Set(attended.map(row => row.studentProfileId))];
  if (!studentIds.length) { res.json({ students: [], totals: { students: 0, withStickers: 0, withoutStickers: 0 } }); return; }
  const profiles = await db.select({ id: accountProfilesTable.id, name: accountProfilesTable.displayName })
    .from(accountProfilesTable).where(inArray(accountProfilesTable.id, studentIds));
  const awards = await db.select().from(studentStickerAwardsTable)
    .where(inArray(studentStickerAwardsTable.studentProfileId, studentIds))
    .orderBy(desc(studentStickerAwardsTable.createdAt));
  const students = profiles.map(student => {
    const studentClasses = attended.filter(row => row.studentProfileId === student.id);
    const earned = awards.filter(row => row.studentProfileId === student.id);
    return {
      id: student.id, name: student.name, attendedClasses: studentClasses.length,
      lastAttendedAt: studentClasses.map(row => row.completedAt ?? row.updatedAt ?? row.createdAt).sort((a,b) => b.getTime()-a.getTime())[0]?.toISOString() ?? null,
      stickers: earned.map(row => ({ code: row.stickerCode, collection: row.collection, awardedAt: row.createdAt.toISOString() })),
      stickerCount: earned.length,
    };
  }).sort((a,b) => String(a.name ?? "").localeCompare(String(b.name ?? "")));
  res.json({ students, totals: {
    students: students.length,
    withStickers: students.filter(student => student.stickerCount > 0).length,
    withoutStickers: students.filter(student => student.stickerCount === 0).length,
  } });
});

router.post("/stickers/award", requireAuth, async (req, res): Promise<void> => {
  const tutorProfile = await needProfile(res);
  if (!tutorProfile) return;
  if (tutorProfile.role !== "tutor") { res.status(403).json({ error: "Only tutors can award student stickers." }); return; }
  const classId = text(req.body?.classSessionId, 60);
  const collection = text(req.body?.collection, 30);
  const stickerCode = text(req.body?.stickerCode, 50);
  const [session] = await db.select().from(classSessionsTable).where(eq(classSessionsTable.id, classId)).limit(1);
  const [tutor] = await db.select().from(tutorsTable).where(eq(tutorsTable.profileId, tutorProfile.id)).limit(1);
  if (!session || !tutor || session.tutorId !== tutor.id || session.status !== "completed" || session.attended === false) {
    res.status(403).json({ error: "A sticker can only be awarded after your completed, attended class." }); return;
  }
  const collectionIndex = stickerCollections.indexOf(collection);
  if (collectionIndex < 0 || !stickerCodes(collection).includes(stickerCode)) { res.status(400).json({ error: "Choose a valid sticker." }); return; }
  const existing = await db.select().from(studentStickerAwardsTable).where(eq(studentStickerAwardsTable.studentProfileId, session.studentProfileId));
  if (collectionIndex > 0 && existing.filter(row => row.collection === stickerCollections[collectionIndex - 1]).length < 15) {
    res.status(400).json({ error: "Complete the previous sticker collection before unlocking this one." }); return;
  }
  if (existing.some(row => row.stickerCode === stickerCode)) { res.status(409).json({ error: "This student already has that sticker." }); return; }
  const [award] = await db.insert(studentStickerAwardsTable).values({
    studentProfileId: session.studentProfileId, tutorProfileId: tutorProfile.id,
    classSessionId: session.id, collection, stickerCode,
  }).returning();
  await notify(session.studentProfileId, "You received a Learnora sticker!", `${collection} collection · Sticker ${stickerCode.split("-")[1]}`, "general", "/profile?tab=stickers");
  res.status(201).json(award);
});


const tutorRatingCategories = ["Subject Knowledge", "Concept Clarity", "Communication", "Punctuality", "Preparation"];
const studentRatingCategories = ["Participation", "Interest in Learning", "Punctuality", "Communication", "Cooperation"];

router.get("/feedback/eligible", requireAuth, async (_req, res): Promise<void> => {
  const profile = await needProfile(res);
  if (!profile) return;
  const sessions = profile.role === "tutor"
    ? await (async () => { const tutor = await myTutorRow(profile.id); return tutor ? db.select().from(classSessionsTable).where(and(eq(classSessionsTable.tutorId, tutor.id), eq(classSessionsTable.status, "completed"))) : []; })()
    : await db.select().from(classSessionsTable).where(and(eq(classSessionsTable.studentProfileId, profile.id), eq(classSessionsTable.status, "completed")));
  const attended = sessions.filter(c => c.attended !== false);
  const existing = await db.select().from(classFeedbackTable).where(eq(classFeedbackTable.reviewerProfileId, profile.id));
  res.json(attended.filter(c => !existing.some(f => f.classSessionId === c.id)).map(c => ({ id: c.id, subject: c.subject, durationMinutes: c.durationMinutes, createdAt: c.createdAt })));
});

router.post("/feedback", requireAuth, async (req, res): Promise<void> => {
  const reviewer = await needProfile(res);
  if (!reviewer) return;
  if (!["student", "parent", "tutor"].includes(reviewer.role)) { res.status(403).json({ error: "This account cannot submit class feedback." }); return; }
  const classId = text(req.body?.classSessionId, 60);
  const review = text(req.body?.review, 1200);
  const raw = req.body?.scores;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) { res.status(400).json({ error: "Please rate each category." }); return; }
  const [session] = await db.select().from(classSessionsTable).where(eq(classSessionsTable.id, classId)).limit(1);
  if (!session || session.status !== "completed" || session.attended === false) { res.status(400).json({ error: "Feedback is available after an attended, completed class." }); return; }
  const [tutor] = await db.select().from(tutorsTable).where(eq(tutorsTable.id, session.tutorId)).limit(1);
  const isTutor = reviewer.role === "tutor" && tutor?.profileId === reviewer.id;
  const isStudent = reviewer.id === session.studentProfileId && reviewer.role !== "tutor";
  if (!isTutor && !isStudent) { res.status(403).json({ error: "You are not a participant in this class." }); return; }
  const categories = isTutor ? studentRatingCategories : tutorRatingCategories;
  const scores: Record<string, number> = {};
  for (const category of categories) {
    const value = Number(raw[category]);
    if (!Number.isInteger(value) || value < 1 || value > 5) { res.status(400).json({ error: `Please give a 1–5 star rating for ${category}.` }); return; }
    scores[category] = value;
  }
  const subjectProfileId = isTutor ? session.studentProfileId : tutor!.profileId;
  try {
    const [created] = await db.insert(classFeedbackTable).values({
      classSessionId: session.id, reviewerProfileId: reviewer.id, subjectProfileId,
      reviewerRole: isTutor ? "tutor" : "student", scores: JSON.stringify(scores), review,
    }).returning();
    if (!isTutor && tutor) {
      const tutorReviews = await db.select().from(classFeedbackTable).where(and(eq(classFeedbackTable.subjectProfileId, tutor.profileId), eq(classFeedbackTable.reviewerRole, "student")));
      const ratings = tutorReviews.map(row => {
        try { const data = JSON.parse(row.scores) as Record<string, number>; return Object.values(data).reduce((sum, value) => sum + value, 0) / Math.max(1, Object.values(data).length); } catch { return 0; }
      }).filter(value => value > 0);
      const average = ratings.length ? ratings.reduce((sum, value) => sum + value, 0) / ratings.length : 0;
      await db.update(tutorsTable).set({ rating: Math.round(average * 100) / 100, reviewCount: ratings.length }).where(eq(tutorsTable.id, tutor.id));
    }
    res.status(201).json({ id: created.id });
  } catch {
    res.status(409).json({ error: "You have already reviewed this class." });
  }
});

router.post("/feedback/:id/report", requireAuth, async (req, res): Promise<void> => {
  const profile = await needProfile(res);
  if (!profile) return;
  const reason = text(req.body?.reason, 500);
  if (!reason) { res.status(400).json({ error: "Tell us why you are reporting this review." }); return; }
  const [row] = await db.select().from(classFeedbackTable).where(eq(classFeedbackTable.id, String(req.params.id))).limit(1);
  if (!row || row.subjectProfileId !== profile.id) { res.status(404).json({ error: "Review not found." }); return; }
  await db.update(classFeedbackTable).set({ reportReason: reason, reportedAt: new Date() }).where(eq(classFeedbackTable.id, row.id));
  res.json({ ok: true });
});

router.get("/tutors/:id/feedback", async (req, res): Promise<void> => {
  const [tutor] = await db.select().from(tutorsTable).where(eq(tutorsTable.id, String(req.params.id))).limit(1);
  if (!tutor) { res.status(404).json({ error: "Tutor not found." }); return; }
  const rows = await db.select().from(classFeedbackTable).where(and(eq(classFeedbackTable.subjectProfileId, tutor.profileId), eq(classFeedbackTable.reviewerRole, "student"))).orderBy(desc(classFeedbackTable.createdAt)).limit(100);
  res.json(rows.map(row => {
    let scores: Record<string, number> = {};
    try { scores = JSON.parse(row.scores); } catch {}
    const values = Object.values(scores);
    return { id: row.id, scores, average: values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0, review: row.review, createdAt: row.createdAt };
  }));
});



/* ------------------------------------------------------------------ */
/* Razorpay student fee checkout. Disabled unless owner enables it.    */
/* ------------------------------------------------------------------ */
async function getRazorpayConfig() {
  const [settings] = await db.select().from(razorpaySettingsTable)
    .where(eq(razorpaySettingsTable.id, "main")).limit(1);
  const mode = settings?.mode === "live" ? "live" : "test";
  const prefix = mode === "live" ? "RAZORPAY_LIVE" : "RAZORPAY_TEST";
  const keyId = process.env[`${prefix}_KEY_ID`] || "";
  const keySecret = process.env[`${prefix}_KEY_SECRET`] || "";
  return { enabled: Boolean(settings?.enabled && keyId && keySecret), mode, keyId, keySecret };
}
async function razorpayIsEnabled() {
  return (await getRazorpayConfig()).enabled;
}
router.get("/payments/razorpay/status", async (_req, res): Promise<void> => {
  const [settings] = await db.select().from(razorpaySettingsTable)
    .where(eq(razorpaySettingsTable.id, "main")).limit(1);
  res.json({ enabled: await razorpayIsEnabled(), mode: settings?.mode === "live" ? "live" : "test" });
});

router.post("/payments/manual-submission", requireAuth, async (req, res): Promise<void> => {
  const profile = await getCurrentProfile(res);
  if (!profile || profile.role === "tutor") { res.status(403).json({ error: "Only students and parents can submit fee payments." }); return; }
  const tutorId = text(req.body?.tutorId, 60);
  const method = text(req.body?.method, 80);
  const reference = text(req.body?.reference, 120);
  const amount = Math.round(Number(req.body?.amount) * 100) / 100;
  if (!tutorId || !method || !reference || !Number.isFinite(amount) || amount < 1 || amount > 1000000) {
    res.status(400).json({ error: "Choose a tutor, enter the amount and payment reference number." }); return;
  }
  const [tutor] = await db.select().from(tutorsTable).where(eq(tutorsTable.id, tutorId)).limit(1);
  if (!tutor) { res.status(404).json({ error: "Tutor not found." }); return; }
  const stamp = new Date().toISOString().slice(0,10).replaceAll("-","");
  const billNumber = `LRN-${stamp}-${Math.floor(1000 + Math.random()*9000)}`;
  const [created] = await db.insert(paymentsTable).values({
    billNumber, tutorId, studentProfileId: profile.id, amount,
    platformFee: Math.round(amount * 5) / 100,
    tutorShare: Math.round(amount * 95) / 100,
    status: "pending", method, paymentReference: reference,
    note: "Student submitted payment reference; awaiting admin verification",
  }).returning();
  res.status(201).json({ ok: true, billNumber: created.billNumber, message: "Payment reference submitted. Learnora will confirm after verification." });
});

router.get("/payment-tutors", requireAuth, async (_req, res): Promise<void> => {
  const tutors = await db.select({
    id: tutorsTable.id,
    name: accountProfilesTable.displayName,
    hourlyFee: tutorsTable.hourlyFee,
  }).from(tutorsTable)
    .innerJoin(accountProfilesTable, eq(tutorsTable.profileId, accountProfilesTable.id))
    .orderBy(accountProfilesTable.displayName).limit(500);
  res.json(tutors);
});

router.post("/payments/razorpay/order", requireAuth, async (req, res): Promise<void> => {
  if (!(await razorpayIsEnabled())) {
    res.status(503).json({ error: "Online payments are not enabled yet. Please use the payment options shown by Learnora." });
    return;
  }
  const profile = await getCurrentProfile(res);
  if (!profile || profile.role === "tutor") {
    res.status(403).json({ error: "Only students and parents can pay tutor fees." });
    return;
  }
  const tutorId = text(req.body?.tutorId, 60);
  const enteredAmount = Number(req.body?.amount);
  const amount = Math.round(enteredAmount * 100) / 100;
  if (!tutorId || !Number.isFinite(enteredAmount) || amount < 1 || amount > 1000000) {
    res.status(400).json({ error: "Choose a tutor and enter a valid fee amount." });
    return;
  }
  const [tutor] = await db.select().from(tutorsTable).where(eq(tutorsTable.id, tutorId)).limit(1);
  if (!tutor) { res.status(404).json({ error: "Tutor not found." }); return; }
  const paise = Math.round(amount * 100);
  const gateway = await getRazorpayConfig();
  const keyId = gateway.keyId;
  const keySecret = gateway.keySecret;
  const receipt = `LRN-${Date.now()}`;
  const response = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: "Basic " + Buffer.from(`${keyId}:${keySecret}`).toString("base64"),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ amount: paise, currency: "INR", receipt, notes: { learnoraStudentProfileId: profile.id, learnoraTutorId: tutor.id } }),
  });
  const order = await response.json() as { id?: string; amount?: number; currency?: string; error?: { description?: string } };
  if (!response.ok || !order.id) {
    res.status(502).json({ error: order.error?.description || "Razorpay could not create the payment order." });
    return;
  }
  const platformFee = Math.round(amount * 5) / 100;
  const stamp = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  const billNumber = `LRN-${stamp}-${Math.floor(1000 + Math.random() * 9000)}`;
  const [payment] = await db.insert(paymentsTable).values({
    billNumber, tutorId: tutor.id, studentProfileId: profile.id, amount,
    platformFee: Math.round(platformFee * 100) / 100,
    tutorShare: Math.round((amount - platformFee) * 100) / 100,
    status: "pending", method: "Razorpay", note: "Online payment pending",
    gatewayOrderId: order.id,
  }).returning();
  res.status(201).json({ orderId: order.id, amount: order.amount, currency: order.currency || "INR", keyId, paymentRecordId: payment.id, tutorName: (await db.select({ name: accountProfilesTable.displayName }).from(accountProfilesTable).where(eq(accountProfilesTable.id, tutor.profileId)).limit(1))[0]?.name || "Tutor" });
});

router.post("/payments/razorpay/verify", requireAuth, async (req, res): Promise<void> => {
  if (!(await razorpayIsEnabled())) { res.status(503).json({ error: "Online payments are not enabled." }); return; }
  const profile = await getCurrentProfile(res);
  if (!profile || profile.role === "tutor") { res.status(403).json({ error: "Only students and parents can verify fee payments." }); return; }
  const orderId = text(req.body?.razorpay_order_id, 120);
  const paymentId = text(req.body?.razorpay_payment_id, 120);
  const signature = text(req.body?.razorpay_signature, 256);
  if (!orderId || !paymentId || !signature) { res.status(400).json({ error: "Payment verification details are incomplete." }); return; }
  const [record] = await db.select().from(paymentsTable).where(and(eq(paymentsTable.gatewayOrderId, orderId), eq(paymentsTable.studentProfileId, profile.id))).limit(1);
  if (!record) { res.status(404).json({ error: "Payment order not found." }); return; }
  if (record.gatewayPaymentId === paymentId && record.status === "received") { res.json({ ok: true, billNumber: record.billNumber }); return; }
  const gateway = await getRazorpayConfig();
  const expected = createHmac("sha256", gateway.keySecret)
    .update(`${orderId}|${paymentId}`).digest("hex");
  const suppliedBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (suppliedBuffer.length !== expectedBuffer.length || !timingSafeEqual(suppliedBuffer, expectedBuffer)) {
    res.status(400).json({ error: "Payment signature could not be verified." });
    return;
  }
  const response = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: "Basic " + Buffer.from(`${gateway.keyId}:${gateway.keySecret}`).toString("base64") },
  });
  const gatewayPayment = await response.json() as { id?: string; order_id?: string; status?: string; method?: string; amount?: number; error?: { description?: string } };
  if (!response.ok || gatewayPayment.order_id !== orderId || gatewayPayment.status !== "captured" || gatewayPayment.amount !== Math.round(record.amount * 100)) {
    res.status(400).json({ error: "Razorpay has not confirmed this payment as captured." });
    return;
  }
  if (record.status === "received" && record.gatewayPaymentId === paymentId) { res.json({ ok: true, billNumber: record.billNumber }); return; }
  const [updated] = await db.update(paymentsTable).set({
    status: "received", method: `Razorpay (${text(gatewayPayment.method, 30) || "online"})`,
    note: "Payment verified automatically", gatewayPaymentId: paymentId,
  }).where(eq(paymentsTable.id, record.id)).returning();
  await notify(profile.id, "Payment received", `Your Learnora payment of ₹${updated.amount} is confirmed. Bill ${updated.billNumber}.`, "general", "/profile?tab=notices");
  res.json({ ok: true, billNumber: updated.billNumber, amount: updated.amount, platformFee: updated.platformFee, tutorShare: updated.tutorShare });
});


/** Razorpay server-to-server confirmation. Configure this URL in the Razorpay dashboard. */
router.post("/webhooks/razorpay", async (req, res): Promise<void> => {
  const [settings] = await db.select().from(razorpaySettingsTable).where(eq(razorpaySettingsTable.id, "main")).limit(1);
  const prefix = settings?.mode === "live" ? "RAZORPAY_LIVE" : "RAZORPAY_TEST";
  const secret = process.env[`${prefix}_WEBHOOK_SECRET`];
  const rawBody = (req as any).rawBody as Buffer | undefined;
  const signature = text(req.headers["x-razorpay-signature"], 256);
  if (!secret || !rawBody || !signature) { res.status(400).json({ error: "Webhook verification is not configured." }); return; }
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const supplied = Buffer.from(signature);
  const correct = Buffer.from(expected);
  if (supplied.length !== correct.length || !timingSafeEqual(supplied, correct)) {
    res.status(400).json({ error: "Invalid webhook signature." }); return;
  }
  const event = req.body?.event;
  const entity = req.body?.payload?.payment?.entity;
  if (event === "payment.captured" && entity?.order_id && entity?.id && Number.isFinite(entity.amount)) {
    const [record] = await db.select().from(paymentsTable)
      .where(eq(paymentsTable.gatewayOrderId, String(entity.order_id))).limit(1);
    if (record && record.status !== "received" && Number(entity.amount) === Math.round(record.amount * 100)) {
      const [updated] = await db.update(paymentsTable).set({
        status: "received", method: `Razorpay (${text(entity.method, 30) || "online"})`,
        note: "Payment confirmed by Razorpay webhook", gatewayPaymentId: String(entity.id),
      }).where(and(eq(paymentsTable.id, record.id), eq(paymentsTable.status, "pending"))).returning();
      if (updated) {
        await notify(record.studentProfileId, "Payment received", `Your Learnora payment of ₹${updated.amount} is confirmed. Bill ${updated.billNumber}.`, "general", "/profile?tab=notices");
        const [tutor] = await db.select().from(tutorsTable).where(eq(tutorsTable.id, record.tutorId)).limit(1);
        if (tutor) await notify(tutor.profileId, "Student fee received", `₹${updated.tutorShare} tutor share recorded for bill ${updated.billNumber}.`, "general", "/profile?tab=notices");
      }
    }
  }
  res.json({ received: true });
});

router.get("/public/policies", async (_req, res): Promise<void> => {
  const [policy] = await db.select().from(policiesTable).where(eq(policiesTable.id, "main")).limit(1);
  if (!policy?.published || !policy.content.trim()) { res.json({ published: false, content: "" }); return; }
  res.json({ published: true, content: policy.content, updatedAt: policy.updatedAt });
});
