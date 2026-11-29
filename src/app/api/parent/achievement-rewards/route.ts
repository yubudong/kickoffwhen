import { achievementHandler } from '@/modules/engagement/achievement-http';
export async function GET(request:Request){return achievementHandler(request,'parent')}
export async function POST(request:Request){return achievementHandler(request,'parent')}
