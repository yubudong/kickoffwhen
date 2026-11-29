import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { requireChildActor } from '@/modules/devices/child-actor';
import { createAchievementService } from '@/modules/engagement/achievement-service';
import { AchievementBoard } from '@/components/engagement/achievement-board';
export default async function ChildAchievementPage({searchParams}:PageProps<'/child/achievement-rewards'>){const actor=await requireChildActor(new Request('http://internal.local/child/achievement-rewards',{headers:await headers()}));const service=createAchievementService(),params=await searchParams;let detail=null;if(typeof params.requestId==='string')try{detail=await service.detail(actor,params.requestId)}catch{notFound()}return <AchievementBoard role="child" initialList={await service.list(actor)} initialDetail={detail}/>}
