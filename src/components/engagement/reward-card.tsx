import Link from 'next/link';
import { useState } from 'react';
import type { EngagementView } from '@/modules/engagement/types';
import styles from './reward-card.module.css';

type Reward = EngagementView['rewards'][number];
type Props = {
  reward: Reward;
  data: EngagementView;
  pending: boolean;
  role: 'parent' | 'child';
  onRequest: (quantity: number) => void;
};

export function RewardCard({ reward, data, pending, role, onRequest }: Props) {
  const [input, setInput] = useState('1');
  const { price, repeatable, weeklyLimit, remainingThisWeek } = reward;
  const requests = data.requests.filter(r => r.rewardId === reward.id);
  const open = requests.find(r => r.status === 'pending' || r.status === 'approved');
  const used = !repeatable && requests.some(r => r.status === 'completed');
  const remaining = remainingThisWeek ?? weeklyLimit;
  const affordable = Math.floor(data.wallet.available / price);
  const max = Math.min(affordable, remaining ?? Infinity, repeatable ? Infinity : 1);
  const quantity = repeatable ? Number(input) : 1;
  const total = quantity * price;
  const valid = (!repeatable || /^\d+$/.test(input)) && quantity > 0 && Number.isSafeInteger(total);
  const locked = pending || !!open || used || max < 1;
  let reason = '';
  if (open) reason = open.status === 'pending' ? '已有申请待家长审核' : '已有奖励待兑现';
  else if (used) reason = '仅限一次，已兑换';
  else if (remaining === 0) reason = '本周份数已用完，下周再来吧';
  else if (affordable < 1) reason = `星币不足，还差 ${price - data.wallet.available} 星币`;
  else if (!valid) reason = '请输入正整数份数';
  else if (quantity > max) reason = affordable === max ? `星币不足，最多可兑换 ${max} 份` : `本周最多还能兑换 ${max} 份`;

  return <article className={styles.card}>
    <span className="item-icon">🎁</span>
    <h3>{reward.title}</h3>
    <p>{reward.description || '和家长一起约定兑现时间。'}</p>
    <small>{repeatable ? '可重复兑换' : '每个孩子仅限一次，限 1 份'}{weeklyLimit != null && ` · 每周限 ${weeklyLimit} 份，本周剩余 ${remaining} 份`}</small>
    <strong>✦ {price} 星币 / 份</strong>
    {role === 'parent' ? <Link className="secondary-button" href="/parent/rewards">在全家奖励设置管理</Link> : <>
      {repeatable && <div className={styles.stepper}>
        <button type="button" aria-label={`减少${reward.title}兑换数量`} disabled={locked || (valid && quantity <= 1)} onClick={() => setInput(String(valid ? Math.min(max, quantity - 1) : 1))}>−</button>
        <input type="number" inputMode="numeric" min={1} max={max} step={1} required aria-label={`${reward.title}兑换数量`} aria-invalid={!locked && !!reason} disabled={locked} value={input} onChange={e => setInput(e.target.value)}/>
        <button type="button" aria-label={`增加${reward.title}兑换数量`} disabled={locked || (valid && quantity >= max)} onClick={() => setInput(String(valid ? quantity + 1 : 1))}>+</button>
      </div>}
      <div className={styles.summary} aria-live="polite">
        <strong>{valid ? `${quantity} 份 · 合计 ${total} 星币` : '合计 —'}</strong>
        {reason ? <small className={styles.reason}>{reason}</small> : repeatable && <small>本次最多可兑换 {max} 份</small>}
      </div>
      <button type="button" disabled={locked || !!reason} onClick={() => onRequest(quantity)}>申请兑换</button>
    </>}
  </article>;
}
