// Dates are integer civil days, independent of the browser's time zone.
const Metro = (() => {
  const DAY = 86400000;
  const iso = d => new Date(d * DAY).toISOString().slice(0, 10);
  function day(s) {
    const d = Date.parse(s + 'T00:00:00Z') / DAY;
    if (!Number.isInteger(d) || iso(d) !== s) throw Error('请输入有效日期');
    return d;
  }
  const weekday = d => new Date(d * DAY).getUTCDay();
  const exceptions = new Map();
  function schedule(year, ranges, shifts) {
    for (const [label, from, to] of ranges) {
      for (let d = day(`${year}-${from}`); d <= day(`${year}-${to}`); d++) exceptions.set(d, {work:false,label});
    }
    for (const s of shifts) exceptions.set(day(`${year}-${s}`), {work:true,label:'补班'});
  }
  schedule(2026, [['元旦','01-01','01-03'],['春节','02-15','02-23'],['清明','04-04','04-06'],['劳动节','05-01','05-05'],['端午','06-19','06-21'],['中秋','09-25','09-27'],['国庆','10-01','10-07']], ['01-04','02-14','02-28','05-09','09-20','10-10']);
  schedule(2027, [['元旦','01-01','01-03'],['春节','02-05','02-13'],['清明','04-03','04-05'],['劳动节','05-01','05-05'],['端午','06-09','06-09'],['中秋','09-15','09-15'],['国庆','10-01','10-07']], ['01-31','02-14','05-08','09-26','10-09']);
  const isWork = d => exceptions.get(d)?.work ?? (weekday(d) !== 0 && weekday(d) !== 6);
  const ridesOn = (d, daily, overrides = {}) => Object.hasOwn(overrides, iso(d)) ? overrides[iso(d)] : (isWork(d) ? daily : 0);
  const passes = {A:[35,190], B:[45,210], C:[60,270], D:[90,390]};
  const VALID_DAYS = 31;
  // partial counts rides already covered on the first day before this pass starts.
  function consume(start, partial, type, daily, overrides = {}) {
    const expiry = start + VALID_DAYS - 1;
    let left = passes[type][0];
    for (let d = start; ; d++) {
      const demand = ridesOn(d, daily, overrides);
      if (!demand) continue;
      const skip = d === start ? partial : 0;
      const used = d <= expiry ? Math.min(left, demand - skip) : 0;
      left -= used;
      if (skip + used < demand) return {next:d, partial:skip + used, expiry, left};
    }
  }
  function compare({next, partial}, cents, daily, overrides = {}) {
    const end = next + VALID_DAYS - 1;
    let rides = -partial;
    for (let d = next; d <= end; d++) rides += ridesOn(d, daily, overrides);
    const options = [{type:'单次', covered:0, cost:rides*cents}, ...Object.entries(passes).map(([type,[qty,yuan]]) => ({type,covered:Math.min(qty,rides),cost:yuan*100 + Math.max(0,rides-qty)*cents}))];
    const best = options.reduce((a,b) => b.cost < a.cost ? b : a);
    return {next,end,partial,rides,options,best};
  }
  function plan(date, type, cents, daily = 2, overrides = {}) {
    if ((type !== 'none' && !Object.hasOwn(passes,type)) || !Number.isSafeInteger(cents) || cents < 1 || cents > 1000000 || !Number.isInteger(daily) || daily < 1 || daily > 20) throw Error('请检查票价、套餐和通勤次数');
    function firstRide(from) {
      while (!ridesOn(from, daily, overrides)) from++;
      return {next:from, partial:0};
    }
    const start = day(date);
    const current = type === 'none' ? null : consume(start, 0, type, daily, overrides);
    const first = compare(current ?? firstRide(start), cents, daily, overrides);
    let cursor;
    if (first.best.type === '单次') {
      cursor = firstRide(first.end + 1);
    } else {
      cursor = consume(first.next, first.partial, first.best.type, daily, overrides);
    }
    return {current, cycles:[first, compare(cursor, cents, daily, overrides)]};
  }
  return {day,iso,weekday,exceptions,isWork,passes,plan};
})();
if (typeof module !== 'undefined') module.exports = Metro;
