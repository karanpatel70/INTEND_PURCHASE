// Demo data for showing the system: demo staff (one per role) and about 22 indents, 2 in each stage.
// The indents go through the real workflow (same checks, history and signatures as the app).
//
// Run once, from backend/, with email switched off so the demo people get no mail:
//     SMTP_HOST= CRON_ENABLED=false node prisma/seedDemo.js
// The demo staff all use one password, printed at the end. Their emails end in @pis-demo.invalid.
// Running it again adds another set of indents (the demo staff are reused).
import crypto from 'node:crypto';
import { prisma } from '../src/config/prisma.js';
import { hashPassword, getApiUser } from '../src/services/authService.js';
import { getForm, getFormRow, checkIndenter } from '../src/services/formService.js';
import { performAction } from '../src/services/workflowEngine.js';

const DEPT = 'CSE';
const HEAD = 'Departmental grant, CSE';
const password = process.env.DEMO_PASSWORD || 'Demo-' + crypto.randomBytes(5).toString('hex');

const STAFF = [
  ['indenter', 'Dr. Neha Verma (Demo)', 'Assistant Professor', 'neha.verma'],
  ['indenter', 'Dr. Aman Gupta (Demo)', 'Associate Professor', 'aman.gupta'],
  ['hod', 'Prof. Sanjay Rao (Demo)', 'Head of Department', 'sanjay.rao'],
  ['acc_low', 'Ritu Sharma (Demo)', 'Junior Accounts Assistant', 'ritu.sharma'],
  ['acc_mid', 'Amit Goyal (Demo)', 'Accounts Officer', 'amit.goyal'],
  ['acc_top', 'Deepa Nair (Demo)', 'Assistant Registrar (Accounts)', 'deepa.nair'],
  ['pur_low', 'Karan Bhatia (Demo)', 'Junior Assistant (Purchase)', 'karan.bhatia'],
  ['pur_mid', 'Meena Joshi (Demo)', 'Superintendent (Purchase)', 'meena.joshi'],
  ['pur_top', 'Rajesh Kumar (Demo)', 'Assistant Registrar (Stores and Purchase)', 'rajesh.kumar'],
  ['registrar', 'Dr. Vikram Sethi (Demo)', 'Registrar', 'vikram.sethi'],
];

// ---------------------------------------------------------------- demo staff
async function staff() {
  const dept = await prisma.listItem.findFirst({ where: { list: 'department', value: DEPT } });
  if (!dept) throw new Error(`Department ${DEPT} not found. Run npm run db:seed first.`);
  const hash = await hashPassword(password);
  const out = {};
  for (const [role, name, designation, local] of STAFF) {
    const email = `${local}@pis-demo.invalid`;
    const u = await prisma.user.upsert({
      where: { email },
      update: { passwordHash: hash, status: 'active' },
      create: { email, name, designation, role, status: 'active', passwordHash: hash, departmentId: dept.id },
    });
    (out[role] ||= []).push(await getApiUser(u.id));
  }
  return out;
}

// ---------------------------------------------------------------- one indent
const SHORT = [
  ['Raspberry Pi 4 starter kits for the IoT lab', 'Hands-on sessions in the IoT course.', [['Raspberry Pi 4 starter kit', 15, 5200]], 'Electronics Hub'],
  ['24-port network switch', 'Replace the failed switch in Lab 3.', [['24-port gigabit managed switch', 1, 18500]], 'NetCore Systems'],
  ['Digital oscilloscope', 'Signals lab experiments.', [['100 MHz digital storage oscilloscope', 1, 42000]], 'Precision Instruments'],
  ['Laptop for project work', 'Project associate laptop.', [['14-inch laptop, 16 GB RAM', 1, 61000]], 'GeM seller: Digital Hub'],
  ['Office chairs for the research lab', 'Seating for new PhD students.', [['Ergonomic office chair', 6, 7200]], 'Comfort Furnishings'],
  ['External hard disks for data backup', 'Backup of the lab datasets.', [['4 TB external hard disk', 4, 9800]], 'Data Storage Co.'],
  ['Soldering stations', 'Electronics workshop.', [['Temperature controlled soldering station', 5, 6400]], 'Electronics Hub'],
  ['Projector for the seminar room', 'Seminar room 2 projector stopped working.', [['Full HD projector with ceiling mount', 1, 54000]], 'AV Solutions'],
];
const LONG = [
  [
    'Portable ultrasonic flow meter with clamp-on transducers, data logging software and carrying case for the Fluid Mechanics teaching lab',
    'To measure the flow rate in the pipes of the Fluid Mechanics teaching lab without cutting the pipes. The meter will be used by B.Tech and M.Tech students in the lab course and by two PhD students for their experiments on pipe networks.',
    [['Ultrasonic flow meter, clamp-on, 2 channel, with display', 1, 52000], ['Clamp-on transducer pair for pipes 15 mm to 100 mm diameter', 1, 14000], ['Data logging software licence with USB cable and carry case', 1, 6500]],
    'Precision Instruments and Calibration Services Private Limited',
  ],
  [
    'High-speed camera system with 1000 fps recording, LED light source, tripod and analysis software for the PIV lab',
    'Flow visualisation experiments in the PIV lab for two funded projects. The present camera records only 120 fps, which is too slow for the jet experiments planned this semester.',
    [['High-speed camera, 1000 fps at 1920x1080', 1, 40000], ['LED light source, 100 W, continuous', 1, 22000], ['Heavy tripod with fluid head', 1, 9000], ['Motion analysis software licence (2 years)', 1, 7000]],
    'Optronics Imaging Solutions LLP',
  ],
];
let n = 0;
function answers(long) {
  const list = long ? LONG : SHORT;
  const [title, purpose, items, vendor] = list[n++ % list.length];
  return {
    budgetHead: HEAD, sanctioned: 1000000, title, cat: 'Non-consumables', research: 'Yes', purpose, approvalEnclosed: 'Yes',
    space: 'Yes', install: 'Required', gem: 'No',
    cname: long ? 'Dr. Neha Verma on behalf of the Complex Fluids and Rheology Research Group' : 'Dr. Neha Verma',
    caddr: long ? 'Room 214, Complex Fluids and Rheology Lab, Second Floor, Lab Block 2, Main Campus, IIT Ropar, Rupnagar, Punjab 140001' : 'Room 112, Lab Block 2, IIT Ropar',
    modes: ['E-mail', 'Telephone'], nq: 3, qno: `QTN/26/${100 + n}`, qdate: '2026-11-20', vendor,
    items: items.map(([desc, qty, rate]) => ({ desc, qty, rate })), tax: 18,
    pay: long ? '70% against delivery and 30% after successful installation, commissioning and training at the lab' : '100% after delivery',
    delivery: long ? 'Within 6 weeks from the date of the purchase order, including installation and training' : '4 weeks from PO',
    decl: true, docs: ['quotation.pdf'],
  };
}

async function create(owner, values) {
  const row = await getFormRow('SPS-101');
  const template = await getForm('SPS-101');
  const checked = await checkIndenter(template, values, true);
  const workflow = await prisma.workflowTemplate.findFirst({ where: { code: template.workflowCode }, orderBy: { version: 'desc' } });
  const made = await prisma.indent.create({
    data: {
      number: 'NEW-' + Date.now() + '-' + crypto.randomBytes(3).toString('hex'), formTemplateId: row.id, workflowId: workflow.id,
      createdById: Number(owner.id), holderId: Number(owner.id), stage: 'DRAFT', total: checked.total, limitApplied: checked.limitApplied,
      data: { indenter: checked.values, accounts: null, purchase: null, po: null, _meta: { limits: checked.limits } },
    },
  });
  await prisma.indent.update({ where: { id: made.id }, data: { number: `IND-${new Date().getFullYear()}-${String(made.id).padStart(4, '0')}` } });
  return { id: made.id, total: Number(checked.total) };
}

// ---------------------------------------------------------------- moving it along
const go = (id, who, action, payload = {}) => performAction(id, who, action, payload);

async function toStage(stage, S, long) {
  const owner = S.indenter[n % 2];
  const top = S.acc_top[0], ptop = S.pur_top[0], reg = S.registrar[0];
  const values = answers(long);
  const { id, total } = await create(owner, values);
  if (stage === 'DRAFT') return id;
  await go(id, owner, 'submit');
  if (stage === 'HOD') return id;
  // the HOD step is done by whoever the system sent it to (a real CSE HOD if there is one)
  const hod = await getApiUser((await prisma.indent.findUnique({ where: { id } })).holderId);
  if (stage === 'RETURNED') { await go(id, hod, 'revise', { target: owner.id, remark: 'Please attach the second quotation and the GeM availability report.' }); return id; }
  if (stage === 'CANCELLED') { await go(id, owner, 'cancel', { remark: 'Bought from the project fund instead.' }); return id; }
  await go(id, hod, 'approve', { target: top.id, remark: 'Recommended.' });
  if (stage === 'A_TOP') return id;
  if (stage === 'REJECTED') { await go(id, top, 'reject', { remark: 'Not covered by the departmental grant this year.' }); return id; }
  if (stage === 'A_LOW') { await go(id, top, 'forward', { target: S.acc_low[0].id, remark: 'Please check the budget.' }); return id; }
  const b = await prisma.budget.findUnique({ where: { head: HEAD } });
  const sanctioned = b && b.sanctioned !== null ? Number(b.sanctioned) : 1000000;
  await go(id, top, 'fill', { section: 'accounts', values: { head: HEAD, sanctioned, available: sanctioned, booked: total } });
  await go(id, top, 'approve', { target: ptop.id, remark: 'Budget available.' });
  if (stage === 'P_TOP') return id;
  await go(id, ptop, 'fill', { section: 'purchase', values: { quote: true, calc: true, order: true, pagesFrom: 1, pagesTo: 6, cfa: total } });
  await go(id, ptop, 'approve', { target: reg.id, remark: 'In order.' });
  if (stage === 'FINAL') return id;
  await go(id, reg, 'approve', { target: ptop.id, remark: 'Approved.' });
  if (stage === 'PO_TOP') return id;
  await go(id, ptop, 'fill', { section: 'po', values: {
    ref: `${id}-26/CSE/Dept./PS/`, date: '2026-11-30', kind: 'Purchase order', subject: values.title, vendor: values.vendor, qno: values.qno, qdate: values.qdate,
    signer: 'Assistant Registrar (S&P)', vendorAddr: 'Plot 22, Industrial Area Phase 2\nMohali - 160 055', items: values.items, gstPct: 18, gst: 'Included',
    deliverTo: values.caddr, deliveryBy: 'Within 4 weeks', byPreset: '4 weeks', byDate: '2026-12-28', payment: values.pay, std: '', terms: '', cc: '',
  } });
  await go(id, ptop, 'approve', { remark: 'Purchase order generated.' });
  return id;
}

// ---------------------------------------------------------------- main
const STAGES = ['DRAFT', 'HOD', 'A_TOP', 'A_LOW', 'P_TOP', 'FINAL', 'PO_TOP', 'DONE', 'RETURNED', 'REJECTED', 'CANCELLED'];
try {
  const S = await staff();
  for (const stage of STAGES) {
    for (const long of [false, stage === 'HOD' || stage === 'DONE' || stage === 'P_TOP' || stage === 'FINAL']) {
      const id = await toStage(stage, S, long);
      const i = await prisma.indent.findUnique({ where: { id } });
      console.log(`${i.number}  ${i.stage.padEnd(9)} ${long ? '(long text)' : ''}`);
    }
  }
  console.log('\nDemo staff (all @pis-demo.invalid) - password:', password);
  for (const [, name, , local] of STAFF) console.log(`  ${local}@pis-demo.invalid   ${name}`);
  console.log('  (if a real CSE HOD exists, the indents go to that HOD instead of the demo HOD)');
} catch (e) {
  console.error('Demo data failed:', e.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
