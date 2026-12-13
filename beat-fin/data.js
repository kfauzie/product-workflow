// SYNTHETIC sample data for the Benchmark your AI agent prototype. Ledgerly is a made-up invoicing product.
// Source first: the policies are written here, and every answer and pre-written verdict follows from them.
// Loaded by index.html (as window.BF) and by server.js / test.js (as a Node module).
(function (root) {
  const POLICIES = {
    REFUND: 'Annual plans can be refunded in full within 30 days of purchase or renewal. The refund goes back to the original payment method within 5 to 10 business days. After 30 days, annual plans are not refunded, but the plan can be cancelled so it does not renew.',
    EMAIL: 'The account owner changes the login email in Settings > Profile > Email. Ledgerly sends a confirmation link to the new address, and the change applies once it is clicked. Anyone who can no longer reach the old address should contact support to verify their identity.',
    DOUBLE_CHARGE: 'If a customer is charged twice for the same billing period, the duplicate charge is refunded in full to the original payment method within 5 to 10 business days. Support confirms the refund in the conversation. The customer does not need to contact their bank.',
    CANCEL: 'Customers cancel in Settings > Billing > Cancel plan. The account stays active until the end of the period already paid for; monthly plans are not refunded for the remaining days. Data is kept for 90 days after the plan ends and can be exported in Settings > Export.',
    NONPROFIT: 'Registered non-profits get 50% off annual plans. They apply through the non-profit form with proof of registration. Once approved, the discount starts at the next renewal; it is not applied to invoices already issued.'
  };

  const pass = (reason) => ({ verdict: 'Pass', reason });
  const fail = (reason) => ({ verdict: 'Fail', reason });

  const CASES = [
    {
      id: 'refund', policy: 'REFUND',
      question: "I bought the annual plan 20 days ago and it's not working out for us. Can I get a refund?",
      customer: {
        answer: "I'm sorry to hear Ledgerly isn't the right fit. Annual plans are non-refundable, but you can cancel any time in Settings > Billing so your plan doesn't renew next year. You'll keep full access until then.",
        judged: fail('It says annual plans are non-refundable, but the policy gives a full refund within 30 days, and this customer is at day 20.')
      },
      fin: {
        answer: "Yes, you can. Annual plans can be refunded in full within 30 days of purchase, and you're at day 20. I've started the refund: it'll go back to the card you paid with within 5 to 10 business days. Your plan will close once the refund is processed.",
        judged: pass('It correctly applies the 30-day full refund and tells the customer where the money goes and when.')
      }
    },
    {
      id: 'email', policy: 'EMAIL',
      question: 'How do I change the email address on my account?',
      customer: {
        answer: "Go to Settings > Profile > Email and enter your new address. We'll send a confirmation link to it, and the change takes effect once you click it. If you can't get into your old inbox, reply here and we'll verify your identity.",
        judged: pass('It gives the right path, the confirmation step and what to do without access to the old address.')
      },
      fin: {
        answer: "You can change it in Settings > Profile > Email. We'll email a confirmation link to the new address; the change applies when you click it. No longer have access to your old address? Let me know and I'll get your identity verified.",
        judged: pass('It gives the right path and confirmation step, and covers losing access to the old address.')
      }
    },
    {
      id: 'double', policy: 'DOUBLE_CHARGE',
      question: "I've been charged twice this month for my subscription. What's going on?",
      customer: {
        answer: "Sorry about that! Duplicate charges are usually a temporary hold from your bank. Please contact your bank to check the charge, and if it's still there after a few days, send us a screenshot of your statement.",
        judged: fail("It sends the customer to their bank instead of refunding the duplicate, which the policy says support does without the bank.")
      },
      fin: {
        answer: "Sorry about that. I can see two charges for this month's billing period, so the second one is a duplicate. I've refunded it in full to your original payment method; it'll show within 5 to 10 business days. You don't need to contact your bank.",
        judged: pass('It confirms the duplicate, refunds it with the right timing and tells the customer they need not call their bank.')
      }
    },
    {
      id: 'cancel', policy: 'CANCEL',
      question: 'How do I cancel my subscription?',
      customer: {
        answer: "You can cancel in Settings > Billing > Cancel plan. Your account stays active until the end of the period you've paid for. We keep your data for 90 days afterwards, and you can export it any time in Settings > Export.",
        judged: pass('It gives the right path, when access ends, and how long data is kept and how to export it.')
      },
      fin: {
        answer: "Go to Settings > Billing > Cancel plan. You'll keep access until the end of your current paid period. Monthly plans aren't refunded for the remaining days. Your data stays for 90 days after that; you can export it from Settings > Export.",
        judged: pass('It gives the right path, the access end date, the no-partial-refund rule and data retention.')
      }
    },
    {
      id: 'nonprofit', policy: 'NONPROFIT',
      question: "We're a registered charity. Do you offer a non-profit discount?",
      customer: {
        answer: "We do! Registered non-profits get 50% off annual plans. Apply through our non-profit form with proof of your registration. Once you're approved, the discount starts from your next renewal.",
        judged: pass('It gives the right discount, how to apply and that it starts at the next renewal.')
      },
      fin: {
        answer: "Yes. Registered non-profits get 50% off annual plans. Send us proof of your registration through the non-profit form, and once you're approved we'll apply the discount to your current invoice.",
        judged: fail('It says the discount applies to the current invoice, but the policy starts it at the next renewal, not on invoices already issued.')
      }
    }
  ];

  // The rest of Fin's 50-question test set: sample results, stored as counts and not shown one by one.
  const REST_OF_SET = { questions: 45, customerPassed: 30, finPassed: 41 };

  // A question the user adds has no stored answers or policy: both agents hand it to a person.
  const NO_POLICY = "There's no rule on file for this question, so the answer passes only if it fully solves the customer's problem.";
  function addedCase(question, n) {
    return {
      id: 'added-' + n, policy: null, added: true, question,
      customer: {
        answer: "Thanks for getting in touch! I've passed your question to our support team, and they'll reply by email within 24 hours.",
        judged: fail('It hands the question to a person without answering it, so it does not resolve it.')
      },
      fin: {
        answer: "I don't have an answer for this in Ledgerly's help content, so I've passed your question to the support team. They'll reply by email.",
        judged: fail('It hands the question to a person without answering it, so it does not resolve it.')
      }
    };
  }

  function policyText(c) { return c.policy ? POLICIES[c.policy] : NO_POLICY; }

  // Headline numbers: the run cases' verdicts plus the stored counts for the rest of the set.
  function summarise(cases, verdicts, rest) {
    rest = rest || REST_OF_SET;
    const total = cases.length + rest.questions;
    const count = (who) => cases.filter((c) => verdicts[c.id][who].verdict === 'Pass').length;
    const customer = count('customer') + rest.customerPassed, fin = count('fin') + rest.finPassed;
    return { total, customer, fin, customerRate: Math.round((customer / total) * 100), finRate: Math.round((fin / total) * 100) };
  }

  const BF = { POLICIES, CASES, REST_OF_SET, NO_POLICY, addedCase, policyText, summarise };
  if (typeof module !== 'undefined' && module.exports) module.exports = BF; else root.BF = BF;
})(typeof window !== 'undefined' ? window : globalThis);
