import { achievementHandler } from '@/modules/engagement/achievement-http';
export async function POST(request:Request,context:RouteContext<'/api/child/achievement-rewards/[requestId]/uploads'>){return achievementHandler(request,'child',(await context.params).requestId,true)}
