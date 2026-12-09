import { jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
export type OfflineTutorOffer = { title:string; description:string; location:string; subjects:string; qualifications:string; workHours:string; compensation:string; vacancies:string; joiningDate:string; deadline:string; contactNote:string; published:boolean };
export type OfflineTutorApplication = { profileId:string; name:string; city:string; state:string; appliedAt:string; status:"new"|"reviewed"|"shortlisted"|"rejected"; phone?:string; email?:string; qualification?:string; experience?:string; availability?:string; note?:string; cvName?:string; cvData?:string };
export const offlineTutorOpportunityTable = pgTable("learnora_offline_tutor_opportunity", {
 id:text("id").primaryKey().default("main"),
 offer:jsonb("offer").$type<OfflineTutorOffer>().notNull(),
 applications:jsonb("applications").$type<OfflineTutorApplication[]>().notNull().default([]),
 updatedAt:timestamp("updated_at",{withTimezone:true}).notNull().defaultNow()
});
