// 每页一个大读数：前半句 + 数字 + 后半句。字号按位数自动收缩，长数字也不会撑破
export default function Read({ a, n, b, as: T = 'h1' }) { return <T className="read">{a}<strong style={{ '--n': String(n).length }}>{n}</strong>{b}</T>; }
export const Dot = ({ r, bad, none }) => <svg viewBox="0 0 16 16" aria-hidden="true"><circle className={none ? 'dx' : bad ? 'd1' : 'd0'} cx="8" cy="8" r={r} strokeDasharray={none ? '2 2' : undefined} /></svg>;
