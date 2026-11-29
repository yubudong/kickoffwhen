import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { requireParentActor } from '@/modules/auth/parent-access';
import { createAchievementService } from '@/modules/engagement/achievement-service';
import { AchievementBoard } from '@/components/engagement/achievement-board';
export default async function ParentAchievementPage({searchParams}:PageProps<'/parent/achievement-rewards'>){const actor=await requireParentActor(await headers());const service=createAchievementService(),params=await searchParams;let detail=null;if(typeof params.requestId==='string')try{detail=await service.detail(actor,params.requestId)}catch{notFound()}return <AchievementBoard role="parent" initialList={await service.list(actor)} initialDetail={detail}/>}
