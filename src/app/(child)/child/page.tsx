import '@/components/engagement/engagement.css';
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { AchievementInbox } from '@/components/engagement/achievement-board';
import { ChildHeader } from "@/components/child/child-header";
import { TodoBoard } from "@/components/todos/todo-board";
import { requireChildActor } from "@/modules/devices/child-actor";
import { getChildProfile } from "@/modules/devices/service";

export default async function ChildHomePage() {
  const requestHeaders = await headers();
  let actor;
  try {
    actor = await requireChildActor(
      new Request("http://internal.local/child", { headers: requestHeaders }),
    );
  } catch (error) {
    if (error instanceof Error && error.message === "CHILD_SESSION_INVALID") {
      redirect("/child/switch");
    }
    throw error;
  }
  const child = await getChildProfile(actor);

  return (
    <div className="child-shell">
      <ChildHeader avatarKey={child.avatarKey} nickname={child.nickname} />
      <main className="page-shell child-page-shell">
        <section className="hero-card child-home-card">
          <div className="growth-heading"><h1>{child.nickname}的待办清单</h1><Link className="growth-home-link" href="/child/companion">✦ 我的伙伴 · 星币与奖励 →</Link></div>
          <AchievementInbox/>
          <TodoBoard role="child" childName={child.nickname} />
        </section>
      </main>
    </div>
  );
}
