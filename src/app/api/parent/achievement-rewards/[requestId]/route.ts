import { achievementHandler } from '@/modules/engagement/achievement-http';
export async function GET(request:Request,context:RouteContext<'/api/parent/achievement-rewards/[requestId]'>){return achievementHandler(request,'parent',(await context.params).requestId,false)}
export async function POST(request:Request,context:RouteContext<'/api/parent/achievement-rewards/[requestId]'>){return achievementHandler(request,'parent',(await context.params).requestId,false)}
