-- 分类层：ABC 按前 90 周销售额累计占比 80%/95%，XYZ 按 90 周（含零销量周）需求变异系数 0.5/1.0
CREATE OR REPLACE TABLE classes AS
WITH grid AS (
  SELECT p.sku, w.wk, coalesce(x.qty, 0) AS q
  FROM pool p JOIN range(0, 90) w(wk) ON true
  LEFT JOIN weekly x ON x.sku = p.sku AND x.wk = w.wk
), cv AS (
  SELECT sku, avg(q) AS mean_q, stddev_samp(q) / avg(q) AS cv,
         count(*) * 1.0 / sum(CASE WHEN q > 0 THEN 1 ELSE 0 END) AS adi
  FROM grid GROUP BY 1
), r AS (
  SELECT sku, rev90,
         (sum(rev90) OVER (ORDER BY rev90 DESC, sku) - rev90) / sum(rev90) OVER () AS cum_before
  FROM pool
), price AS (
  SELECT sku, median(Price) AS price FROM clean WHERE wk < 90 GROUP BY 1
), names AS (
  SELECT sku, Description AS name FROM (
    SELECT sku, Description, row_number() OVER (PARTITION BY sku ORDER BY count(*) DESC, Description) AS k
    FROM clean WHERE Description IS NOT NULL GROUP BY sku, Description) WHERE k = 1
)
SELECT p.sku, n.name, p.active_weeks, p.first_wk, p.qty90, p.rev90, cv.mean_q, cv.cv, cv.adi, price.price,
       CASE WHEN r.cum_before < .80 THEN 'A' WHEN r.cum_before < .95 THEN 'B' ELSE 'C' END AS abc,
       CASE WHEN cv.cv <= .5 THEN 'X' WHEN cv.cv <= 1 THEN 'Y' ELSE 'Z' END AS xyz
FROM pool p JOIN cv USING (sku) JOIN r USING (sku) JOIN price USING (sku) LEFT JOIN names n USING (sku)
ORDER BY p.rev90 DESC, p.sku;
