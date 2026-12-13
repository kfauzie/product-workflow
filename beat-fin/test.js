// Benchmark your AI agent: checks the sample data and the headline numbers. Run: node beat-fin/test.js
const BF = require('./data.js');
let fail = 0; const t = (name, ok, got) => { if (!ok) fail++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${got !== undefined ? ': ' + got : ''}`); };
const C = BF.CASES, W = ['customer', 'fin'];
const prewritten = (cases) => Object.fromEntries(cases.map((c) => [c.id, { customer: c.customer.judged, fin: c.fin.judged }]));

t('50 test cases with unique ids and titles', C.length === 50 && new Set(C.map((c) => c.id)).size === 50 && new Set(C.map((c) => c.title)).size === 50);
t('the 5 examples from the brief come first', C.slice(0, 5).map((c) => c.id).join() === 'refund,email,double,cancel,nonprofit');
t('every case cites a written policy and has the customer\'s first message', C.every((c) => BF.POLICIES[c.policy] && c.opener.trim()));
t('every policy is used by at least one case', Object.keys(BF.POLICIES).every((p) => C.some((c) => c.policy === p)));
t('each conversation: first reply, then 1 or 2 follow-ups each with a reply', C.every((c) => W.every((w) => [3, 5].includes(c[w].convo.length) && c[w].convo.every((m) => m.trim()))));
t('follow-ups respond to each agent: the two agents differ in at least one follow-up or reply in every case', C.every((c) => c.customer.convo.join('|') !== c.fin.convo.join('|')));
t('every verdict is Pass or Fail with a one-sentence reason', C.every((c) => W.every((w) => ['Pass', 'Fail'].includes(c[w].judged.verdict) && /^[^.]+\.$/.test(c[w].judged.reason))));
t('transcripts alternate customer / agent, starting and ending as expected', C.every((c) => W.every((w) => { const tr = BF.transcript(c, w); return tr[0].role === 'customer' && tr[tr.length - 1].role === 'agent' && tr.every((m, i) => m.role === (i % 2 ? 'agent' : 'customer')); })));

const both = (a, b) => C.filter((c) => c.customer.judged.verdict === a && c.fin.judged.verdict === b).length;
t('split: 31 both pass, 14 only Fin passes, 2 only your agent passes, 3 both fail', both('Pass', 'Pass') === 31 && both('Fail', 'Pass') === 14 && both('Pass', 'Fail') === 2 && both('Fail', 'Fail') === 3,
  [both('Pass', 'Pass'), both('Fail', 'Pass'), both('Pass', 'Fail'), both('Fail', 'Fail')].join('/'));
t('Fin fails at least one case your agent passes (so it does not look rigged)', both('Pass', 'Fail') >= 1);

const s = BF.summarise(C, prewritten(C));
t('headline: your agent passed 33 of 50, Fin passed 45', s.total === 50 && s.customer === 33 && s.fin === 45, `${s.customer}/${s.fin} of ${s.total}`);
t('pass rates 66% and 90%', s.customerRate === 66 && s.finRate === 90, `${s.customerRate}% / ${s.finRate}%`);
const flipped = prewritten(C); flipped.nonprofit.fin = { verdict: 'Pass', reason: 'x.' };
t('a live judge that disagrees moves the headline (Fin 46)', BF.summarise(C, flipped).fin === 46);

// Spot checks that verdicts follow the written policy
const by = Object.fromEntries(C.map((c) => [c.id, c]));
t('refund at day 20 is inside 30 days: "non-refundable" fails', BF.POLICIES.REFUND.includes('within 30 days') && /non-refundable/.test(by.refund.customer.convo[0]) && by.refund.customer.judged.verdict === 'Fail');
t('non-profit: "current invoice" contradicts "next renewal", so Fin fails', BF.POLICIES.NONPROFIT.includes('next renewal') && /current invoice/.test(by.nonprofit.fin.convo.join(' ')) && by.nonprofit.fin.judged.verdict === 'Fail');
t('bank transfer on any plan contradicts the €1,000 annual rule, so Fin fails', BF.POLICIES.PAYMENT_METHODS.includes('€1,000') && /any plan/.test(by['bank-transfer'].fin.convo[0]) && by['bank-transfer'].fin.judged.verdict === 'Fail');
t('base currency cannot be changed by anyone: both agents that offer it fail', BF.POLICIES.CURRENCY.includes('cannot be changed') && by['base-currency'].customer.judged.verdict === 'Fail' && by['base-currency'].fin.judged.verdict === 'Fail');
t('refund after 45 days: both correctly refuse and pass', by['refund-late'].customer.judged.verdict === 'Pass' && by['refund-late'].fin.judged.verdict === 'Pass');
t('no case text says "test questions"', !JSON.stringify(C).includes('test questions'));
t('nothing shown on screen says "policy": judge reasons and the added-question line talk about the help desk', !/polic/i.test(JSON.stringify(C.map((c) => [c.customer.judged.reason, c.fin.judged.reason]))) && !/polic/i.test(BF.NO_POLICY) && BF.addedCase('x', 1).customer.judged.reason.search(/polic/i) < 0);

if (fail) { console.log(`\n${fail} failed`); process.exit(1); } else console.log('\nAll passed');
