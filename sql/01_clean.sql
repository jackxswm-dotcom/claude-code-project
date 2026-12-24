-- 清洗层：raw（两张年度表合并，带 sheet 与 rn）-> clean
-- 每条规则按顺序打标签，一行只归入第一个命中的原因，方便逐项对账。
CREATE OR REPLACE TABLE tagged AS
WITH k AS (
  SELECT *, upper(trim(StockCode)) AS sku,
         -- 两张年度表在 2010-12-01~12-09 重叠：表1内的第 n 次出现 与 表2内的第 n 次出现 视为同一行
         row_number() OVER (PARTITION BY sheet, Invoice, StockCode, Description, Quantity,
                            InvoiceDate, Price, CustomerID, Country ORDER BY rn) AS nth
  FROM raw
), d AS (
  SELECT *, count(*) OVER (PARTITION BY nth, Invoice, StockCode, Description, Quantity,
                           InvoiceDate, Price, CustomerID, Country ORDER BY sheet
                           ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS seen
  FROM k
)
SELECT *, CASE
    WHEN seen > 0                                       THEN '1 跨表重复行'
    WHEN Invoice LIKE 'C%'                              THEN '2 取消单'
    WHEN Quantity <= 0                                  THEN '3 数量≤0（盘亏/报损）'
    WHEN Price <= 0                                     THEN '4 单价≤0'
    WHEN NOT regexp_full_match(sku, '[0-9]{5}[A-Z]*|DCGS[0-9]{4}N?|DCGSS(BOY|GIRL)|SP1002')   THEN '5 非商品编码（邮费/手续费等）'
    ELSE '0 保留' END AS reason
FROM d;

CREATE OR REPLACE TABLE clean AS
SELECT Invoice, sku, Description, Quantity, InvoiceDate, Price, CustomerID, Country,
       date_diff('week', DATE '2009-11-30', CAST(InvoiceDate AS DATE)) AS wk   -- 周一为一周开始
FROM tagged WHERE reason = '0 保留';
