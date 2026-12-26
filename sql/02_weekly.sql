-- 周汇总层：SKU × 周（只存有销量的周，补零在下一步做）
CREATE OR REPLACE TABLE weekly AS
SELECT sku, wk, sum(Quantity) AS qty, sum(Quantity * Price) AS rev, count(DISTINCT Invoice) AS orders
FROM clean GROUP BY 1, 2;

-- 入选规则只看前 90 周（wk 0~89），测试期信息不参与
CREATE OR REPLACE TABLE pool AS
SELECT sku, count(*) AS active_weeks, min(wk) AS first_wk, sum(qty) AS qty90, sum(rev) AS rev90
FROM weekly WHERE wk < 90 GROUP BY 1 HAVING count(*) >= 51;
