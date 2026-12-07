const test = require('node:test');
const assert = require('node:assert/strict');
const { plan, day, iso, isWork, exceptions } = require('./planner');

test('无票时从首次实际乘车开始，不虚构当前票', () => {
  const r = plan('2027-01-01', 'none', 500);
  assert.equal(r.current, null);
  assert.equal(iso(r.cycles[0].next), '2027-01-04');
  assert.equal(r.cycles[0].best.type, 'B');
  assert.equal(r.cycles[0].partial, 0);
});
test('无票低票价可连续按次付费；两期都计入临时出行', () => {
  const {cycles:[a,b]} = plan('2027-01-01', 'none', 100, 2, {'2027-01-02':1,'2027-02-02':0});
  assert.equal(iso(a.next), '2027-01-02');
  assert.equal(a.best.type, '单次');
  assert.equal(iso(b.next), '2027-02-03');
  assert.equal(b.best.type, '单次');
});

test('12月1日激活，12月31日仍可使用；元旦后开始第一期', () => {
  const {current, cycles:[a,b]} = plan('2026-12-01','D',500);
  assert.equal(iso(current.expiry),'2026-12-31');
  assert.equal(current.left,44);
  assert.equal(iso(a.next),'2027-01-04'); assert.equal(a.best.type,'B');
  assert.equal(iso(b.next),'2027-02-02'); assert.equal(b.partial,1);
  assert.equal(b.best.type,'单次');
});
test('同日旧票只覆盖去程；不买票满31天后再评估', () => {
  const {cycles:[a,b]} = plan('2027-01-04','A',500);
  assert.equal(iso(a.next),'2027-01-27'); assert.equal(a.partial,1);
  assert.equal(a.rides,37); assert.equal(a.best.type,'单次');
  assert.equal(iso(b.next),'2027-03-01'); assert.equal(b.partial,0);
  assert.equal(b.best.type,'B');
});
test('第一期新票次数未用尽，到期后跳过春节，补班日开始第二期', () => {
  const {cycles:[a,b]} = plan('2026-12-07','B',500);
  assert.equal(iso(a.next),'2027-01-07'); assert.equal(a.best.type,'B');
  assert.equal(a.rides,44); assert.equal(iso(b.next),'2027-02-14');
  assert.equal(b.best.cost,21500);
});
test('临时出行覆盖默认休息日和工作日安排', () => {
  const r = plan('2027-02-05','A',500,2,{'2027-02-06':2,'2027-02-08':0});
  assert.equal(r.current.left,1);
  assert.equal(r.cycles[0].rides,44);
});
test('未公布年份不标休班，跨闰月仍按自然日计算', () => {
  assert.equal(exceptions.has(day('2028-01-01')),false); assert.equal(isWork(day('2028-02-29')),true);
  assert.equal(iso(plan('2028-02-01','D',500).current.expiry),'2028-03-02');
});
