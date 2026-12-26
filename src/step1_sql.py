"""原始 xlsx -> DuckDB -> 清洗 / 周汇总 / ABC-XYZ。用法: python src/step1_sql.py data/online_retail_II.xlsx"""
import sys, json, pathlib, duckdb, pandas as pd
ROOT = pathlib.Path(__file__).resolve().parents[1]

def main(xlsx):
    pq = ROOT/'results/raw.parquet'
    if not pq.exists():
        parts = []
        for i, (name, d) in enumerate(pd.read_excel(xlsx, sheet_name=None, engine='calamine', dtype={'Invoice': str, 'StockCode': str,
                                                    'Description': str, 'Customer ID': str, 'Country': str}).items()):
            d.columns = ['Invoice','StockCode','Description','Quantity','InvoiceDate','Price','CustomerID','Country']
            d['sheet'] = i; parts.append(d); print(name, len(d))
        raw = pd.concat(parts, ignore_index=True); raw['rn'] = range(len(raw)); raw.to_parquet(pq)
    db = ROOT/'results/retail.duckdb'; db.unlink(missing_ok=True)
    con = duckdb.connect(str(db))
    con.execute(f"CREATE TABLE raw AS SELECT * FROM '{pq}'")
    for f in sorted((ROOT/'sql').glob('*.sql')): con.execute(f.read_text())
    recon = con.sql("SELECT reason, count(*) n FROM tagged GROUP BY 1 ORDER BY 1").df()
    con.sql("SELECT * FROM classes").df().to_csv(ROOT/'results/classes.csv', index=False)
    con.sql("SELECT w.sku, w.wk, w.qty FROM weekly w JOIN pool USING (sku) ORDER BY 1,2").df().to_csv(ROOT/'results/weekly_pool.csv', index=False)
    con.sql("SELECT wk, sum(qty) qty, sum(rev) rev, sum(orders) orders FROM weekly GROUP BY 1 ORDER BY 1").df().to_csv(ROOT/'results/weekly_total.csv', index=False)
    one = lambda q: con.execute(q).fetchone()
    meta = dict(raw=one("SELECT count(*) FROM raw")[0], recon=recon.to_dict('records'), clean=one("SELECT count(*) FROM clean")[0],
        skus_all=one("SELECT count(DISTINCT sku) FROM clean")[0], pool=one("SELECT count(*) FROM pool")[0],
        first=str(one("SELECT min(InvoiceDate) FROM clean")[0]), last=str(one("SELECT max(InvoiceDate) FROM clean")[0]),
        customers=one("SELECT count(DISTINCT CustomerID) FROM clean")[0], countries=one("SELECT count(DISTINCT Country) FROM clean")[0],
        rev=one("SELECT sum(Quantity*Price) FROM clean")[0], uk_rev=one("SELECT sum(Quantity*Price) FROM clean WHERE Country='United Kingdom'")[0],
        test_rev_share=one("SELECT sum(CASE WHEN p.sku IS NOT NULL THEN rev END)/sum(rev) FROM weekly w LEFT JOIN pool p USING(sku) WHERE wk>=90")[0],
        test_rev_new=one("SELECT sum(CASE WHEN f.m>=52 THEN rev END)/sum(rev) FROM weekly w JOIN (SELECT sku,min(wk) m FROM weekly GROUP BY 1) f USING(sku) WHERE wk>=90")[0],
        within_dups=one("SELECT count(*) FROM (SELECT row_number() OVER (PARTITION BY Invoice,sku,Description,Quantity,InvoiceDate,Price,CustomerID,Country) k FROM clean) WHERE k>1")[0],
        cancelled_units=one("SELECT -sum(Quantity) FROM tagged WHERE reason LIKE '2%'")[0], clean_units=one("SELECT sum(Quantity) FROM clean")[0])
    (ROOT/'results/meta.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1, default=float))
    print(json.dumps(meta, ensure_ascii=False, indent=1, default=float))
main(sys.argv[1])
