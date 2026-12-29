/* Vercel で、/ を開いた人を新しい入口へ進める。決まりは entry-rules.cjs（Render と同じ 1 枚）。
   Vercel の環境変数 SCHOOLPARK_ENTRY_ORIGIN を入れて配り直すまで、何もしない。消して配り直せば戻る。
   SCHOOLPARK_ENTRY_FROM に日時を入れておけば、その時刻に自分で切り替わる（配り直しは要らない）。 */
import rules from './entry-rules.cjs';

export const config = { matcher: ['/', '/(.*\\.html)'] };

export default function middleware(request) {
  const origin = String(process.env.SCHOOLPARK_ENTRY_ORIGIN || '').trim().replace(/\/$/, '');
  if (!/^(?:https:\/\/[^/]+|http:\/\/localhost:\d+)$/.test(origin) || !rules.opened(process.env.SCHOOLPARK_ENTRY_FROM)) return;
  const url = new URL(request.url), h = name => request.headers.get(name) || '';
  const go = rules.decide({ origin, path: url.pathname, search: url.search, dest: h('sec-fetch-dest'), site: h('sec-fetch-site'), referer: h('referer'), cookie: h('cookie') });
  if (go.to) return new Response(null, { status: 307, headers: { Location: go.to, 'Cache-Control': 'private, no-store' } });
  if (go.mark) return new Response(null, { headers: { 'x-middleware-next': '1', 'Set-Cookie': rules.MARK } });
}
