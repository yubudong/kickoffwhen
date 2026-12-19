import { expect, test } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { readFileSync } from 'node:fs';
import { withDatabaseRollback } from '../helpers/database';
import type { DbTransaction } from '@/db/client';
import { user } from '@/modules/auth/schema';
import { families, guardians, children } from '@/modules/families/schema';
import { createEngagementService } from '@/modules/engagement/service';
import { createTodoService } from '@/modules/todos/service';
import { todoTasks, todoRewards } from '@/modules/todos/schema';
import { changeWallet } from '@/modules/engagement/wallet';
import { rewardRequests } from '@/modules/engagement/schema';
async function setup(tx: DbTransaction) { const id = crypto.randomUUID(); await tx.insert(user).values({ id, name: '养成测试', email: id + '@example.test' }); const [f] = await tx.insert(families).values({ name: '养成家庭' }).returning(); const [g] = await tx.insert(guardians).values({ familyId: f.id, authUserId: id }).returning(); const [c, sibling] = await tx.insert(children).values([{ familyId: f.id, nickname: '甲', grade: 5 }, { familyId: f.id, nickname: '乙', grade: 2 }]).returning(); return { scope: { familyId: f.id, childId: c.id }, parent: { role: 'guardian' as const, familyId: f.id, guardianId: g.id }, child: { role: 'child' as const, familyId: f.id, childId: c.id, deviceId: crypto.randomUUID() }, sibling }; }
test('正式迁移的历史积分回填1:1且可重试，不追溯发成长值', () => withDatabaseRollback(async (tx) => { const { parent, child } = await setup(tx); const t = await createTodoService(tx).create(parent, { childId: child.childId, title: '历史任务', date: '2026-09-01', commandId: crypto.randomUUID() }); await tx.insert(todoRewards).values({ todoId: t.id, basePoints: 1, bonusPoints: 6 }); const migration = readFileSync('drizzle/0025_previous_chimera.sql', 'utf8'); const backfill = migration.slice(migration.indexOf('INSERT INTO growth_entries')); for (let i = 0; i < 2; i++)
    for (const statement of backfill.split('--> statement-breakpoint'))
        await tx.execute(sql.raw(statement)); const state = await createEngagementService(tx).list(child); expect(state.wallet).toMatchObject({ coins: 7, growth: 0, fed: 0 }); expect(state.entries).toHaveLength(1); expect(state.entries[0].kind).toBe('historical_points'); }));
test('手动调整仅家长可操作、必须留原因且不能扣除冻结星币', () => withDatabaseRollback(async tx => {
    const { parent, child } = await setup(tx);
    const s = createEngagementService(tx);
    const command = { childId: child.childId, commandId: crypto.randomUUID(), coins: 30, growth: 10, reason: '补记线下任务' };
    await expect(s.adjustBalance(child, command)).rejects.toThrow('FORBIDDEN');
    await expect(s.adjustBalance(parent, { ...command, reason: '' })).rejects.toThrow();
    await s.adjustBalance(parent, command);
    await s.adjustBalance(parent, command);
    const reward = await s.saveReward(parent, { commandId: crypto.randomUUID(), title: '出游', price: 20 });
    await s.requestReward(child, { commandId: crypto.randomUUID(), rewardId: reward!.id });
    await expect(s.adjustBalance(parent, { ...command, commandId: crypto.randomUUID(), coins: -11 })).rejects.toThrow('INSUFFICIENT_BALANCE');
    expect((await s.list(child)).wallet).toMatchObject({ coins: 30, held: 20, growth: 10 });
}));
test('任务编辑可调整奖励与确认方式，旧客户端省略配置不重置奖励', () => withDatabaseRollback(async tx => {
    const { parent, child } = await setup(tx);
    const todos = createTodoService(tx);
    const task = await todos.create(parent, { childId: child.childId, title: '练字', date: '2026-11-24', commandId: crypto.randomUUID(), rewardCoins: 8, rewardGrowth: 50 });
    const retained = await todos.updateManual(parent, task.id, { title: '练字10分钟', requirements: '', date: task.date, expectedUpdatedAt: task.updatedAt.toISOString() });
    expect(retained.rewardCoins).toBe(8);
    const changed = await todos.updateManual(parent, task.id, { title: retained.title, requirements: '', date: retained.date, expectedUpdatedAt: retained.updatedAt.toISOString(), rewardCoins: 3, rewardGrowth: 20, confirmation: 'self' });
    await todos.submit(child, changed.id, 0);
    expect((await createEngagementService(tx).list(child)).wallet).toMatchObject({ coins: 3, growth: 20 });
}));
test('听写奖励可在提交前配置为零星币，不能绕过家长审核且旧版本不能覆盖', () => withDatabaseRollback(async tx => {
    const { parent, child } = await setup(tx);
    const { learningTasks } = await import('@/modules/dictation/task-schema');
    const [dictation] = await tx.insert(learningTasks).values({ familyId: parent.familyId, childId: child.childId, guardianId: parent.guardianId, commandId: crypto.randomUUID(), inputFingerprint: 'c'.repeat(64), mode: 'continuous_batch', taskOrder: 'source', intervalSeconds: 8, repeatCount: 1, speechRate: '1', allowManualReplay: true, maxReviewCards: 0, status: 'completed' }).returning();
    const [task] = await tx.insert(todoTasks).values({ familyId: parent.familyId, childId: child.childId, guardianId: parent.guardianId, commandId: crypto.randomUUID(), title: '听写', date: '2026-11-24', kind: 'dictation', dictationTaskId: dictation.id }).returning();
    const todos = createTodoService(tx);
    const input = { expectedUpdatedAt: task.updatedAt.toISOString(), rewardCoins: 0, rewardGrowth: 20, confirmation: 'self' };
    await todos.configureRewards(parent, task.id, input);
    await expect(todos.configureRewards(parent, task.id, input)).rejects.toThrow('TODO_STALE');
    await todos.submit(child, task.id, 0);
    expect((await createEngagementService(tx).list(child)).wallet.growth).toBe(0);
    await todos.review(parent, task.id, { number: 1, decision: 'approved', bonus: 0, note: '' });
    expect((await createEngagementService(tx).list(child)).wallet).toMatchObject({ coins: 0, growth: 20 });
}));
const date = '2026-11-24';
const habit = (childId: string, extra = {}) => ({ commandId: crypto.randomUUID(), childId, title: '阅读', schedule: 'daily', startDate: date, confirmation: 'self', ...extra });
test('习惯重复生成不重复，自主确认只奖励一次，家长不能跨家庭操作', () => withDatabaseRollback(async (tx) => { const { parent, child, sibling } = await setup(tx); const service = createEngagementService(tx, () => new Date(date + 'T08:00:00Z')); await service.createHabit(parent, habit(child.childId)); await service.ensureHabits(child, date, date); await service.ensureHabits(child, date, date); const todos = createTodoService(tx); const rows = await tx.select().from(todoTasks); const task = rows.find(t => t.childId === child.childId)!; await todos.submit(child, task.id, 0); await expect(todos.submit(child, task.id, 0)).rejects.toThrow('TODO_STALE'); const state = await service.list(child); expect(state.wallet).toMatchObject({ coins: 1, growth: 10, fed: 0 }); expect(state.entries).toHaveLength(1); await expect(service.list({ ...parent, familyId: crypto.randomUUID() }, child.childId)).rejects.toThrow('NOT_FOUND'); expect((await service.list({ ...child, childId: sibling.id })).wallet.coins).toBe(0); }));
test('最多五个活跃习惯，停止保留历史并释放名额', () => withDatabaseRollback(async (tx) => { const { parent, child } = await setup(tx); const s = createEngagementService(tx, () => new Date(date + 'T08:00:00Z')); for (let i = 0; i < 5; i++)
    await s.createHabit(parent, habit(child.childId)); await expect(s.createHabit(parent, habit(child.childId))).rejects.toThrow('HABIT_LIMIT'); const state = await s.list(child); await s.stopHabit(parent, state.habits[0].id); await s.createHabit(parent, habit(child.childId)); expect((await s.list(child)).habits).toHaveLength(6); }));
test('延期与次日自动任务合并且不重复领奖，跳过保留痕迹', () => withDatabaseRollback(async (tx) => { const { parent, child } = await setup(tx); let now = new Date(date + 'T08:00:00Z'); const s = createEngagementService(tx, () => now); await s.createHabit(parent, habit(child.childId)); await s.ensureHabits(child, date, date); let state = await tx.select().from(todoTasks).where(eq(todoTasks.childId, child.childId)); await s.adjustOccurrence(parent, state[0].id, 'postpone', state[0].updatedAt.toISOString()); await expect(s.adjustOccurrence(parent, state[0].id, 'postpone', state[0].updatedAt.toISOString())).rejects.toThrow('TASK_NOT_OPEN'); now = new Date('2026-11-25T08:00:00Z'); await s.ensureHabits(child, '2026-11-25', '2026-11-25'); state = await tx.select().from(todoTasks).where(eq(todoTasks.childId, child.childId)); expect(state.filter(t => t.date === '2026-11-25' && t.status === 'open')).toHaveLength(1); await s.adjustOccurrence(parent, state.find(t => t.status === 'open')!.id, 'skip'); await s.ensureHabits(child, '2026-11-25', '2026-11-25'); expect((await tx.select().from(todoTasks).where(eq(todoTasks.childId, child.childId))).every(t => t.status === 'cancelled')).toBe(true); }));
test('每周次数待审核占位，退回释放，达标后不能多发奖', () => withDatabaseRollback(async (tx) => { const { parent, child } = await setup(tx); let now = new Date(date + 'T08:00:00Z'); const s = createEngagementService(tx, () => now); const h = await s.createHabit(parent, habit(child.childId, { schedule: 'weekly', weeklyTarget: 1, confirmation: 'parent' })); await s.ensureHabits(child, date, date); const [task] = await tx.select().from(todoTasks).where(eq(todoTasks.habitId, h.id)); const todos = createTodoService(tx, () => now); await todos.submit(child, task.id, 0); now = new Date('2026-11-25T08:00:00Z'); await s.ensureHabits(child, '2026-11-25', '2026-11-25'); expect(await tx.select().from(todoTasks).where(eq(todoTasks.habitId, h.id))).toHaveLength(1); await todos.review(parent, task.id, { number: 1, decision: 'rejected', bonus: 0, note: '重新完成' }); await s.ensureHabits(child, '2026-11-25', '2026-11-25'); const all = await tx.select().from(todoTasks).where(eq(todoTasks.habitId, h.id)); expect(all).toHaveLength(2); await todos.submit(child, all.find(t => t.date === '2026-11-25')!.id, 0); await expect(todos.submit(child, task.id, 1)).rejects.toThrow('WEEKLY_LIMIT'); }));
test('投喂幂等，停在门槛等待孵化并保存相册，孩子更换已孵化宠物受限', () => withDatabaseRollback(async (tx) => { const { parent, child, scope } = await setup(tx); const s = createEngagementService(tx); await changeWallet(tx, scope, 'fixture', 'fixture', { growth: 5000 }); await s.choosePet(child, { species: 'dragon', name: '小青' }); const cmd = { commandId: crypto.randomUUID(), amount: 5000 }; await s.feed(child, cmd); await s.feed(child, cmd); let st = await s.list(child); expect(st.wallet).toMatchObject({ growth: 4950, fed: 50 }); expect(st.pet?.stage).toBe(0); await expect(s.feed(child, { ...cmd, commandId: crypto.randomUUID() })).rejects.toThrow('EVOLUTION_READY'); await s.evolve(child); st = await s.list(child); expect(st.pet?.stage).toBe(1); expect(st.memories).toHaveLength(1); await expect(s.choosePet(child, { species: 'fox', name: '月月' })).rejects.toThrow('PARENT_CHANGE_REQUIRED'); await s.choosePet(parent, { childId: child.childId, species: 'fox', name: '月月' }); expect((await s.list(child)).wallet.fed).toBe(50); }));
test('限时祝福购买不激活，主动激活从当前算七天，同种续时且任务加成快照不受晚审核影响', () => withDatabaseRollback(async (tx) => { const { parent, child, scope } = await setup(tx); let now = new Date(); const submitted = now; const s = createEngagementService(tx, () => now); await changeWallet(tx, scope, 'fixture', 'fixture', { coins: 100 }); const buy = { commandId: crypto.randomUUID(), itemKey: 'focus' }; await s.buy(child, buy); await s.buy(child, buy); expect((await s.list(child)).boosts).toHaveLength(0); const use = { commandId: crypto.randomUUID(), itemKey: 'focus' }; await s.useItem(child, use); await s.useItem(child, use); let st = await s.list(child); expect(st.boosts[0].expiresAt.getTime()).toBe(submitted.getTime() + 7 * 86400000); const todos = createTodoService(tx); const t = await todos.create(parent, { childId: child.childId, title: '练字', date, commandId: crypto.randomUUID(), rewardGrowth: 10 }); await todos.submit(child, t.id, 0); now = new Date(submitted.getTime() + 8 * 86400000); await todos.review(parent, t.id, { number: 1, decision: 'approved', bonus: 0, note: '' }); st = await s.list(child); expect(st.wallet.growth).toBe(11); await s.buy(child, { ...buy, commandId: crypto.randomUUID() }); await s.useItem(child, { ...use, commandId: crypto.randomUUID() }); expect((await s.list(child)).boosts[0].expiresAt.getTime()).toBe(now.getTime() + 7 * 86400000); }));
test('永久装饰不能重复买，消费与装备保留账本且不能跨孩子使用', () => withDatabaseRollback(async (tx) => { const { child, scope, sibling } = await setup(tx); const s = createEngagementService(tx); await changeWallet(tx, scope, 'fixture', 'fixture', { coins: 100 }); await s.choosePet(child, { species: 'phoenix', name: '星星' }); await s.buy(child, { commandId: crypto.randomUUID(), itemKey: 'scarf' }); await expect(s.buy(child, { commandId: crypto.randomUUID(), itemKey: 'scarf' })).rejects.toThrow('ALREADY_OWNED'); await s.useItem(child, { commandId: crypto.randomUUID(), itemKey: 'scarf' }); expect((await s.list(child)).pet?.equipped.charm).toBe('scarf'); await expect(s.useItem({ ...child, childId: sibling.id }, { commandId: crypto.randomUUID(), itemKey: 'scarf' })).rejects.toThrow('ITEM_NOT_OWNED'); }));
test('现实奖励冻结防超花，申请保存价格，批准扣款与取消退款均幂等', () => withDatabaseRollback(async (tx) => { const { parent, child, scope } = await setup(tx); const s = createEngagementService(tx); await changeWallet(tx, scope, 'fixture', 'fixture', { coins: 50 }); const r = await s.saveReward(parent, { commandId: crypto.randomUUID(), title: '一起看电影', price: 40 }); const request = { commandId: crypto.randomUUID(), rewardId: r!.id }; const row = await s.requestReward(child, request); await s.requestReward(child, request); expect((await s.list(child)).wallet).toMatchObject({ coins: 50, held: 40, available: 10 }); await expect(s.buy(child, { commandId: crypto.randomUUID(), itemKey: 'focus' })).rejects.toThrow('INSUFFICIENT_BALANCE'); await s.saveReward(parent, { id: r!.id, commandId: crypto.randomUUID(), title: '一起看电影', price: 45 }); await s.decideReward(parent, { id: row!.id, decision: 'approve' }); await s.decideReward(parent, { id: row!.id, decision: 'approve' }); expect((await s.list(child)).wallet).toMatchObject({ coins: 10, held: 0 }); await expect(s.decideReward(child, { id: row!.id, decision: 'cancel' })).rejects.toThrow('INVALID_STATE'); await s.decideReward(parent, { id: row!.id, decision: 'cancel', note: '改天再约' }); await s.decideReward(parent, { id: row!.id, decision: 'cancel' }); expect((await s.list(child)).wallet.coins).toBe(50); expect((await tx.select().from(rewardRequests).where(eq(rewardRequests.id, row!.id)))[0].price).toBe(40); }));
test('每周兑换上限按申请周，取消释放次数，单次奖励完成不能再申请', () => withDatabaseRollback(async (tx) => { const { parent, child, scope } = await setup(tx); const s = createEngagementService(tx); await changeWallet(tx, scope, 'fixture', 'fixture', { coins: 100 }); const r = await s.saveReward(parent, { commandId: crypto.randomUUID(), title: '选择晚餐', price: 5, weeklyLimit: 1 }); const request = () => s.requestReward(child, { commandId: crypto.randomUUID(), rewardId: r!.id }); const a = await request(); await s.decideReward(child, { id: a!.id, decision: 'cancel' }); const b = await request(); await s.decideReward(parent, { id: b!.id, decision: 'approve' }); await s.decideReward(parent, { id: b!.id, decision: 'complete' }); await expect(request()).rejects.toThrow('WEEKLY_LIMIT'); }));

test('多份奖励按申请总价冻结、审批和退款，同一命令不能更改份数或奖励', () => withDatabaseRollback(async tx => {
    const { parent, child, scope } = await setup(tx);
    const s = createEngagementService(tx);
    await changeWallet(tx, scope, 'fixture', 'fixture', { coins: 50 });
    const reward = await s.saveReward(parent, { commandId: crypto.randomUUID(), title: '故事时间', price: 12 });
    const other = await s.saveReward(parent, { commandId: crypto.randomUUID(), title: '桌游时间', price: 12 });
    const command = { commandId: crypto.randomUUID(), rewardId: reward!.id, quantity: 3, expectedPrice: 12 };
    const { id } = (await s.requestReward(child, command))!;
    await expect(s.requestReward(child, command)).resolves.toMatchObject({ id, quantity: 3, price: 36 });
    await expect(s.requestReward(child, { ...command, quantity: 2 })).rejects.toThrow('COMMAND_CONFLICT');
    await expect(s.requestReward(child, { ...command, rewardId: other!.id })).rejects.toThrow('COMMAND_CONFLICT');
    const pending = await s.list(child);
    expect(pending.requests).toMatchObject([{ id, quantity: 3, price: 36, status: 'pending' }]);
    expect(pending.wallet).toMatchObject({ coins: 50, held: 36, available: 14 });
    await expect(s.requestReward(child, { commandId: crypto.randomUUID(), rewardId: other!.id, quantity: 2 })).rejects.toThrow('INSUFFICIENT_BALANCE');
    expect((await s.list(child)).requests).toHaveLength(1);

    await s.saveReward(parent, { id: reward!.id, commandId: crypto.randomUUID(), title: '故事时间', price: 15 });
    await s.decideReward(parent, { id, decision: 'approve' });
    await s.decideReward(parent, { id, decision: 'approve' });
    expect((await s.list(child)).wallet).toMatchObject({ coins: 14, held: 0, available: 14 });
    await s.decideReward(parent, { id, decision: 'cancel' });
    await s.decideReward(parent, { id, decision: 'cancel' });
    const cancelled = await s.list(child);
    expect(cancelled.wallet).toMatchObject({ coins: 50, held: 0, available: 50 });
    expect(cancelled.requests).toMatchObject([{ id, quantity: 3, price: 36, status: 'cancelled' }]);
}));

test('周限额累计申请份数，退回和撤销全额解冻并恢复份额，跨周重置', () => withDatabaseRollback(async tx => {
    const { parent, child, scope } = await setup(tx);
    let now = new Date('2026-11-24T08:00:00Z');
    const s = createEngagementService(tx, () => now);
    await changeWallet(tx, scope, 'fixture', 'fixture', { coins: 100 });
    const reward = await s.saveReward(parent, { commandId: crypto.randomUUID(), title: '选点心', price: 5, weeklyLimit: 5 });
    const request = (quantity: number) => s.requestReward(child, { commandId: crypto.randomUUID(), rewardId: reward!.id, quantity });
    const remaining = async () => (await s.list(child)).rewards.find(r => r.id === reward!.id)!.remainingThisWeek;
    await expect(request(6)).rejects.toThrow('WEEKLY_LIMIT');
    for (const decision of ['reject', 'cancel'] as const) {
        const { id } = (await request(3))!;
        expect(await remaining()).toBe(2);
        expect((await s.list(child)).wallet).toMatchObject({ coins: 100, held: 15, available: 85 });
        await s.decideReward(decision === 'reject' ? parent : child, { id, decision });
        expect(await remaining()).toBe(5);
        expect((await s.list(child)).wallet).toMatchObject({ coins: 100, held: 0, available: 100 });
    }
    const { id } = (await request(3))!;
    await s.decideReward(parent, { id, decision: 'approve' });
    expect(await remaining()).toBe(2);
    await s.decideReward(parent, { id, decision: 'complete' });
    expect(await remaining()).toBe(2);
    await expect(request(3)).rejects.toThrow('WEEKLY_LIMIT');
    await request(2);
    expect(await remaining()).toBe(0);
    now = new Date('2026-12-01T08:00:00Z');
    expect(await remaining()).toBe(5);
}));

test('兑换份数必须为正整数，一次性奖励只允许一份，旧请求默认一份', () => withDatabaseRollback(async tx => {
    const { parent, child, scope } = await setup(tx);
    const s = createEngagementService(tx);
    await changeWallet(tx, scope, 'fixture', 'fixture', { coins: 100 });
    const repeatable = await s.saveReward(parent, { commandId: crypto.randomUUID(), title: '讲故事', price: 5 });
    for (const quantity of [0, -1, 1.5]) {
        await expect(s.requestReward(child, { commandId: crypto.randomUUID(), rewardId: repeatable!.id, quantity })).rejects.toThrow();
    }
    const once = await s.saveReward(parent, { commandId: crypto.randomUUID(), title: '生日礼物', price: 20, repeatable: false });
    const legacy = { commandId: crypto.randomUUID(), rewardId: once!.id };
    await expect(s.requestReward(child, { ...legacy, quantity: 2 })).rejects.toThrow('INVALID_QUANTITY');
    expect((await s.list(child)).requests).toHaveLength(0);
    const { id } = (await s.requestReward(child, legacy))!;
    await expect(s.requestReward(child, { ...legacy, quantity: 1 })).resolves.toMatchObject({ id, quantity: 1, price: 20 });
    expect((await s.list(child)).wallet).toMatchObject({ coins: 100, held: 20, available: 80 });
    await s.decideReward(parent, { id, decision: 'approve' });
    await s.decideReward(parent, { id, decision: 'complete' });
    await expect(s.requestReward(child, { ...legacy, commandId: crypto.randomUUID() })).rejects.toThrow('REWARD_USED');
}));
