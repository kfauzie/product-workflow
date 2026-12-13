// Benchmark your AI agent: checks the sample data and the headline numbers. Run: node beat-fin/test.js
const BF = require('./data.js');
let fail = 0; const t = (name, ok, got) => { if (!ok) fail++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${got !== undefined ? ': ' + got : ''}`); };
const prewritten = (cases) => Object.fromEntries(cases.map((c) => [c.id, { customer: c.customer.judged, fin: c.fin.judged }]));

t('5 example questions, in the order of the brief', BF.CASES.map((c) => c.id).join() === 'refund,email,double,cancel,nonprofit');
t('every case has a policy, both answers and a one-sentence verdict for each', BF.CASES.every((c) => BF.POLICIES[c.policy] && ['customer', 'fin'].every((w) => c[w].answer && ['Pass', 'Fail'].includes(c[w].judged.verdict) && /^[^.]+\.$/.test(c[w].judged.reason))));
t('Fin fails at least one example (so it does not look rigged)', BF.CASES.some((c) => c.fin.judged.verdict === 'Fail'));
t('refund at day 20 is inside the 30-day window: the agent that says "non-refundable" fails', BF.POLICIES.REFUND.includes('within 30 days') && /non-refundable/.test(BF.CASES[0].customer.answer) && BF.CASES[0].customer.judged.verdict === 'Fail');
t('charged twice: sending the customer to their bank fails, per policy', BF.POLICIES.DOUBLE_CHARGE.includes('does not need to contact their bank') && BF.CASES[2].customer.judged.verdict === 'Fail');
t('non-profit: discount on the current invoice contradicts "next renewal", so Fin fails', BF.POLICIES.NONPROFIT.includes('next renewal') && /current invoice/.test(BF.CASES[4].fin.answer) && BF.CASES[4].fin.judged.verdict === 'Fail');

const s = BF.summarise(BF.CASES, prewritten(BF.CASES));
t('headline: your agent passed 33 of 50, Fin passed 45', s.total === 50 && s.customer === 33 && s.fin === 45, `${s.customer}/${s.fin} of ${s.total}`);
t('pass rates 66% and 90%', s.customerRate === 66 && s.finRate === 90, `${s.customerRate}% / ${s.finRate}%`);

const plus = BF.CASES.concat([BF.addedCase('Can I pay by bank transfer?', 1)]);
const s2 = BF.summarise(plus, prewritten(plus));
t('an added question counts in the total and both hand-off answers fail', s2.total === 51 && s2.customer === 33 && s2.fin === 45 && BF.policyText(plus[5]) === BF.NO_POLICY, `${s2.customer}/${s2.fin} of ${s2.total}`);

const flipped = prewritten(BF.CASES); flipped.nonprofit.fin = { verdict: 'Pass', reason: 'x.' };
t('a live judge that disagrees moves the headline (Fin 46)', BF.summarise(BF.CASES, flipped).fin === 46);

if (fail) { console.log(`\n${fail} failed`); process.exit(1); } else console.log('\nAll passed');
