import { PANELS, type Panel, type Species } from "@petwealth/domain";
import { getDb, sql } from "@petwealth/db";

/**
 * Kits ordered in [from, to), by species and test, for the dashboard and
 * reports. Orders whose kits are linked count those kits (minus cancelled
 * ones). Orders imported from the old app have items but no linked kits, so
 * their kits are counted from the items (a Complete kit is three tests).
 * Refunded and cancelled orders don't count.
 */
export async function kitsOrderedByPanel(from: Date, to: Date): Promise<{ species: Species; panel: Panel; n: number }[]> {
  const a = from.toISOString();
  const b = to.toISOString();
  const allPanels = sql.raw(`array[${PANELS.map((p) => `'${p}'`).join(",")}]`);
  const rows = await getDb().execute<{ species: Species; panel: Panel; n: number }>(sql`
    select species, panel, sum(n)::int as n from (
      select k.species::text as species, k.panel::text as panel, count(*) as n
      from kits k join orders o on o.id = k.order_id
      where o.placed_at >= ${a}::timestamptz and o.placed_at < ${b}::timestamptz
        and o.status not in ('refunded', 'cancelled') and k.status <> 'cancelled'
      group by 1, 2
      union all
      select p.species::text, panel, sum(oi.quantity)
      from orders o
      join order_items oi on oi.order_id = o.id
      join products p on p.id = oi.product_id
      cross join lateral unnest(case when p.test_type::text = 'complete' then ${allPanels} else array[p.test_type::text] end) as panel
      where o.placed_at >= ${a}::timestamptz and o.placed_at < ${b}::timestamptz
        and o.status not in ('refunded', 'cancelled')
        and not exists (select 1 from kits k where k.order_id = o.id)
      group by 1, 2
    ) x
    group by 1, 2`);
  return [...rows].map((r) => ({ species: r.species, panel: r.panel, n: Number(r.n) }));
}
