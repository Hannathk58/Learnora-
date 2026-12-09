import { eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { getAuth } from "@clerk/express";
import { accountProfilesTable, db, offlineTutorOpportunityTable, type OfflineTutorOffer, type OfflineTutorApplication } from "@workspace/db";
import { requireAdmin } from "../lib/admin";
const router:IRouter=Router();
const blank:OfflineTutorOffer={title:"Offline Tutor Opportunities",description:"",location:"",subjects:"",qualifications:"",workHours:"",compensation:"",vacancies:"",joiningDate:"",deadline:"",contactNote:"",published:false};
async function read(){const [r]=await db.select().from(offlineTutorOpportunityTable).where(eq(offlineTutorOpportunityTable.id,"main")).limit(1);return r??{id:"main",offer:blank,applications:[] as OfflineTutorApplication[]};}
router.get("/offline-opportunity",async(req,res):Promise<void>=>{const r=await read();const uid=getAuth(req).userId;let pid="";if(uid){const [p]=await db.select().from(accountProfilesTable).where(eq(accountProfilesTable.clerkUserId,uid)).limit(1);pid=p?.id??"";}res.json({offer:r.offer.published?r.offer:null,hasApplied:!!pid&&r.applications.some(a=>a.profileId===pid)});});
router.get("/admin/offline-opportunity",requireAdmin,async(_req,res):Promise<void>=>{const r=await read();res.json({offer:r.offer,applications:r.applications});});
router.patch("/admin/offline-opportunity",requireAdmin,async(req,res):Promise<void>=>{const b=req.body??{};const offer:OfflineTutorOffer={title:String(b.title??"").trim().slice(0,140)||blank.title,description:String(b.description??"").trim().slice(0,4000),location:String(b.location??"").trim().slice(0,240),subjects:String(b.subjects??"").trim().slice(0,500),qualifications:String(b.qualifications??"").trim().slice(0,1000),workHours:String(b.workHours??"").trim().slice(0,300),compensation:String(b.compensation??"").trim().slice(0,300),vacancies:String(b.vacancies??"").trim().slice(0,100),joiningDate:String(b.joiningDate??"").trim().slice(0,40),deadline:String(b.deadline??"").trim().slice(0,40),contactNote:String(b.contactNote??"").trim().slice(0,500),published:b.published===true};const r=await read();await db.insert(offlineTutorOpportunityTable).values({id:"main",offer,applications:r.applications}).onConflictDoUpdate({target:offlineTutorOpportunityTable.id,set:{offer,updatedAt:new Date()}});res.json({offer});});
router.post("/offline-opportunity/apply",async(req,res):Promise<void>=>{
 const uid=getAuth(req).userId;if(!uid){res.status(401).json({error:"Please sign in as a tutor."});return;}
 const [p]=await db.select().from(accountProfilesTable).where(eq(accountProfilesTable.clerkUserId,uid)).limit(1);
 if(!p||p.role!=="tutor"){res.status(403).json({error:"Only tutors can apply."});return;}
 const r=await read();if(!r.offer.published){res.status(404).json({error:"This opportunity is not open."});return;}
 if(r.applications.some(a=>a.profileId===p.id)){res.status(409).json({error:"You have already applied."});return;}
 const b=req.body??{};const cvData=typeof b.cvData==="string"?b.cvData:"";
 if(cvData.length>7_000_000){res.status(413).json({error:"CV must be smaller than 5 MB."});return;}
 if(cvData&&!/^data:application\/(pdf|msword|vnd\.openxmlformats-officedocument\.wordprocessingml\.document);base64,/.test(cvData)){res.status(400).json({error:"Upload your CV as a PDF or Word document."});return;}
 const application:OfflineTutorApplication={profileId:p.id,name:p.displayName,city:p.city,state:p.state,appliedAt:new Date().toISOString(),status:"new",phone:String(b.phone??"").slice(0,40),email:String(b.email??"").slice(0,160),qualification:String(b.qualification??"").slice(0,500),experience:String(b.experience??"").slice(0,1000),availability:String(b.availability??"").slice(0,300),note:String(b.note??"").slice(0,2000),cvName:String(b.cvName??"").slice(0,180),cvData};
 const applications=[...r.applications,application];
 await db.insert(offlineTutorOpportunityTable).values({id:"main",offer:r.offer,applications}).onConflictDoUpdate({target:offlineTutorOpportunityTable.id,set:{applications,updatedAt:new Date()}});
 res.json({ok:true});
});
export default router;
