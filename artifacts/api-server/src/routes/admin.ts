import { and, desc, eq, ilike, inArray, or } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  accountProfilesTable,
  applicationsTable,
  classSessionsTable,
  db,
  demoRequestsTable,
  issuesTable,
  messagesTable,
  notificationsTable,
  paymentsTable,
  paymentMethodsTable,
  requirementsTable,
  tutorsTable,
  achievementAwardsTable,
  classFeedbackTable,
  studentStickerAwardsTable,
  razorpaySettingsTable,
  tutorPayoutsTable,
  policiesTable,
} from "@workspace/db";
import { getAuth } from "@clerk/express";
import { isAdminUser, requireAdmin } from "../lib/admin";
import { notify } from "../lib/notify";

const router: IRouter = Router();

/** Anyone signed in may ask "am I the owner?". Only the owner ever gets `true`. */
router.get("/admin/me", async (req, res): Promise<void> => {
  const userId = getAuth(req).userId;
  res.json({ isAdmin: userId ? await isAdminUser(userId) : false });
});

const PLATFORM_FEE = 0.05; // 5% to Learnora, 95% to the tutor

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
const round2 = (n: number) => Math.round(n * 100) / 100;

router.get("/admin/data", requireAdmin, async (_req, res): Promise<void> => {
  const [profiles, tutors, requirements, applications, demos, classes, payments, issues, tutorPayouts] =
    await Promise.all([
      db.select().from(accountProfilesTable).orderBy(desc(accountProfilesTable.createdAt)).limit(5000),
      db.select().from(tutorsTable).limit(5000),
      db.select().from(requirementsTable).limit(5000),
      db.select().from(applicationsTable).limit(10000),
      db.select().from(demoRequestsTable).limit(10000),
      db.select().from(classSessionsTable).orderBy(desc(classSessionsTable.createdAt)).limit(10000),
      db.select().from(paymentsTable).orderBy(desc(paymentsTable.createdAt)).limit(10000),
      db.select().from(issuesTable).orderBy(desc(issuesTable.createdAt)).limit(2000),
      db.select().from(tutorPayoutsTable).orderBy(desc(tutorPayoutsTable.createdAt)).limit(10000),
    ]);

  const profileById = new Map(profiles.map((p) => [p.id, p]));
  const tutorById = new Map(tutors.map((t) => [t.id, t]));
  const nameOfProfile = (id: string) => profileById.get(id)?.displayName ?? "Unknown";
  const nameOfTutor = (id: string) => {
    const t = tutorById.get(id);
    return t ? nameOfProfile(t.profileId) : "Unknown";
  };

  /* ---- Tutors ---- */
  const tutorRows = tutors.map((t) => {
    const profile = profileById.get(t.profileId);
    const myClasses = classes.filter((c) => c.tutorId === t.id);
    const myApps = applications.filter((a) => a.tutorId === t.id);
    const myPayments = payments.filter((p) => p.tutorId === t.id);
    return {
      tutorId: t.id,
      profileId: t.profileId,
      name: profile?.displayName ?? "Unknown",
      city: profile?.city ?? "",
      state: profile?.state ?? "",
      joinedAt: (profile?.createdAt ?? t.createdAt).toISOString(),
      applications: myApps.length,
      gotWork: myApps.filter((a) => a.status === "selected").length,
      classesGot: myClasses.filter((c) => ["confirmed", "completed"].includes(c.status)).length,
      currentlyTeaching: myClasses.some((c) => c.status === "confirmed"),
      classesTaken: myClasses.filter((c) => c.status === "completed" && c.attended !== false).length,
      demosGiven:
        myClasses.filter((c) => c.isDemo && ["confirmed", "completed"].includes(c.status)).length +
        demos.filter((d) => d.tutorId === t.id).length,
      hoursTaught: round2(t.teachingHours),
      certificateIssuedAt: t.certificateIssuedAt?.toISOString() ?? null,
      gotPayment: myPayments.some((p) => p.status === "paid_out"),
      paidOut: round2(myPayments.filter((p) => p.status === "paid_out").reduce((s, p) => s + p.tutorShare, 0)),
      pendingPayout: round2(
        myPayments.filter((p) => p.status === "received").reduce((s, p) => s + p.tutorShare, 0),
      ),
    };
  });

  /* ---- Students / parents ---- */
  const studentRows = profiles
    .filter((p) => p.role !== "tutor")
    .map((p) => {
      const myClasses = classes.filter((c) => c.studentProfileId === p.id);
      const myPayments = payments.filter((x) => x.studentProfileId === p.id);
      return {
        profileId: p.id,
        name: p.displayName,
        role: p.role,
        city: p.city,
        state: p.state,
        joinedAt: p.createdAt.toISOString(),
        requirements: requirements.filter((r) => r.ownerProfileId === p.id).length,
        gotClasses: myClasses.filter((c) => ["confirmed", "completed"].includes(c.status)).length,
        classesTaken: myClasses.filter((c) => c.status === "completed").length,
        attended: myClasses.filter((c) => c.attended === true).length,
        missed: myClasses.filter((c) => c.attended === false).length,
        demosTaken:
          myClasses.filter((c) => c.isDemo && c.status !== "declined").length +
          demos.filter((d) => d.requestedByProfileId === p.id).length,
        totalPaid: round2(
          myPayments.filter((x) => x.status !== "pending").reduce((s, x) => s + x.amount, 0),
        ),
      };
    });

  const joined = profiles.slice(0, 100).map((p) => ({
    profileId: p.id,
    name: p.displayName,
    role: p.role,
    city: p.city,
    state: p.state,
    joinedAt: p.createdAt.toISOString(),
  }));

  const classRows = classes.map((c) => ({
    id: c.id,
    tutorId: c.tutorId,
    tutorName: nameOfTutor(c.tutorId),
    studentProfileId: c.studentProfileId,
    studentName: nameOfProfile(c.studentProfileId),
    subject: c.subject,
    preferredTime: c.preferredTime,
    durationMinutes: c.durationMinutes,
    isDemo: c.isDemo,
    status: c.status,
    attended: c.attended,
    attendanceDate: c.attendanceDate ?? "",
    attendanceStartTime: c.attendanceStartTime ?? "",
    attendanceEndTime: c.attendanceEndTime ?? "",
    attendanceConfirmed: Boolean(c.attendanceConfirmed),
    createdAt: c.createdAt.toISOString(),
  }));

  const paymentRows = payments.map((p) => ({
    id: p.id,
    billNumber: p.billNumber,
    tutorId: p.tutorId,
    tutorName: nameOfTutor(p.tutorId),
    studentProfileId: p.studentProfileId,
    studentName: nameOfProfile(p.studentProfileId),
    classSessionId: p.classSessionId,
    amount: p.amount,
    platformFee: p.platformFee,
    tutorShare: p.tutorShare,
    status: p.status,
    method: p.method,
    note: p.note,
    paymentReference: p.paymentReference ?? "",
    createdAt: p.createdAt.toISOString(),
  }));

  const tutorPayoutRows = tutorPayouts.map((p) => ({
    id: p.id, billNumber: p.billNumber, tutorId: p.tutorId, tutorName: nameOfTutor(p.tutorId),
    studentName: p.studentProfileId ? nameOfProfile(p.studentProfileId) : "General / multiple students",
    amount: p.amount, method: p.method, reference: p.reference, note: p.note, status: p.status,
    createdAt: p.createdAt.toISOString(),
  }));

  const issueRows = issues.map((i) => {
    const reporter = profileById.get(i.reportedByProfileId);
    return {
      id: i.id,
      reporterName: reporter?.displayName ?? "Unknown",
      reporterRole: reporter?.role ?? "",
      subject: i.subject,
      details: i.details,
      status: i.status,
      adminNote: i.adminNote,
      createdAt: i.createdAt.toISOString(),
      resolvedAt: i.resolvedAt ? i.resolvedAt.toISOString() : null,
    };
  });

  const paidPayments = payments.filter((p) => p.status !== "pending");
  const overview = {
    students: profiles.filter((p) => p.role === "student").length,
    parents: profiles.filter((p) => p.role === "parent").length,
    tutors: profiles.filter((p) => p.role === "tutor").length,
    requirements: requirements.length,
    openRequirements: requirements.filter((r) => r.status === "open").length,
    applications: applications.length,
    workGiven: applications.filter((a) => a.status === "selected").length,
    classesConfirmed: classes.filter((c) => c.status === "confirmed").length,
    classesCompleted: classes.filter((c) => c.status === "completed").length,
    pendingClassRequests: classes.filter((c) => c.status === "requested").length,
    demoClasses: classes.filter((c) => c.isDemo).length + demos.length,
    currentlyTeaching: tutorRows.filter((t) => t.currentlyTeaching).length,
    openIssues: issues.filter((i) => i.status === "open").length,
    totalReceived: round2(paidPayments.reduce((s, p) => s + p.amount, 0)),
    platformFeeEarned: round2(paidPayments.reduce((s, p) => s + p.platformFee, 0)),
    tutorSharePaid: round2(payments.filter((p) => p.status === "paid_out").reduce((s, p) => s + p.tutorShare, 0)),
  };

  res.json({
    overview,
    joined,
    tutors: tutorRows,
    students: studentRows,
    classes: classRows,
    payments: paymentRows,
    tutorPayouts: tutorPayoutRows,
    issues: issueRows,
  });
});


/** Admin-only, read-only archive of all in-app conversations for dispute review. */
router.get("/admin/chat-records", requireAdmin, async (_req, res): Promise<void> => {
  const [messages, profiles] = await Promise.all([
    db.select().from(messagesTable).orderBy(desc(messagesTable.createdAt)).limit(20000),
    db.select({ id: accountProfilesTable.id, name: accountProfilesTable.displayName, role: accountProfilesTable.role }).from(accountProfilesTable).limit(10000),
  ]);
  const profileById = new Map(profiles.map((p) => [p.id, p]));
  res.json(messages.map((m) => ({
    id: m.id,
    fromProfileId: m.fromProfileId,
    toProfileId: m.toProfileId,
    fromName: profileById.get(m.fromProfileId)?.name ?? "Former Learnora user",
    fromRole: profileById.get(m.fromProfileId)?.role ?? "",
    toName: profileById.get(m.toProfileId)?.name ?? "Former Learnora user",
    toRole: profileById.get(m.toProfileId)?.role ?? "",
    body: m.body,
    createdAt: m.createdAt.toISOString(),
  })));
});


/** One-time cleanup of the owner's two explicitly named test accounts. Accounts and payments are preserved. */
router.post("/admin/cleanup-hannath-test-data", requireAdmin, async (_req, res): Promise<void> => {
  const [students, tutors] = await Promise.all([
    db.select().from(accountProfilesTable).where(and(eq(accountProfilesTable.displayName, "Hannath"), eq(accountProfilesTable.role, "student"))),
    db.select().from(accountProfilesTable).where(and(eq(accountProfilesTable.displayName, "Hannath K M"), eq(accountProfilesTable.role, "tutor"))),
  ]);
  if (students.length !== 1 || tutors.length !== 1) {
    res.status(409).json({ error: "Cleanup stopped for safety: Learnora must find exactly one Student named Hannath and one Tutor named Hannath K M." });
    return;
  }
  const student = students[0];
  const tutorProfile = tutors[0];
  const [tutor] = await db.select().from(tutorsTable)
    .where(eq(tutorsTable.profileId, tutorProfile.id)).limit(1);
  if (!tutor) {
    res.status(409).json({ error: "Cleanup stopped: the Hannath K M Tutor profile could not be matched safely." });
    return;
  }

  const ownedRequirements = await db.select({ id: requirementsTable.id })
    .from(requirementsTable).where(eq(requirementsTable.ownerProfileId, student.id));
  const requirementIds = ownedRequirements.map((r) => r.id);

  const removedMessages = await db.delete(messagesTable).where(or(
    and(eq(messagesTable.fromProfileId, student.id), eq(messagesTable.toProfileId, tutorProfile.id)),
    and(eq(messagesTable.fromProfileId, tutorProfile.id), eq(messagesTable.toProfileId, student.id)),
  )).returning({ id: messagesTable.id });

  const removedClasses = await db.delete(classSessionsTable).where(and(
    eq(classSessionsTable.studentProfileId, student.id),
    eq(classSessionsTable.tutorId, tutor.id),
  )).returning({ id: classSessionsTable.id });

  const removedDemos = await db.delete(demoRequestsTable).where(and(
    eq(demoRequestsTable.requestedByProfileId, student.id),
    eq(demoRequestsTable.tutorId, tutor.id),
  )).returning({ id: demoRequestsTable.id });

  // Remove only applications submitted by this test tutor. Preserve other tutors' applications.
  const removedApplications = requirementIds.length
    ? await db.delete(applicationsTable)
        .where(and(inArray(applicationsTable.requirementId, requirementIds), eq(applicationsTable.tutorId, tutor.id)))
        .returning({ id: applicationsTable.id })
    : [];
  // Delete a student's test requirement only when no other tutor still has an application for it.
  const remainingApplications = requirementIds.length
    ? await db.select({ requirementId: applicationsTable.requirementId })
        .from(applicationsTable).where(inArray(applicationsTable.requirementId, requirementIds))
    : [];
  const requirementsWithOtherApplications = new Set(remainingApplications.map((a) => a.requirementId));
  const safeToRemoveRequirementIds = requirementIds.filter((id) => !requirementsWithOtherApplications.has(id));
  const removedRequirements = safeToRemoveRequirementIds.length
    ? await db.delete(requirementsTable)
        .where(inArray(requirementsTable.id, safeToRemoveRequirementIds))
        .returning({ id: requirementsTable.id })
    : [];

  const removedNotifications = await db.delete(notificationsTable)
    .where(inArray(notificationsTable.profileId, [student.id, tutorProfile.id]))
    .returning({ id: notificationsTable.id });

  const remainingClasses = await db.select().from(classSessionsTable)
    .where(eq(classSessionsTable.tutorId, tutor.id));
  const verifiedHours = remainingClasses
    .filter((session) => session.status === "completed" && session.attended !== false && session.attendanceConfirmed === true)
    .reduce((total, session) => total + session.durationMinutes / 60, 0);
  await db.update(tutorsTable).set({ teachingHours: Math.round(verifiedHours * 100) / 100 })
    .where(eq(tutorsTable.id, tutor.id));

  res.json({
    success: true,
    removedMessages: removedMessages.length,
    removedClassRecords: removedClasses.length,
    removedDemoRequests: removedDemos.length,
    removedRequirements: removedRequirements.length,
    removedApplications: removedApplications.length,
    removedNotifications: removedNotifications.length,
    accountsKept: true,
    paymentsAndBillsKept: true,
  });
});
router.patch("/admin/classes/:id", requireAdmin, async (req, res): Promise<void> => {
  const [session] = await db
    .select()
    .from(classSessionsTable)
    .where(eq(classSessionsTable.id, String(req.params.id)))
    .limit(1);
  if (!session) {
    res.status(404).json({ error: "Class not found." });
    return;
  }
  const allowed = ["requested", "confirmed", "completed", "declined", "cancelled"];
  const status = allowed.includes(req.body?.status) ? (req.body.status as string) : session.status;
  const attended = typeof req.body?.attended === "boolean" ? (req.body.attended as boolean) : session.attended;
  const completedAt = status === "completed" && attended !== false ? (session.completedAt ?? new Date()) : null;
  await db.update(classSessionsTable).set({ status, attended, completedAt }).where(eq(classSessionsTable.id, session.id));
  const [tutor] = await db.select().from(tutorsTable).where(eq(tutorsTable.id, session.tutorId)).limit(1);
  if (tutor) {
    const verifiedClasses = await db.select().from(classSessionsTable)
      .where(eq(classSessionsTable.tutorId, tutor.id));
    const totalHours = verifiedClasses.filter(c => c.status === "completed" && c.attended !== false)
      .reduce((sum, c) => sum + c.durationMinutes / 60, 0);
    await db.update(tutorsTable).set({ teachingHours: Math.round(totalHours * 100) / 100 }).where(eq(tutorsTable.id, tutor.id));
  }
  res.json({ ok: true });
});

router.get("/tutor/certificate", async (req, res): Promise<void> => {
  const clerkUserId = getAuth(req).userId;
  if (!clerkUserId) { res.status(401).json({ error: "Please sign in." }); return; }
  const [profile] = await db.select().from(accountProfilesTable).where(eq(accountProfilesTable.clerkUserId, clerkUserId)).limit(1);
  if (!profile) { res.status(404).json({ error: "Tutor profile not found." }); return; }
  const [tutor] = await db.select().from(tutorsTable).where(eq(tutorsTable.profileId, profile.id)).limit(1);
  if (!tutor) { res.status(404).json({ error: "Tutor profile not found." }); return; }
  res.json({ name: profile.displayName, hours: tutor.teachingHours, certificateIssuedAt: tutor.certificateIssuedAt?.toISOString() ?? null });
});

router.patch("/admin/tutors/:id/certificate", requireAdmin, async (req, res): Promise<void> => {
  const [tutor] = await db.select().from(tutorsTable).where(eq(tutorsTable.id, String(req.params.id))).limit(1);
  if (!tutor) { res.status(404).json({ error: "Tutor not found." }); return; }
  if (tutor.teachingHours < 100) { res.status(400).json({ error: "The tutor must complete 100 verified teaching hours first." }); return; }
  const issuedAt = tutor.certificateIssuedAt ?? new Date();
  await db.update(tutorsTable).set({ certificateIssuedAt: issuedAt }).where(eq(tutorsTable.id, tutor.id));
  const [profile] = await db.select().from(accountProfilesTable).where(eq(accountProfilesTable.id, tutor.profileId)).limit(1);
  if (profile) await notify(tutor.profileId, "Your Learnora experience certificate is approved", "Your 100-hour teaching experience certificate is ready in your profile.", "general", "/profile?tab=certificate");
  res.json({ ok: true, certificateIssuedAt: issuedAt.toISOString() });
});

router.post("/admin/payments", requireAdmin, async (req, res): Promise<void> => {
  const tutorId = text(req.body?.tutorId, 60);
  const studentProfileId = text(req.body?.studentProfileId, 60);
  const amount = Number(req.body?.amount);
  if (!tutorId || !studentProfileId || !Number.isFinite(amount) || amount <= 0) {
    res.status(400).json({ error: "Choose a tutor, a student and a valid amount." });
    return;
  }
  const status = ["pending", "received", "paid_out"].includes(req.body?.status) ? req.body.status : "received";
  const platformFee = round2(amount * PLATFORM_FEE);
  const stamp = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  const billNumber = `LRN-${stamp}-${Math.floor(1000 + Math.random() * 9000)}`;
  const classSessionId = text(req.body?.classSessionId, 60) || null;
  const [created] = await db
    .insert(paymentsTable)
    .values({
      billNumber,
      tutorId,
      studentProfileId,
      classSessionId,
      amount: round2(amount),
      platformFee,
      tutorShare: round2(amount - platformFee),
      status,
      method: text(req.body?.method, 60),
      note: text(req.body?.note, 300),
    })
    .returning();
  res.status(201).json({ id: created.id, billNumber });
});

router.post("/admin/tutor-payouts", requireAdmin, async (req, res): Promise<void> => {
  const tutorId = text(req.body?.tutorId, 60);
  const amount = round2(Number(req.body?.amount));
  const method = text(req.body?.method, 80);
  const studentProfileId = text(req.body?.studentProfileId, 60);
  if (!tutorId || !Number.isFinite(amount) || amount <= 0 || !method) {
    res.status(400).json({ error: "Choose a tutor, enter a valid amount and payment method." }); return;
  }
  const [tutor] = await db.select().from(tutorsTable).where(eq(tutorsTable.id, tutorId)).limit(1);
  if (!tutor) { res.status(404).json({ error: "Tutor not found." }); return; }
  if (studentProfileId) {
    const [student] = await db.select().from(accountProfilesTable).where(eq(accountProfilesTable.id, studentProfileId)).limit(1);
    if (!student || !["student", "parent"].includes(student.role)) { res.status(400).json({ error: "Choose a valid student or parent." }); return; }
  }
  const [tutorProfile] = await db.select({ name: accountProfilesTable.displayName }).from(accountProfilesTable).where(eq(accountProfilesTable.id, tutor.profileId)).limit(1);
  const stamp = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  const billNumber = `LRN-T-${stamp}-${Math.floor(1000 + Math.random() * 9000)}`;
  const [created] = await db.insert(tutorPayoutsTable).values({
    billNumber, tutorId, studentProfileId: studentProfileId || null, amount, method, reference: text(req.body?.reference, 120),
    note: text(req.body?.note, 500), status: "paid",
  }).returning();
  await notify(tutor.profileId, "Learnora payment sent", `₹${amount} has been recorded as paid to you. Tutor payment bill ${billNumber} is available in your Learnora messages.`, "general", "/profile?tab=messages");
  const body = `Learnora tutor payment bill — ${billNumber}\nDate: ${created.createdAt.toLocaleDateString("en-IN")}\nTutor: ${tutorProfile?.name ?? "Tutor"}\nAmount paid: ₹${amount}\nPayment method: ${method}\nTransaction reference: ${created.reference || "—"}\nNote: ${created.note || "—"}\nStatus: Paid by Learnora.`;
  await db.insert(messagesTable).values({ fromProfileId: tutor.profileId, toProfileId: tutor.profileId, body });
  res.status(201).json({ id: created.id, billNumber });
});

router.patch("/admin/payments/:id", requireAdmin, async (req, res): Promise<void> => {
  const status = req.body?.status;
  if (!["pending", "received", "paid_out"].includes(status)) {
    res.status(400).json({ error: "Invalid payment status." });
    return;
  }
  const [previousPayment] = await db.select().from(paymentsTable).where(eq(paymentsTable.id, String(req.params.id))).limit(1);
  const [payment] = await db
    .update(paymentsTable)
    .set({ status })
    .where(eq(paymentsTable.id, String(req.params.id)))
    .returning();
  if (!payment) {
    res.status(404).json({ error: "Payment not found." });
    return;
  }
  if (status === "received" && previousPayment?.status !== "received") {
    await notify(payment.studentProfileId, "Payment confirmed", `Your payment of ₹${payment.amount} has been verified by Learnora. Bill ${payment.billNumber} is ready.`, "general", "/profile?tab=notices");
    await db.insert(messagesTable).values({ fromProfileId: payment.studentProfileId, toProfileId: payment.studentProfileId, body: `Learnora payment confirmation: ₹${payment.amount} received. Bill: ${payment.billNumber}. Method: ${payment.method || "—"}. Learnora fee (5%): ₹${payment.platformFee}. Tutor share (95%): ₹${payment.tutorShare}. You can ask Learnora Admin to share the official bill.` });
  }
  if (status === "paid_out") {
    const [tutor] = await db.select().from(tutorsTable).where(eq(tutorsTable.id, payment.tutorId)).limit(1);
    if (tutor) await notify(tutor.profileId, "Payment sent to you", `Bill ${payment.billNumber} · ₹${payment.tutorShare}`, "general", "/profile?tab=notices");
  }
  res.json({ ok: true });
});

router.post("/admin/payments/:id/share", requireAdmin, async (req, res): Promise<void> => {
  const [payment] = await db.select().from(paymentsTable).where(eq(paymentsTable.id, String(req.params.id))).limit(1);
  if (!payment || payment.status === "pending") { res.status(400).json({ error: "Verify the payment before sharing its bill." }); return; }
  const [tutor] = await db.select().from(tutorsTable).where(eq(tutorsTable.id, payment.tutorId)).limit(1);
  const tutorName = tutor ? (await db.select({ name: accountProfilesTable.displayName }).from(accountProfilesTable).where(eq(accountProfilesTable.id, tutor.profileId)).limit(1))[0]?.name ?? "Tutor" : "Tutor";
  const body = `Official Learnora payment bill — ${payment.billNumber}\nDate: ${payment.createdAt.toLocaleDateString("en-IN")}\nAmount received: ₹${payment.amount}\nPayment method: ${payment.method || "—"}\nLearnora fee (5%): ₹${payment.platformFee}\nTutor share (95%): ₹${payment.tutorShare}\nTutor: ${tutorName}\nStatus: Payment received and verified.\nThis message is your Learnora payment bill.`;
  await db.insert(messagesTable).values({ fromProfileId: payment.studentProfileId, toProfileId: payment.studentProfileId, body });
  await notify(payment.studentProfileId, "Your Learnora bill has been shared", `Bill ${payment.billNumber} is available in your Learnora messages.`, "general", "/profile?tab=messages");
  res.json({ ok: true });
});

router.patch("/admin/issues/:id", requireAdmin, async (req, res): Promise<void> => {
  const adminNote = text(req.body?.adminNote, 1000);
  const status = req.body?.status === "open" ? "open" : "resolved";
  const [issue] = await db
    .update(issuesTable)
    .set({ status, adminNote, resolvedAt: status === "resolved" ? new Date() : null })
    .where(eq(issuesTable.id, String(req.params.id)))
    .returning();
  if (!issue) {
    res.status(404).json({ error: "Issue not found." });
    return;
  }
  if (status === "resolved") {
    await notify(issue.reportedByProfileId, "Your problem was looked at", adminNote || issue.subject, "issue", "/profile?tab=help");
  }
  res.json({ ok: true });
});


const DEFAULT_PAYMENT_METHODS = [
  { id: "upi", name: "Google Pay / UPI", upiId: "", instructions: "Add payment details and instructions here.", enabled: false },
  { id: "bank", name: "Bank transfer", instructions: "Add your bank account details and transfer instructions here.", enabled: false },
];

async function getPaymentMethods() {
  const [row] = await db.select().from(paymentMethodsTable).where(eq(paymentMethodsTable.id, "main")).limit(1);
  return row?.methods ?? DEFAULT_PAYMENT_METHODS;
}

router.get("/payment-methods", async (_req, res): Promise<void> => {
  const methods = await getPaymentMethods();
  res.json(methods.filter((method) => method.enabled));
});

router.get("/admin/payment-methods", requireAdmin, async (_req, res): Promise<void> => {
  res.json({ methods: await getPaymentMethods() });
});

router.put("/admin/payment-methods", requireAdmin, async (req, res): Promise<void> => {
  const incoming = Array.isArray(req.body?.methods) ? req.body.methods : null;
  if (!incoming || incoming.length > 20) {
    res.status(400).json({ error: "Provide up to 20 payment methods." });
    return;
  }
  const methods = incoming.map((method: any, index: number) => ({
    id: text(method?.id, 40) || `method-${index + 1}`,
    name: text(method?.name, 80),
    instructions: text(method?.instructions, 1000),
    upiId: text(method?.upiId, 120),
    qrCodeDataUrl: typeof method?.qrCodeDataUrl === "string" && /^data:image\/(png|jpeg|webp);base64,/i.test(method.qrCodeDataUrl) ? method.qrCodeDataUrl.slice(0, 280000) : "",
    enabled: method?.enabled === true,
  }));
  if (methods.some((method: any) => !method.name)) {
    res.status(400).json({ error: "Every payment method needs a name." });
    return;
  }
  const [saved] = await db.insert(paymentMethodsTable).values({ id: "main", methods, updatedAt: new Date() })
    .onConflictDoUpdate({ target: paymentMethodsTable.id, set: { methods, updatedAt: new Date() } }).returning();
  res.json({ methods: saved.methods });
});




/** Recognition queue: calculate earned milestones and keep one permanent record per milestone. */
router.get("/admin/recognition", requireAdmin, async (_req, res): Promise<void> => {
  const [profiles, tutors, classes, existing] = await Promise.all([
    db.select().from(accountProfilesTable).limit(5000),
    db.select().from(tutorsTable).limit(5000),
    db.select().from(classSessionsTable).where(eq(classSessionsTable.status, "completed")).limit(20000),
    db.select().from(achievementAwardsTable).limit(20000),
  ]);
  const profileById = new Map(profiles.map(p => [p.id, p]));
  const tutorByProfile = new Map(tutors.map(t => [t.profileId, t]));
  const completed = classes.filter(c => c.attended !== false);
  const earned: Array<{profileId:string;code:string;title:string;category:string;certificateType:string}> = [];
  const addAward = (profileId:string, code:string, title:string, category:string, certificateType:string) => earned.push({profileId,code,title,category,certificateType});
  for (const profile of profiles) {
    const mine = completed.filter(c => c.studentProfileId === profile.id);
    if (profile.role !== "tutor") {
      const count = mine.length;
      const levels = [{n:1,t:"First Step"},{n:5,t:"Learning Explorer"},{n:10,t:"Rising Star"},{n:25,t:"Knowledge Seeker"},{n:50,t:"Super Learner"},{n:100,t:"Learnora Champion"},{n:150,t:"Learning Hero"},{n:200,t:"Master Learner"},{n:250,t:"Brilliant Achiever"},{n:300,t:"Learning Legend"}];
      for (const n of Array.from({length: Math.max(4, Math.floor((count-300)/50)+5)},(_,i)=>350+i*50)) levels.push({n,t:`Learning Level ${n}`});
      for (const level of levels) if (count >= level.n) addAward(profile.id,`student-classes-${level.n}`,level.t,"student",level.n%100===0?"badge+appreciation":"badge");
    } else {
      const tutor = tutorByProfile.get(profile.id);
      if (!tutor) continue;
      for (const h of [50,100]) if (tutor.teachingHours >= h) addAward(profile.id,`tutor-hours-${h}`,`${h} Teaching Hours`,"tutor",h===100?"badge+appreciation+experience":"badge+appreciation");
      const my = completed.filter(c => c.tutorId === tutor.id);
      const months = [...new Set(my.map(c => { const d = c.completedAt ?? c.updatedAt ?? c.createdAt; return `${d.getUTCFullYear()}-${d.getUTCMonth()}`; }))].length;
      for (let m=6;m<=months;m+=6) addAward(profile.id,`tutor-active-months-${m}`,m<12?`6 Months Teaching`:`${m/12}${m%12?".5":""} Year Teaching`,"tutor","badge+appreciation+experience");
    }
  }
  const known = new Set(existing.map(a=>`${a.profileId}:${a.code}`));
  const fresh = earned.filter(a=>!known.has(`${a.profileId}:${a.code}`));
  if (fresh.length) await db.insert(achievementAwardsTable).values(fresh.map(a=>({
    ...a,
    status: a.category === "student" && a.certificateType === "badge" ? "issued" : "pending",
    issuedAt: a.category === "student" && a.certificateType === "badge" ? new Date() : null,
  }))).onConflictDoNothing();
  const rows = await db.select().from(achievementAwardsTable).orderBy(desc(achievementAwardsTable.earnedAt)).limit(20000);
  res.json(rows.map(a=>({...a, name:profileById.get(a.profileId)?.displayName ?? "Unknown", role:profileById.get(a.profileId)?.role ?? ""})));
});

router.patch("/admin/recognition/:id/issue", requireAdmin, async (req, res): Promise<void> => {
  const [award] = await db.select().from(achievementAwardsTable).where(eq(achievementAwardsTable.id,String(req.params.id))).limit(1);
  if (!award) { res.status(404).json({error:"Achievement not found."}); return; }
  if (award.status !== "issued") {
    const issuedAt = new Date();
    await db.update(achievementAwardsTable).set({status:"issued",issuedAt}).where(eq(achievementAwardsTable.id,award.id));
    if (award.category === "tutor" && award.certificateType.includes("experience")) {
      const [tutor] = await db.select().from(tutorsTable).where(eq(tutorsTable.profileId, award.profileId)).limit(1);
      if (tutor && tutor.teachingHours >= 100 && !tutor.certificateIssuedAt) {
        await db.update(tutorsTable).set({ certificateIssuedAt: issuedAt }).where(eq(tutorsTable.id, tutor.id));
      }
    }
    await notify(award.profileId,"Learnora achievement approved",`${award.title} has been approved. Your badge and certificate record is now available.`,"general","/profile?tab=achievements");
  }
  res.json({ok:true});
});

router.get("/admin/feedback-reports", requireAdmin, async (_req, res): Promise<void> => {
  const rows = await db.select().from(classFeedbackTable).orderBy(desc(classFeedbackTable.reportedAt)).limit(1000);
  res.json(rows.filter(row => row.reportedAt).map(row => ({ ...row, scores: (() => { try { return JSON.parse(row.scores); } catch { return {}; } })() })));
});

router.patch("/admin/feedback-reports/:id/clear", requireAdmin, async (req, res): Promise<void> => {
  const [row] = await db.select().from(classFeedbackTable).where(eq(classFeedbackTable.id, String(req.params.id))).limit(1);
  if (!row) { res.status(404).json({ error: "Feedback not found." }); return; }
  await db.update(classFeedbackTable).set({ reportedAt: null, reportReason: "" }).where(eq(classFeedbackTable.id, row.id));
  res.json({ ok: true });
});


router.get("/admin/recognition/records", requireAdmin, async (_req, res): Promise<void> => {
  const [profiles, tutors, classes, existingAwards, stickers] = await Promise.all([
    db.select().from(accountProfilesTable).limit(5000),
    db.select().from(tutorsTable).limit(5000),
    db.select().from(classSessionsTable).where(eq(classSessionsTable.status, "completed")).limit(20000),
    db.select().from(achievementAwardsTable).limit(20000),
    db.select().from(studentStickerAwardsTable).orderBy(desc(studentStickerAwardsTable.createdAt)).limit(50000),
  ]);
  const completed = classes.filter(c => c.attended !== false);
  const freshAwards: Array<{profileId:string;code:string;title:string;category:string;certificateType:string;status:string;issuedAt:Date|null}> = [];
  for (const profile of profiles) {
    if (profile.role === "tutor") {
      const tutor = tutors.find(t => t.profileId === profile.id);
      if (!tutor) continue;
      for (const hours of [50,100]) if (Number(tutor.teachingHours) >= hours) freshAwards.push({
        profileId:profile.id, code:`tutor-hours-${hours}`, title:`${hours} Teaching Hours`, category:"tutor",
        certificateType:hours===100?"badge+appreciation+experience":"badge+appreciation", status:"pending", issuedAt:null,
      });
      const myClasses = completed.filter(c => c.tutorId === tutor.id);
      const months = new Set(myClasses.map(c => { const d=c.completedAt??c.updatedAt??c.createdAt; return `${d.getUTCFullYear()}-${d.getUTCMonth()}`; })).size;
      for(let m=6;m<=months;m+=6) freshAwards.push({
        profileId:profile.id, code:`tutor-active-months-${m}`,
        title:m%12===0?`${m/12} Year${m===12?"":"s"} Active Teaching`:`${m} Months Active Teaching`,
        category:"tutor",certificateType:"badge+appreciation+experience",status:"pending",issuedAt:null,
      });
    } else {
      const count = completed.filter(c => c.studentProfileId === profile.id).length;
      const milestones = [{n:1,t:"First Step"},{n:5,t:"Learning Explorer"},{n:10,t:"Rising Star"},{n:25,t:"Knowledge Seeker"},{n:50,t:"Super Learner"},{n:100,t:"Learnora Champion"},{n:150,t:"Learning Hero"},{n:200,t:"Master Learner"},{n:250,t:"Brilliant Achiever"},{n:300,t:"Learning Legend"}];
      for(let n=350;n<=count;n+=50)milestones.push({n,t:`Learning Level ${n}`});
      for(const level of milestones)if(count>=level.n)freshAwards.push({
        profileId:profile.id,code:`student-classes-${level.n}`,title:level.t,category:"student",
        certificateType:level.n%100===0?"badge+appreciation":"badge",
        status:level.n%100===0?"pending":"issued",issuedAt:level.n%100===0?null:new Date(),
      });
    }
  }
  const known = new Set(existingAwards.map(a=>`${a.profileId}:${a.code}`));
  const missing = freshAwards.filter(a=>!known.has(`${a.profileId}:${a.code}`));
  if(missing.length)await db.insert(achievementAwardsTable).values(missing as any).onConflictDoNothing();
  const awards = await db.select().from(achievementAwardsTable).limit(20000);
  const result = profiles.filter(p => ["student","parent","tutor"].includes(p.role)).map(profile => {
    const mine = completed.filter(c => profile.role === "tutor"
      ? tutors.some(t => t.profileId === profile.id && t.id === c.tutorId)
      : c.studentProfileId === profile.id);
    const tutor = tutors.find(t => t.profileId === profile.id);
    const myAwards = awards.filter(a => a.profileId === profile.id);
    const myStickers = stickers.filter(a => a.studentProfileId === profile.id);
    const activeMonths = new Set(mine.map(c => { const d = c.completedAt ?? c.updatedAt ?? c.createdAt; return `${d.getUTCFullYear()}-${d.getUTCMonth()}`; })).size;
    const latestClass = mine.map(c => c.completedAt ?? c.updatedAt ?? c.createdAt).sort((a,b) => b.getTime()-a.getTime())[0];
    const isActive = Boolean(latestClass && Date.now() - latestClass.getTime() <= 30 * 24 * 60 * 60 * 1000);
    return {
      profileId: profile.id, name: profile.displayName, role: profile.role, isActive,
      completedClasses: mine.length, teachingHours: profile.role === "tutor" ? tutor?.teachingHours ?? 0 : 0,
      activeMonths: profile.role === "tutor" ? activeMonths : 0,
      achievements: myAwards.map(a => ({ id:a.id, title:a.title, category:a.category, certificateType:a.certificateType, status:a.status, earnedAt:a.earnedAt, issuedAt:a.issuedAt })),
      stickers: myStickers.map(a => ({ collection:a.collection, stickerCode:a.stickerCode, createdAt:a.createdAt, tutorProfileId:a.tutorProfileId })),
      stickerCount: myStickers.length,
    };
  });
  res.json(result);
});



/** Razorpay is prepared but stays off until the owner adds server-side credentials. */
function razorpayCredentialsConfigured(mode: string) {
  const prefix = mode === "live" ? "RAZORPAY_LIVE" : "RAZORPAY_TEST";
  return Boolean(process.env[`${prefix}_KEY_ID`] && process.env[`${prefix}_KEY_SECRET`]);
}

router.get("/admin/razorpay-settings", requireAdmin, async (_req, res): Promise<void> => {
  const [settings] = await db.select().from(razorpaySettingsTable).where(eq(razorpaySettingsTable.id, "main")).limit(1);
  const mode = settings?.mode === "live" ? "live" : "test";
  const credentialsConfigured = razorpayCredentialsConfigured(mode);
  res.json({ enabled: Boolean(settings?.enabled) && credentialsConfigured, requestedEnabled: Boolean(settings?.enabled), mode, credentialsConfigured, platformFeePercent: 5 });
});

router.put("/admin/razorpay-settings", requireAdmin, async (req, res): Promise<void> => {
  const mode = req.body?.mode === "live" ? "live" : "test";
  const enabled = req.body?.enabled === true;
  const credentialsConfigured = razorpayCredentialsConfigured(mode);
  if (enabled && !credentialsConfigured) {
    res.status(400).json({ error: `Add RAZORPAY_${mode.toUpperCase()}_KEY_ID and RAZORPAY_${mode.toUpperCase()}_KEY_SECRET privately in Render before enabling this mode.` });
    return;
  }
  const [saved] = await db.insert(razorpaySettingsTable).values({ id: "main", enabled, mode, updatedAt: new Date() })
    .onConflictDoUpdate({ target: razorpaySettingsTable.id, set: { enabled, mode, updatedAt: new Date() } }).returning();
  res.json({ enabled: saved.enabled, requestedEnabled: saved.enabled, mode: saved.mode, credentialsConfigured, platformFeePercent: 5 });
});

router.get("/admin/policies", requireAdmin, async (_req, res): Promise<void> => {
  const [policy] = await db.select().from(policiesTable).where(eq(policiesTable.id, "main")).limit(1);
  res.json(policy ?? { content: "", published: false });
});
router.put("/admin/policies", requireAdmin, async (req, res): Promise<void> => {
  const content = text(req.body?.content, 30000);
  const published = req.body?.published === true;
  const [saved] = await db.insert(policiesTable).values({ id: "main", content, published, updatedAt: new Date() })
    .onConflictDoUpdate({ target: policiesTable.id, set: { content, published, updatedAt: new Date() } }).returning();
  res.json(saved);
});

export default router;
