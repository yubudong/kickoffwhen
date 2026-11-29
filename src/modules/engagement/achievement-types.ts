import { z } from 'zod';
import { dateSchema } from '@/modules/todos/validation';
export const achievementCategorySchema=z.enum(['certificate','exam','competition','other']);
export const achievementContentSchema=z.object({category:achievementCategorySchema,title:z.string().trim().max(120),date:dateSchema,description:z.string().trim().max(2000),subject:z.string().trim().max(40).default(''),score:z.number().finite().min(0).max(10000).nullable().default(null),fullMarks:z.number().finite().min(1).max(10000).default(100),previousScore:z.number().finite().min(0).max(10000).nullable().default(null),previousFullMarks:z.number().finite().min(1).max(10000).default(100),proofIds:z.array(z.string().uuid()).max(20).default([])}).strict();
export type AchievementContent=z.infer<typeof achievementContentSchema>;
export function validateAchievementSubmission(content:AchievementContent,today:string){if(!content.title.trim()||!content.description.trim())throw new Error('ACHIEVEMENT_DETAILS_REQUIRED');if(content.date>today)throw new Error('ACHIEVEMENT_DATE_FUTURE');if(content.category==='exam'&&(!content.subject.trim()||content.score===null||content.score>content.fullMarks||(content.previousScore!==null&&content.previousScore>content.previousFullMarks)))throw new Error('ACHIEVEMENT_SCORE_INVALID')}
export const achievementChildCommandSchema=z.discriminatedUnion('action',[
 z.object({action:z.literal('create'),commandId:z.string().uuid(),content:achievementContentSchema}).strict(),
 z.object({action:z.literal('save'),commandId:z.string().uuid(),revision:z.number().int().positive(),content:achievementContentSchema}).strict(),
 z.object({action:z.literal('submit'),commandId:z.string().uuid(),revision:z.number().int().positive(),content:achievementContentSchema}).strict(),
 z.object({action:z.literal('withdraw'),commandId:z.string().uuid(),revision:z.number().int().positive()}).strict(),
]);
export const achievementReviewSchema=z.object({action:z.literal('review'),commandId:z.string().uuid(),revision:z.number().int().positive(),round:z.number().int().positive(),decision:z.enum(['approved','needs_info','rejected']),coins:z.number().int().min(0).max(10000),note:z.string().trim().max(2000)}).strict().refine(v=>v.decision==='approved'?v.coins>0:v.coins===0&&!!v.note,{message:'请核对奖励金额和审核说明'});
export type AchievementCommand=z.input<typeof achievementChildCommandSchema>;
export type AchievementReview=z.input<typeof achievementReviewSchema>;
export const achievementCategoryLabels:Record<AchievementContent['category'],string>={certificate:'获得奖状',exam:'考试进步',competition:'比赛获奖',other:'其他成长'};
export const achievementStatusLabels:Record<string,string>={draft:'草稿',pending:'待家长审核',needs_info:'待补充',approved:'已奖励',rejected:'未通过'};
export type AchievementItem={id:string;childId:string;childName:string;status:string;revision:number;round:number;content:AchievementContent;coins:number;note:string;updatedAt:string;submittedAt:string|null;reviewedAt:string|null;duplicates:Array<{id:string;title:string;date:string;status:string;coins:number}>};
export type AchievementDetail=AchievementItem&{submissions:Array<{round:number;content:AchievementContent;submittedAt:string}>;events:Array<{id:string;action:string;round:number;note:string;coins:number;createdAt:string}>};
export type AchievementList={items:AchievementItem[];counts:{pending:number;needsInfo:number;approved:number};limit:number};

export function achievementSimilar(a:AchievementContent,b:AchievementContent){const normalize=(value:string)=>value.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'');const days=Math.abs(Date.parse(a.date)-Date.parse(b.date))/86400000;return a.category===b.category&&days<=30&&(normalize(a.title)===normalize(b.title)||(days<=7&&a.category==='exam'&&normalize(a.subject)===normalize(b.subject)))}
